const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { expireHolds } = require('../utils/expireHolds');
const stripe = require('../utils/stripe');
const { notifyConfirmed, notifyCancelled, notifyRefunded } = require('../utils/notify');
const { cancelMatchForBooking } = require('../utils/matches');

const router = express.Router();

// how long a slot stays held while the player pays
const HOLD_MINUTES = 10;
// once the player starts paying, the slot is held longer so Stripe's page can stay open
const PAYMENT_HOLD_MINUTES = 30;

// used to stop the booking and send an error back
class BookingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// keeps Stripe in step with a booking that has ended
// an open payment page is closed, a paid payment is refunded
// returns 'closed', 'refunded' or null
async function settleStripe(sessionId) {
  if (!stripe || !sessionId) return null;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status === 'open') {
      await stripe.checkout.sessions.expire(sessionId);
      return 'closed';
    }
    if (session.payment_status === 'paid' && session.payment_intent) {
      await stripe.refunds.create({ payment_intent: session.payment_intent });
      return 'refunded';
    }
  } catch (err) {
    // for example it was already refunded, so we only log it
    console.error('Stripe cleanup problem:', err.message);
  }
  return null;
}

// a player books a slot: body is { slotId }
router.post('/', requireAuth, requireRole('player'), async (req, res) => {
  const slotId = Number(req.body.slotId);
  if (!Number.isInteger(slotId)) {
    return res.status(400).json({ message: 'Choose a slot to book' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireHolds(client);

    // lock this slot row so two players cannot book it at the same moment
    const found = await client.query(
      `SELECT s.id, s.facility_id, s.start_time, s.end_time, s.status,
              f.price_per_slot, f.approval_status
       FROM slots s
       JOIN facilities f ON f.id = s.facility_id
       WHERE s.id = $1
       FOR UPDATE OF s`,
      [slotId]
    );
    const slot = found.rows[0];

    if (!slot || slot.approval_status !== 'approved') {
      throw new BookingError(404, 'Slot not found');
    }
    if (new Date(slot.start_time) <= new Date()) {
      throw new BookingError(400, 'This slot has already started');
    }
    if (slot.status !== 'available') {
      throw new BookingError(409, 'This slot is no longer available');
    }

    await client.query("UPDATE slots SET status = 'held' WHERE id = $1", [slotId]);
    const created = await client.query(
      `INSERT INTO bookings (slot_id, facility_id, player_id, price, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))
       RETURNING *`,
      [slotId, slot.facility_id, req.user.id, slot.price_per_slot, HOLD_MINUTES]
    );

    await client.query('COMMIT');
    res.status(201).json({
      booking: {
        ...created.rows[0],
        start_time: slot.start_time,
        end_time: slot.end_time,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof BookingError) {
      return res.status(err.status).json({ message: err.message });
    }
    // 23505 = the database refused a second active booking for the same slot
    if (err.code === '23505') {
      return res.status(409).json({ message: 'This slot is no longer available' });
    }
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

// a player sees their own bookings, newest first
router.get('/mine', requireAuth, requireRole('player'), async (req, res) => {
  try {
    await expireHolds(pool);
    const result = await pool.query(
      `SELECT b.id, b.status, b.price, b.expires_at, b.created_at, b.cancelled_at,
              b.slot_id, b.facility_id, f.name AS facility_name,
              s.start_time, s.end_time, r.rating AS review_rating
       FROM bookings b
       LEFT JOIN reviews r ON r.booking_id = b.id
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = b.facility_id
       WHERE b.player_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ bookings: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// a player cancels their own booking and the slot becomes available again
router.patch('/:id/cancel', requireAuth, requireRole('player'), async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ message: 'Invalid booking id' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireHolds(client);

    // lock the booking row, and only find it if it belongs to this player
    const found = await client.query(
      `SELECT b.id, b.status, b.slot_id, b.stripe_session_id, s.start_time
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       WHERE b.id = $1 AND b.player_id = $2
       FOR UPDATE OF b`,
      [bookingId, req.user.id]
    );
    const booking = found.rows[0];

    if (!booking) {
      throw new BookingError(404, 'Booking not found');
    }
    if (booking.status === 'cancelled' || booking.status === 'expired') {
      throw new BookingError(409, `This booking is already ${booking.status}`);
    }
    if (new Date(booking.start_time) <= new Date()) {
      throw new BookingError(400, 'This slot has already started');
    }

    const updated = await client.query(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = now()
       WHERE id = $1 RETURNING *`,
      [bookingId]
    );
    await client.query(
      `UPDATE slots SET status = 'available'
       WHERE id = $1 AND status IN ('held', 'booked')`,
      [booking.slot_id]
    );

    await client.query('COMMIT');

    // close the open payment page, or refund the money if it was paid
    const payment = await settleStripe(booking.stripe_session_id);
    
    // a game posted for this booking is cancelled too
    try {
      await cancelMatchForBooking(pool, bookingId);
    } catch (e) {
      console.error('Match problem:', e.message);
    }

    try {
      await notifyCancelled(pool, bookingId, booking.status === 'confirmed', payment === 'refunded');
    } catch (e) {
      console.error('Notification problem:', e.message);
    }
    res.json({ booking: updated.rows[0], payment: payment });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof BookingError) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

// an owner sees the bookings made at their own facilities, with the player's contact details
router.get('/owner', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    await expireHolds(pool);
    const result = await pool.query(
      `SELECT b.id, b.status, b.price, b.created_at, b.cancelled_at,
              b.slot_id, b.facility_id, f.name AS facility_name,
              s.start_time, s.end_time,
              u.full_name AS player_name, u.email AS player_email, u.phone AS player_phone
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = b.facility_id
       JOIN users u ON u.id = b.player_id
       WHERE f.owner_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ bookings: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// the player starts paying for a pending booking, we send back the Stripe page address
router.post('/:id/pay', requireAuth, requireRole('player'), async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ message: 'Invalid booking id' });
  }
  if (!stripe) {
    return res.status(500).json({ message: 'Payments are not set up on the server' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireHolds(client);

    const found = await client.query(
      `SELECT b.id, b.status, b.price, b.stripe_session_id, s.start_time, f.name AS facility_name
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = b.facility_id
       WHERE b.id = $1 AND b.player_id = $2
       FOR UPDATE OF b`,
      [bookingId, req.user.id]
    );
    const booking = found.rows[0];

    if (!booking) {
      throw new BookingError(404, 'Booking not found');
    }
    if (booking.status === 'confirmed') {
      throw new BookingError(409, 'This booking is already paid');
    }
    if (booking.status !== 'pending') {
      throw new BookingError(409, `This booking is ${booking.status}`);
    }
    if (new Date(booking.start_time) <= new Date()) {
      throw new BookingError(400, 'This slot has already started');
    }

    // if a payment page is still open for this booking, send the player back to it
    let url = null;
    if (booking.stripe_session_id) {
      const old = await stripe.checkout.sessions.retrieve(booking.stripe_session_id);
      if (old.status === 'open') {
        url = old.url;
      }
    }

    if (!url) {
      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'pkr',
              // Stripe wants the smallest unit, so 2000 rupees is 200000
              unit_amount: Math.round(Number(booking.price) * 100),
              product_data: { name: booking.facility_name + ' slot booking' },
            },
          },
        ],
        client_reference_id: String(booking.id),
        metadata: { bookingId: String(booking.id) },
        success_url: clientUrl + '/my-bookings?payment=success&booking=' + booking.id,
        cancel_url: clientUrl + '/my-bookings?payment=cancelled&booking=' + booking.id,
        // Stripe does not allow a page that lasts less than 30 minutes
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      });
      url = session.url;

      await client.query(
        `UPDATE bookings
         SET stripe_session_id = $1, expires_at = now() + make_interval(mins => $2)
         WHERE id = $3`,
        [session.id, PAYMENT_HOLD_MINUTES, bookingId]
      );
    }

    await client.query('COMMIT');
    res.json({ url: url });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof BookingError) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    if (err.type && err.type.startsWith('Stripe')) {
      return res.status(502).json({ message: 'Could not start the payment. Please try again' });
    }
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

// the player comes back from Stripe, we ask Stripe if the payment really went through
router.post('/:id/confirm-payment', requireAuth, requireRole('player'), async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ message: 'Invalid booking id' });
  }
  if (!stripe) {
    return res.status(500).json({ message: 'Payments are not set up on the server' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // expireHolds is not called here on purpose, a paid booking must not be expired by it
    const found = await client.query(
      'SELECT * FROM bookings WHERE id = $1 AND player_id = $2 FOR UPDATE',
      [bookingId, req.user.id]
    );
    const booking = found.rows[0];

    if (!booking) {
      throw new BookingError(404, 'Booking not found');
    }
    // asking twice is fine, the booking is already confirmed
    if (booking.status === 'confirmed') {
      await client.query('COMMIT');
      return res.json({ booking: booking });
    }
    if (!booking.stripe_session_id) {
      throw new BookingError(400, 'No payment was started for this booking');
    }

    const session = await stripe.checkout.sessions.retrieve(booking.stripe_session_id);
    if (session.payment_status !== 'paid') {
      throw new BookingError(409, 'The payment was not completed');
    }

    // the money arrived but the booking had already ended, so give it back
    if (booking.status !== 'pending') {
      await settleStripe(booking.stripe_session_id);
      // written on this same connection, a second one would wait for our row lock forever
      await notifyRefunded(client, bookingId);
      await client.query('COMMIT');
      return res.status(409).json({
        message: 'Your payment came after this booking ended, so it was refunded',
      });
    }

    const updated = await client.query(
      `UPDATE bookings SET status = 'confirmed', paid_at = now() WHERE id = $1 RETURNING *`,
      [bookingId]
    );
    await client.query("UPDATE slots SET status = 'booked' WHERE id = $1", [booking.slot_id]);

    await client.query('COMMIT');

    try {
      await notifyConfirmed(pool, bookingId);
    } catch (e) {
      console.error('Notification problem:', e.message);
    }
    res.json({ booking: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof BookingError) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    if (err.type && err.type.startsWith('Stripe')) {
      return res.status(502).json({ message: 'Could not check the payment. Please try again' });
    }
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

module.exports = router;