// bookings that were not paid in time are marked expired and their slots freed
// pass in the db pool or a client that is inside a transaction
async function expireHolds(db) {
  const expired = await db.query(
    `UPDATE bookings SET status = 'expired'
     WHERE status = 'pending' AND expires_at < now()
     RETURNING slot_id`
  );
  if (expired.rows.length > 0) {
    const slotIds = expired.rows.map((row) => row.slot_id);
    await db.query(
      `UPDATE slots SET status = 'available' WHERE id = ANY($1) AND status = 'held'`,
      [slotIds]
    );
  }
}

module.exports = { expireHolds };