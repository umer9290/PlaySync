const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { SPORTS } = require('../utils/sports');
const { expireHolds } = require('../utils/expireHolds');

const router = express.Router();

router.use(requireAuth);

// GET /api/search/facilities?q=...&sport=...&min_price=...&max_price=...&lat=...&lng=...&radius_km=...
router.get('/facilities', async (req, res) => {
  const { q, sport, min_price, max_price, lat, lng, radius_km } = req.query;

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
    conditions.push(`${distanceSql} <= $${values.length}::float`);
  }

  const orderBy = hasLocation ? 'distance_km, f.name' : 'f.name';

  const sql = `
    SELECT f.id, f.name, f.description, f.address, f.latitude, f.longitude, f.price_per_slot,
           ${distanceSql} AS distance_km,
           (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.facility_id = f.id) AS avg_rating,
           (SELECT COUNT(*) FROM reviews r WHERE r.facility_id = f.id) AS review_count,
           COALESCE((SELECT array_agg(s.sport ORDER BY s.sport)
                     FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports,
           COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.sort_order, p.id)
                     FROM facility_photos p WHERE p.facility_id = f.id), '[]'::json) AS photos
    FROM facilities f
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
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
      distance_km: row.distance_km === null ? null : Math.round(row.distance_km * 10) / 10,
      avg_rating: row.avg_rating === null ? null : Number(row.avg_rating),
      review_count: Number(row.review_count),
      sports: row.sports,
      photos: row.photos,
    }));
    res.json({ facilities });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// GET /api/search/facilities/:id  (one approved facility with its upcoming slots)
router.get('/facilities/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return res.status(404).json({ message: 'Facility not found' });
  }

  try {
    const result = await pool.query(
      `SELECT f.id, f.name, f.description, f.address, f.latitude, f.longitude, f.price_per_slot,
              COALESCE((SELECT array_agg(s.sport ORDER BY s.sport)
                        FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports,
              COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.sort_order, p.id)
                        FROM facility_photos p WHERE p.facility_id = f.id), '[]'::json) AS photos
       FROM facilities f
       WHERE f.id = $1 AND f.approval_status = 'approved'`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Facility not found' });
    }

    const row = result.rows[0];
    await expireHolds(pool);
    const slotResult = await pool.query(
      `SELECT id, start_time, end_time, status
       FROM slots
       WHERE facility_id = $1 AND end_time > now()
       ORDER BY start_time`,
      [id]
    );

    res.json({
      facility: {
        id: row.id,
        name: row.name,
        description: row.description,
        address: row.address,
        latitude: row.latitude === null ? null : Number(row.latitude),
        longitude: row.longitude === null ? null : Number(row.longitude),
        price_per_slot: Number(row.price_per_slot),
        sports: row.sports,
        photos: row.photos,
        slots: slotResult.rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// GET /api/search/sports  (sports offered by approved facilities, for the filter box)
// GET /api/search/sports  (the full sports list, for the filter box)
router.get('/sports', (req, res) => {
  res.json({ sports: SPORTS });
});

module.exports = router;