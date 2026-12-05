const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { expireHolds } = require('../utils/expireHolds');

const router = express.Router();

// how long a slot stays held while the player pays
const HOLD_MINUTES = 10;

// used to stop the booking and send an error back
class BookingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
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
              s.start_time, s.end_time
       FROM bookings b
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
      `SELECT b.id, b.status, b.slot_id, s.start_time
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
    res.json({ booking: updated.rows[0] });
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

module.exports = router;