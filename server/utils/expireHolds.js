// bookings that were not paid in time are marked expired and their slots freed
// the player gets a notification for each one
// pass in the db pool or a client that is inside a transaction
async function expireHolds(db) {
  const expired = await db.query(
    `UPDATE bookings SET status = 'expired'
     WHERE status = 'pending' AND expires_at < now()
     RETURNING id, slot_id, player_id, facility_id`
  );
  if (expired.rows.length > 0) {
    const slotIds = expired.rows.map((row) => row.slot_id);
    await db.query(
      `UPDATE slots SET status = 'available' WHERE id = ANY($1) AND status = 'held'`,
      [slotIds]
    );
    for (const row of expired.rows) {
      await db.query(
        `INSERT INTO notifications (user_id, type, message, booking_id)
         SELECT $1, 'booking_expired',
                'Your hold on ' || f.name || ' ended because it was not paid in time.', $2
         FROM facilities f WHERE f.id = $3`,
        [row.player_id, row.id, row.facility_id]
      );
    }
  }
}

module.exports = { expireHolds };