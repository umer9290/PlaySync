const { notify, when } = require('./notify');

// what a game is about, used to write the messages
async function matchInfo(db, matchId) {
  const result = await db.query(
    `SELECT m.id, m.host_id, m.sport, m.spots_needed, f.name AS facility_name, s.start_time,
            (SELECT COUNT(*) FROM match_members x WHERE x.request_id = m.id) AS joined
     FROM match_requests m
     JOIN bookings b ON b.id = m.booking_id
     JOIN slots s ON s.id = b.slot_id
     JOIN facilities f ON f.id = m.facility_id
     WHERE m.id = $1`,
    [matchId]
  );
  return result.rows[0];
}

async function memberIds(db, matchId) {
  const result = await db.query('SELECT player_id FROM match_members WHERE request_id = $1', [
    matchId,
  ]);
  return result.rows.map((row) => row.player_id);
}

// for example: "football game at Test Arena on 8 Dec, 4:00 pm"
function label(info) {
  return info.sport + ' game at ' + info.facility_name + ' on ' + when(info.start_time);
}

// a player joined: tell the host
async function notifyJoined(db, matchId, playerName) {
  const info = await matchInfo(db, matchId);
  if (!info) return;
  await notify(
    db,
    info.host_id,
    'match_joined',
    playerName + ' joined your ' + label(info) + ' (' + info.joined + ' of ' + info.spots_needed + ' spots filled).',
    null
  );
}

// a player left: tell the host
async function notifyLeft(db, matchId, playerName) {
  const info = await matchInfo(db, matchId);
  if (!info) return;
  await notify(
    db,
    info.host_id,
    'match_left',
    playerName + ' left your ' + label(info) + ' (' + info.joined + ' of ' + info.spots_needed + ' spots filled).',
    null
  );
}

// the last spot was taken: tell the host and everybody in the game
async function notifyFull(db, matchId) {
  const info = await matchInfo(db, matchId);
  if (!info) return;
  const ids = [info.host_id, ...(await memberIds(db, matchId))];
  for (const id of ids) {
    await notify(db, id, 'match_full', 'The ' + label(info) + ' is full. Everyone is in!', null);
  }
}

// the game was cancelled: tell the members
async function notifyMatchCancelled(db, matchId) {
  const info = await matchInfo(db, matchId);
  if (!info) return;
  for (const id of await memberIds(db, matchId)) {
    await notify(db, id, 'match_cancelled', 'The ' + label(info) + ' was cancelled.', null);
  }
}

// when a booking is cancelled its game is cancelled too
// returns true if there was a game to cancel
async function cancelMatchForBooking(db, bookingId) {
  const updated = await db.query(
    `UPDATE match_requests SET status = 'cancelled'
     WHERE booking_id = $1 AND status IN ('open', 'full')
     RETURNING id`,
    [bookingId]
  );
  if (updated.rows.length === 0) return false;
  await notifyMatchCancelled(db, updated.rows[0].id);
  return true;
}

module.exports = {
  notifyJoined,
  notifyLeft,
  notifyFull,
  notifyMatchCancelled,
  cancelMatchForBooking,
};