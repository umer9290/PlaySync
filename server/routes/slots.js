const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { expireHolds } = require('../utils/expireHolds');

// mergeParams so we can read :facilityId from the parent path
const router = express.Router({ mergeParams: true });

// "held" is only for the booking flow later, so the owner cannot set it by hand
const OWNER_STATUSES = ['available', 'booked', 'closed'];
const MAX_SLOTS_AT_ONCE = 50;
const MAX_HOURS = 24;

// checks the facility exists and belongs to the logged in owner
// returns the facility id, or null after sending the error
async function checkFacilityOwner(req, res) {
  const facilityId = Number(req.params.facilityId);
  if (!Number.isInteger(facilityId)) {
    res.status(404).json({ message: 'Facility not found' });
    return null;
  }

  const result = await pool.query('SELECT id, owner_id FROM facilities WHERE id = $1', [
    facilityId,
  ]);
  if (result.rows.length === 0) {
    res.status(404).json({ message: 'Facility not found' });
    return null;
  }
  if (result.rows[0].owner_id !== req.user.id) {
    res.status(403).json({ message: 'You do not have permission to do this' });
    return null;
  }
  return facilityId;
}

// returns an error message, or empty string if the slot is fine
function checkSlot(slot) {
  if (!slot || typeof slot.startTime !== 'string' || typeof slot.endTime !== 'string') {
    return 'Each slot needs a start time and an end time';
  }
  const start = new Date(slot.startTime);
  const end = new Date(slot.endTime);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return 'Each slot needs a valid start time and end time';
  }
  if (end <= start) {
    return 'End time must be after the start time';
  }
  if (start <= new Date()) {
    return 'Slots must start in the future';
  }
  if (end - start > MAX_HOURS * 60 * 60 * 1000) {
    return 'A slot cannot be longer than 24 hours';
  }
  return '';
}

// add one or more slots: body is { slots: [{ startTime, endTime }, ...] }
router.post('/', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const facilityId = await checkFacilityOwner(req, res);
    if (facilityId === null) return;

    const slots = req.body.slots;
    if (!Array.isArray(slots) || slots.length === 0) {
      return res.status(400).json({ message: 'Send at least one slot' });
    }
    if (slots.length > MAX_SLOTS_AT_ONCE) {
      return res
        .status(400)
        .json({ message: 'You can add at most ' + MAX_SLOTS_AT_ONCE + ' slots at once' });
    }
    for (const s of slots) {
      const problem = checkSlot(s);
      if (problem) {
        return res.status(400).json({ message: problem });
      }
    }

    // all slots are saved together, or none of them
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const created = [];
      for (const s of slots) {
        const result = await client.query(
          'INSERT INTO slots (facility_id, start_time, end_time) VALUES ($1, $2, $3) RETURNING *',
          [facilityId, s.startTime, s.endTime]
        );
        created.push(result.rows[0]);
      }
      await client.query('COMMIT');
      res.status(201).json({ slots: created });
    } catch (err) {
      await client.query('ROLLBACK');
      // 23P01 = the database refused an overlapping slot
      if (err.code === '23P01') {
        return res.status(409).json({
          message: 'One of these slots overlaps with an existing slot or another new slot',
        });
      }
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// the owner's upcoming slots for one facility, earliest first
router.get('/', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const facilityId = await checkFacilityOwner(req, res);
    if (facilityId === null) return;

    await expireHolds(pool);
    const result = await pool.query(
      'SELECT * FROM slots WHERE facility_id = $1 AND end_time > now() ORDER BY start_time',
      [facilityId]
    );
    res.json({ slots: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// change a slot's status: body is { status }
router.patch('/:slotId', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const facilityId = await checkFacilityOwner(req, res);
    if (facilityId === null) return;

    const slotId = Number(req.params.slotId);
    const status = req.body.status;
    if (!OWNER_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be available, booked or closed' });
    }
    if (!Number.isInteger(slotId)) {
      return res.status(404).json({ message: 'Slot not found' });
    }

    await expireHolds(pool);
    const activeBooking = await pool.query(
      `SELECT 1 FROM bookings WHERE slot_id = $1 AND status IN ('pending', 'confirmed')`,
      [slotId]
    );
    if (activeBooking.rows.length > 0) {
      return res
        .status(409)
        .json({ message: 'This slot has a booking. The booking must be cancelled first' });
    }

    const result = await pool.query(
      'UPDATE slots SET status = $1 WHERE id = $2 AND facility_id = $3 RETURNING *',
      [status, slotId, facilityId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Slot not found' });
    }
    res.json({ slot: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// delete a slot, but not one that is booked or held
router.delete('/:slotId', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const facilityId = await checkFacilityOwner(req, res);
    if (facilityId === null) return;

    const slotId = Number(req.params.slotId);
    if (!Number.isInteger(slotId)) {
      return res.status(404).json({ message: 'Slot not found' });
    }

    const found = await pool.query('SELECT status FROM slots WHERE id = $1 AND facility_id = $2', [
      slotId,
      facilityId,
    ]);
    if (found.rows.length === 0) {
      return res.status(404).json({ message: 'Slot not found' });
    }
    if (found.rows[0].status === 'booked' || found.rows[0].status === 'held') {
      return res
        .status(409)
        .json({ message: 'A booked slot cannot be deleted. Mark it available or closed first' });
    }

    await pool.query('DELETE FROM slots WHERE id = $1', [slotId]);
    res.json({ message: 'Slot deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

module.exports = router;