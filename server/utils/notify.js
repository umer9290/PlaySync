// helpers that write notifications for booking events
const { sendEmail } = require('./mailer');

// these events are also sent as an email
const EMAIL_SUBJECTS = {
  booking_confirmed: 'Your booking is confirmed - PlaySync',
  new_booking: 'New booking at your facility - PlaySync',
  booking_cancelled: 'A booking was cancelled - PlaySync',
  payment_refunded: 'Your payment was refunded - PlaySync',
};

// the time as the player would read it, in Pakistan time
function when(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  });
}

async function notify(db, userId, type, message, bookingId) {
  await db.query(
    'INSERT INTO notifications (user_id, type, message, booking_id) VALUES ($1, $2, $3, $4)',
    [userId, type, message, bookingId || null]
  );

  // some events also go out as an email, sent in the background so nothing waits for Gmail
  if (EMAIL_SUBJECTS[type]) {
    const found = await db.query('SELECT email, full_name FROM users WHERE id = $1', [userId]);
    if (found.rows.length > 0) {
      const person = found.rows[0];
      const text = 'Hi ' + person.full_name + ',\n\n' + message + '\n\nPlaySync';
      Promise.resolve(sendEmail(person.email, EMAIL_SUBJECTS[type], text)).catch(() => {});
    }
  }
}

// who and what a booking is about, used to write the messages
async function bookingInfo(db, bookingId) {
  const result = await db.query(
    `SELECT b.player_id, b.price, f.owner_id, f.name AS facility_name,
            s.start_time, u.full_name AS player_name
     FROM bookings b
     JOIN facilities f ON f.id = b.facility_id
     JOIN slots s ON s.id = b.slot_id
     JOIN users u ON u.id = b.player_id
     WHERE b.id = $1`,
    [bookingId]
  );
  return result.rows[0];
}

// a booking was paid: tell the player and the owner
async function notifyConfirmed(db, bookingId) {
  const info = await bookingInfo(db, bookingId);
  if (!info) return;
  const time = when(info.start_time);
  await notify(
    db,
    info.player_id,
    'booking_confirmed',
    'Your booking at ' + info.facility_name + ' on ' + time + ' is confirmed.',
    bookingId
  );
  await notify(
    db,
    info.owner_id,
    'new_booking',
    info.player_name + ' booked ' + info.facility_name + ' on ' + time + '.',
    bookingId
  );
}

// a booking was cancelled by the player
// the owner is told only if it had been paid, the player only if money was refunded
async function notifyCancelled(db, bookingId, wasConfirmed, refunded) {
  const info = await bookingInfo(db, bookingId);
  if (!info) return;
  const time = when(info.start_time);
  if (wasConfirmed) {
    await notify(
      db,
      info.owner_id,
      'booking_cancelled',
      info.player_name + ' cancelled their booking at ' + info.facility_name + ' on ' + time + '.',
      bookingId
    );
  }
  if (refunded) {
    await notify(
      db,
      info.player_id,
      'payment_refunded',
      'Your payment for ' + info.facility_name + ' on ' + time + ' was refunded.',
      bookingId
    );
  }
}

// a payment arrived after the booking had ended, so it was given back
async function notifyRefunded(db, bookingId) {
  const info = await bookingInfo(db, bookingId);
  if (!info) return;
  await notify(
    db,
    info.player_id,
    'payment_refunded',
    'Your payment for ' +
      info.facility_name +
      ' on ' +
      when(info.start_time) +
      ' arrived after the booking ended, so it was refunded.',
    bookingId
  );
}

module.exports = { notify, when, notifyConfirmed, notifyCancelled, notifyRefunded };