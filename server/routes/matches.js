const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  notifyJoined,
  notifyLeft,
  notifyFull,
  notifyMatchCancelled,
} = require('../utils/matches');

const router = express.Router();

// the whole matchmaking area is for players only
router.use(requireAuth, requireRole('player'));

const MAX_NOTE = 300;
const MAX_SPOTS = 20;

// used to stop a request and send an error back
class MatchError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// a player posts a game for one of their paid bookings
// body is { bookingId, sport, spotsNeeded, note }
router.post('/', async (req, res) => {
  const bookingId = Number(req.body.bookingId);
  const sport = req.body.sport;
  const spots = req.body.spotsNeeded;
  let note = req.body.note;

  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ message: 'Choose a booking for the game' });
  }
  if (typeof sport !== 'string' || sport.trim() === '') {
    return res.status(400).json({ message: 'Choose a sport' });
  }
  if (!Number.isInteger(spots) || spots < 1 || spots > MAX_SPOTS) {
    return res
      .status(400)
      .json({ message: 'Players needed must be a whole number from 1 to ' + MAX_SPOTS });
  }
  if (note === undefined || note === null) {
    note = null;
  } else if (typeof note !== 'string') {
    return res.status(400).json({ message: 'Note must be text' });
  } else {
    note = note.trim();
    if (note === '') {
      note = null;
    } else if (note.length > MAX_NOTE) {
      return res.status(400).json({ message: 'Note can be at most ' + MAX_NOTE + ' characters' });
    }
  }

  try {
    // only finds the booking if it belongs to this player
    const found = await pool.query(
      `SELECT b.id, b.status, b.facility_id, s.start_time
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       WHERE b.id = $1 AND b.player_id = $2`,
      [bookingId, req.user.id]
    );
    const booking = found.rows[0];

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ message: 'Only a paid booking can have a game' });
    }
    if (new Date(booking.start_time) <= new Date()) {
      return res.status(400).json({ message: 'This slot has already started' });
    }

    const sportOk = await pool.query(
      'SELECT 1 FROM facility_sports WHERE facility_id = $1 AND sport = $2',
      [booking.facility_id, sport.trim()]
    );
    if (sportOk.rows.length === 0) {
      return res.status(400).json({ message: 'This facility does not offer that sport' });
    }

    const created = await pool.query(
      `INSERT INTO match_requests (booking_id, host_id, facility_id, sport, spots_needed, note)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [bookingId, req.user.id, booking.facility_id, sport.trim(), spots, note]
    );
    res.status(201).json({ match: created.rows[0] });
  } catch (err) {
    // 23505 = this booking already has a game
    if (err.code === '23505') {
      return res.status(409).json({ message: 'This booking already has a game' });
    }
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// open games that have not started, filtered by sport and distance
// GET /api/matches?sport=...&lat=...&lng=...&radius_km=...
router.get('/', async (req, res) => {
  const { sport, lat, lng, radius_km } = req.query;

  // $1 is always the logged in player
  const values = [req.user.id];
  const conditions = [
    "m.status = 'open'",
    's.start_time > now()',
    'm.host_id <> $1',
    "f.approval_status = 'approved'",
  ];

  if (sport && sport.trim() !== '') {
    values.push(sport.trim());
    conditions.push('m.sport = $' + values.length);
  }

  let distanceSql = 'NULL::float';
  let hasLocation = false;
  const hasLat = lat !== undefined && lat !== '';
  const hasLng = lng !== undefined && lng !== '';

  if (hasLat || hasLng) {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (
      !hasLat ||
      !hasLng ||
      Number.isNaN(latNum) ||
      Number.isNaN(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return res.status(400).json({ message: 'Location must have a valid latitude and longitude' });
    }
    hasLocation = true;
    values.push(latNum);
    const latIndex = values.length;
    values.push(lngNum);
    const lngIndex = values.length;
    distanceSql = `(6371 * acos(LEAST(1, cos(radians($${latIndex}::float)) * cos(radians(f.latitude)) * cos(radians(f.longitude) - radians($${lngIndex}::float)) + sin(radians($${latIndex}::float)) * sin(radians(f.latitude)))))`;
    conditions.push('f.latitude IS NOT NULL AND f.longitude IS NOT NULL');
  }

  if (radius_km !== undefined && radius_km !== '') {
    if (!hasLocation) {
      return res.status(400).json({ message: 'Distance search needs your location' });
    }
    const radius = Number(radius_km);
    if (Number.isNaN(radius) || radius <= 0) {
      return res.status(400).json({ message: 'Distance must be a number above 0' });
    }
    values.push(radius);
    conditions.push(distanceSql + ' <= $' + values.length + '::float');
  }

  const orderBy = hasLocation ? 'distance_km, s.start_time' : 's.start_time';

  try {
    const result = await pool.query(
      `SELECT m.id, m.sport, m.spots_needed, m.note, m.status, m.created_at,
              m.spots_needed - (SELECT COUNT(*) FROM match_members x WHERE x.request_id = m.id) AS spots_left,
              EXISTS (SELECT 1 FROM match_members x WHERE x.request_id = m.id AND x.player_id = $1) AS joined,
              split_part(h.full_name, ' ', 1) AS host_name,
              f.id AS facility_id, f.name AS facility_name, f.address,
              f.latitude, f.longitude, s.start_time, s.end_time,
              ${distanceSql} AS distance_km
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = m.facility_id
       JOIN users h ON h.id = m.host_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}`,
      values
    );
    const matches = result.rows.map((row) => ({
      ...row,
      spots_left: Number(row.spots_left),
      latitude: row.latitude === null ? null : Number(row.latitude),
      longitude: row.longitude === null ? null : Number(row.longitude),
      distance_km: row.distance_km === null ? null : Math.round(row.distance_km * 10) / 10,
    }));
    res.json({ matches });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// the games this player hosts, and the games this player joined
router.get('/mine', async (req, res) => {
  try {
    const hosted = await pool.query(
      `SELECT m.id, m.sport, m.spots_needed, m.note, m.status, m.created_at,
              m.spots_needed - (SELECT COUNT(*) FROM match_members x WHERE x.request_id = m.id) AS spots_left,
              f.name AS facility_name, s.start_time, s.end_time,
              COALESCE((SELECT json_agg(json_build_object('player_id', u.id, 'name', u.full_name, 'phone', u.phone) ORDER BY x.joined_at)
                        FROM match_members x JOIN users u ON u.id = x.player_id
                        WHERE x.request_id = m.id), '[]'::json) AS members
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = m.facility_id
       WHERE m.host_id = $1
       ORDER BY s.start_time DESC`,
      [req.user.id]
    );
    const joined = await pool.query(
      `SELECT m.id, m.sport, m.spots_needed, m.note, m.status, m.created_at,
              m.spots_needed - (SELECT COUNT(*) FROM match_members x WHERE x.request_id = m.id) AS spots_left,
              f.name AS facility_name, s.start_time, s.end_time,
              h.full_name AS host_name, h.phone AS host_phone
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = m.facility_id
       JOIN users h ON h.id = m.host_id
       WHERE EXISTS (SELECT 1 FROM match_members x WHERE x.request_id = m.id AND x.player_id = $1)
       ORDER BY s.start_time DESC`,
      [req.user.id]
    );
    res.json({
      hosted: hosted.rows.map((row) => ({ ...row, spots_left: Number(row.spots_left) })),
      joined: joined.rows.map((row) => ({ ...row, spots_left: Number(row.spots_left) })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// a player joins an open game
router.post('/:id/join', async (req, res) => {
  const matchId = Number(req.params.id);
  if (!Number.isInteger(matchId)) {
    return res.status(400).json({ message: 'Invalid game id' });
  }

  let becameFull = false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // lock the game so two players cannot take the last spot together
    const found = await client.query(
      `SELECT m.id, m.status, m.host_id, m.spots_needed, s.start_time
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       WHERE m.id = $1
       FOR UPDATE OF m`,
      [matchId]
    );
    const match = found.rows[0];

    if (!match) {
      throw new MatchError(404, 'Game not found');
    }
    if (match.status === 'cancelled') {
      throw new MatchError(409, 'This game was cancelled');
    }
    if (new Date(match.start_time) <= new Date()) {
      throw new MatchError(400, 'This game has already started');
    }
    if (match.host_id === req.user.id) {
      throw new MatchError(400, 'You cannot join your own game');
    }

    const already = await client.query(
      'SELECT 1 FROM match_members WHERE request_id = $1 AND player_id = $2',
      [matchId, req.user.id]
    );
    if (already.rows.length > 0) {
      throw new MatchError(409, 'You are already in this game');
    }

    const count = await client.query('SELECT COUNT(*) FROM match_members WHERE request_id = $1', [
      matchId,
    ]);
    const members = Number(count.rows[0].count);
    if (members >= match.spots_needed) {
      throw new MatchError(409, 'This game is already full');
    }

    await client.query('INSERT INTO match_members (request_id, player_id) VALUES ($1, $2)', [
      matchId,
      req.user.id,
    ]);
    if (members + 1 >= match.spots_needed) {
      await client.query("UPDATE match_requests SET status = 'full' WHERE id = $1", [matchId]);
      becameFull = true;
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    client.release();
    if (err instanceof MatchError) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    return res.status(500).json({ message: 'Something went wrong on the server' });
  }
  client.release();

  // notifications go out after the join is saved, a problem here must not undo it
  try {
    const who = await pool.query('SELECT full_name FROM users WHERE id = $1', [req.user.id]);
    await notifyJoined(pool, matchId, who.rows[0].full_name);
    if (becameFull) {
      await notifyFull(pool, matchId);
    }
  } catch (e) {
    console.error('Notification problem:', e.message);
  }
  res.json({ message: 'You joined the game', full: becameFull });
});

// a player leaves a game they joined
router.post('/:id/leave', async (req, res) => {
  const matchId = Number(req.params.id);
  if (!Number.isInteger(matchId)) {
    return res.status(400).json({ message: 'Invalid game id' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT m.id, m.status, s.start_time
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       WHERE m.id = $1
       FOR UPDATE OF m`,
      [matchId]
    );
    const match = found.rows[0];

    if (!match) {
      throw new MatchError(404, 'Game not found');
    }
    if (match.status === 'cancelled') {
      throw new MatchError(409, 'This game was cancelled');
    }
    if (new Date(match.start_time) <= new Date()) {
      throw new MatchError(400, 'This game has already started');
    }

    const removed = await client.query(
      'DELETE FROM match_members WHERE request_id = $1 AND player_id = $2 RETURNING player_id',
      [matchId, req.user.id]
    );
    if (removed.rows.length === 0) {
      throw new MatchError(404, 'You are not in this game');
    }

    // a spot is free again, so the game opens up
    if (match.status === 'full') {
      await client.query("UPDATE match_requests SET status = 'open' WHERE id = $1", [matchId]);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    client.release();
    if (err instanceof MatchError) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    return res.status(500).json({ message: 'Something went wrong on the server' });
  }
  client.release();

  try {
    const who = await pool.query('SELECT full_name FROM users WHERE id = $1', [req.user.id]);
    await notifyLeft(pool, matchId, who.rows[0].full_name);
  } catch (e) {
    console.error('Notification problem:', e.message);
  }
  res.json({ message: 'You left the game' });
});

// the host cancels their own game
router.patch('/:id/cancel', async (req, res) => {
  const matchId = Number(req.params.id);
  if (!Number.isInteger(matchId)) {
    return res.status(400).json({ message: 'Invalid game id' });
  }

  try {
    // only finds the game if this player is the host
    const found = await pool.query(
      `SELECT m.id, m.status, s.start_time
       FROM match_requests m
       JOIN bookings b ON b.id = m.booking_id
       JOIN slots s ON s.id = b.slot_id
       WHERE m.id = $1 AND m.host_id = $2`,
      [matchId, req.user.id]
    );
    const match = found.rows[0];

    if (!match) {
      return res.status(404).json({ message: 'Game not found' });
    }
    if (match.status === 'cancelled') {
      return res.status(409).json({ message: 'This game is already cancelled' });
    }
    if (new Date(match.start_time) <= new Date()) {
      return res.status(400).json({ message: 'This game has already started' });
    }

    const updated = await pool.query(
      "UPDATE match_requests SET status = 'cancelled' WHERE id = $1 RETURNING *",
      [matchId]
    );

    try {
      await notifyMatchCancelled(pool, matchId);
    } catch (e) {
      console.error('Notification problem:', e.message);
    }
    res.json({ match: updated.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

module.exports = router;