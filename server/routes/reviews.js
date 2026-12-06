const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../utils/notify');

const router = express.Router();

const MAX_COMMENT = 500;

// a player reviews one of their bookings: body is { bookingId, rating, comment }
router.post('/', requireAuth, requireRole('player'), async (req, res) => {
  const bookingId = Number(req.body.bookingId);
  const rating = req.body.rating;
  let comment = req.body.comment;

  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ message: 'Choose a booking to review' });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
  }
  if (comment === undefined || comment === null) {
    comment = null;
  } else if (typeof comment !== 'string') {
    return res.status(400).json({ message: 'Comment must be text' });
  } else {
    comment = comment.trim();
    if (comment === '') {
      comment = null;
    } else if (comment.length > MAX_COMMENT) {
      return res
        .status(400)
        .json({ message: 'Comment can be at most ' + MAX_COMMENT + ' characters' });
    }
  }

  try {
    // only finds the booking if it belongs to this player
    const found = await pool.query(
      `SELECT b.id, b.status, b.facility_id, s.end_time,
              f.owner_id, f.name AS facility_name, u.full_name AS player_name
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       JOIN facilities f ON f.id = b.facility_id
       JOIN users u ON u.id = b.player_id
       WHERE b.id = $1 AND b.player_id = $2`,
      [bookingId, req.user.id]
    );
    const booking = found.rows[0];

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ message: 'Only a paid booking can be reviewed' });
    }
    if (new Date(booking.end_time) > new Date()) {
      return res
        .status(400)
        .json({ message: 'You can review a booking after the slot has finished' });
    }

    const created = await pool.query(
      `INSERT INTO reviews (booking_id, facility_id, player_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [bookingId, booking.facility_id, req.user.id, rating, comment]
    );

    // tell the owner, but a problem here must not undo the review
    try {
      await notify(
        pool,
        booking.owner_id,
        'new_review',
        booking.player_name + ' gave ' + booking.facility_name + ' ' + rating + ' out of 5.',
        bookingId
      );
    } catch (e) {
      console.error('Notification problem:', e.message);
    }

    res.status(201).json({ review: created.rows[0] });
  } catch (err) {
    // 23505 = the booking already has a review
    if (err.code === '23505') {
      return res.status(409).json({ message: 'You have already reviewed this booking' });
    }
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// the reviews of one approved facility, newest first, with the average rating
router.get('/facility/:facilityId', requireAuth, async (req, res) => {
  const facilityId = Number(req.params.facilityId);
  if (!Number.isInteger(facilityId) || facilityId < 1 || facilityId > 2147483647) {
    return res.status(404).json({ message: 'Facility not found' });
  }

  try {
    const facility = await pool.query(
      "SELECT id FROM facilities WHERE id = $1 AND approval_status = 'approved'",
      [facilityId]
    );
    if (facility.rows.length === 0) {
      return res.status(404).json({ message: 'Facility not found' });
    }

    const stats = await pool.query(
      'SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS count FROM reviews WHERE facility_id = $1',
      [facilityId]
    );
    const list = await pool.query(
      `SELECT r.id, r.rating, r.comment, r.created_at,
              split_part(u.full_name, ' ', 1) AS player_name
       FROM reviews r
       JOIN users u ON u.id = r.player_id
       WHERE r.facility_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 50`,
      [facilityId]
    );

    res.json({
      average: stats.rows[0].average === null ? null : Number(stats.rows[0].average),
      count: Number(stats.rows[0].count),
      reviews: list.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

module.exports = router;