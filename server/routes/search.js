const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/search/facilities?q=...&sport=...&min_price=...&max_price=...
router.get('/facilities', async (req, res) => {
  const { q, sport, min_price, max_price } = req.query;

  const conditions = ["f.approval_status = 'approved'"];
  const values = [];

  if (q && q.trim() !== '') {
    values.push('%' + q.trim() + '%');
    const n = values.length;
    conditions.push(
      `(f.name ILIKE $${n} OR f.address ILIKE $${n} OR f.description ILIKE $${n})`
    );
  }

  if (sport && sport.trim() !== '') {
    values.push(sport.trim());
    conditions.push(
      `EXISTS (SELECT 1 FROM facility_sports s WHERE s.facility_id = f.id AND s.sport = $${values.length})`
    );
  }

  let minPrice = null;
  let maxPrice = null;

  if (min_price !== undefined && min_price !== '') {
    minPrice = Number(min_price);
    if (Number.isNaN(minPrice) || minPrice < 0) {
      return res.status(400).json({ message: 'Price must be a number of 0 or more' });
    }
    values.push(minPrice);
    conditions.push(`f.price_per_slot >= $${values.length}`);
  }

  if (max_price !== undefined && max_price !== '') {
    maxPrice = Number(max_price);
    if (Number.isNaN(maxPrice) || maxPrice < 0) {
      return res.status(400).json({ message: 'Price must be a number of 0 or more' });
    }
    values.push(maxPrice);
    conditions.push(`f.price_per_slot <= $${values.length}`);
  }

  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    return res.status(400).json({ message: 'Minimum price cannot be more than the maximum price' });
  }

  const sql = `
    SELECT f.id, f.name, f.description, f.address, f.latitude, f.longitude, f.price_per_slot,
           COALESCE((SELECT array_agg(s.sport ORDER BY s.sport)
                     FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports,
           COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.sort_order, p.id)
                     FROM facility_photos p WHERE p.facility_id = f.id), '[]'::json) AS photos
    FROM facilities f
    WHERE ${conditions.join(' AND ')}
    ORDER BY f.name
  `;

  try {
    const result = await pool.query(sql, values);
    const facilities = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      address: row.address,
      latitude: row.latitude === null ? null : Number(row.latitude),
      longitude: row.longitude === null ? null : Number(row.longitude),
      price_per_slot: Number(row.price_per_slot),
      sports: row.sports,
      photos: row.photos,
    }));
    res.json({ facilities });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

module.exports = router;