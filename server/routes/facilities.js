const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { SPORTS } = require('../utils/sports');
const { upload, photoUrl, removeFiles, MAX_FILES } = require('../utils/upload');

const router = express.Router();

// one query that gives a facility together with its sports and photos
const FACILITY_SELECT = `
  SELECT f.id, f.owner_id, f.name, f.description, f.address,
         f.latitude, f.longitude, f.price_per_slot,
         f.approval_status, f.decision_reason, f.created_at,
         COALESCE((SELECT array_agg(s.sport ORDER BY s.sport)
                   FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports,
         COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url)
                                   ORDER BY p.sort_order, p.id)
                   FROM facility_photos p WHERE p.facility_id = f.id), '[]'::json) AS photos
  FROM facilities f
`;

// postgres sends numbers as text, so turn them back into numbers
function formatFacility(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    address: row.address,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    price_per_slot: Number(row.price_per_slot),
    approval_status: row.approval_status,
    decision_reason: row.decision_reason,
    sports: row.sports,
    photos: row.photos,
    created_at: row.created_at,
  };
}

// runs multer and turns its errors into normal messages
function handleUpload(req, res, next) {
  upload.array('photos', MAX_FILES)(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'Each photo must be 5 MB or smaller' });
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE' && err.field !== 'photos') {
      return res.status(400).json({ message: 'Photos must be sent in a field named "photos"' });
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ message: 'You can upload at most ' + MAX_FILES + ' photos' });
    }
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  });
}

// add a new facility (it starts as pending)
router.post('/', requireAuth, requireRole('owner'), handleUpload, async (req, res) => {
  const files = req.files || [];
  const { name, description, address, latitude, longitude, pricePerSlot } = req.body;

  // if anything is wrong, delete the uploaded photos and send the error
  function fail(message) {
    removeFiles(files);
    return res.status(400).json({ message });
  }

  if (req.rejectedFiles && req.rejectedFiles.length > 0) {
    return fail('Only JPEG and PNG photos are allowed. Rejected: ' + req.rejectedFiles.join(', '));
  }

  const cleanName = (name || '').trim();
  if (cleanName.length < 3 || cleanName.length > 100) {
    return fail('Facility name must be between 3 and 100 characters');
  }

  const cleanAddress = (address || '').trim();
  if (!cleanAddress) {
    return fail('Address is required');
  }
  if (cleanAddress.length > 255) {
    return fail('Address must be 255 characters or less');
  }

  const price = Number(pricePerSlot);
  if (!pricePerSlot || !Number.isFinite(price) || price < 0 || price > 99999999) {
    return fail('Price must be a number of 0 or more');
  }

  const sports = [...new Set([].concat(req.body.sports || []))];
  if (sports.length === 0) {
    return fail('Choose at least one sport');
  }
  if (!sports.every((s) => SPORTS.includes(s))) {
    return fail('One of the selected sports is not in the list');
  }

  // map position is optional, but if one coordinate is sent we need both
  let lat = null;
  let lng = null;
  const hasLat = latitude !== undefined && latitude !== '';
  const hasLng = longitude !== undefined && longitude !== '';
  if (hasLat || hasLng) {
    lat = Number(latitude);
    lng = Number(longitude);
    const bad =
      !hasLat || !hasLng ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180;
    if (bad) {
      return fail('Map position must have a valid latitude and longitude');
    }
  }

  if (files.length === 0) {
    return fail('Add at least one photo');
  }

  // save everything together, or nothing at all
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const created = await client.query(
      `INSERT INTO facilities
         (owner_id, name, description, address, latitude, longitude, price_per_slot)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [req.user.id, cleanName, (description || '').trim() || null, cleanAddress, lat, lng, price]
    );
    const facilityId = created.rows[0].id;

    for (const sport of sports) {
      await client.query(
        'INSERT INTO facility_sports (facility_id, sport) VALUES ($1, $2)',
        [facilityId, sport]
      );
    }

    for (let i = 0; i < files.length; i++) {
      await client.query(
        'INSERT INTO facility_photos (facility_id, url, sort_order) VALUES ($1, $2, $3)',
        [facilityId, photoUrl(files[i]), i]
      );
    }

    await client.query('COMMIT');

    const result = await pool.query(FACILITY_SELECT + ' WHERE f.id = $1', [facilityId]);
    res.status(201).json({ facility: formatFacility(result.rows[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    removeFiles(files);
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  } finally {
    client.release();
  }
});

// the logged-in owner's own facilities, with their approval status
router.get('/mine', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const result = await pool.query(
      FACILITY_SELECT + ' WHERE f.owner_id = $1 ORDER BY f.created_at DESC',
      [req.user.id]
    );
    res.json({ facilities: result.rows.map(formatFacility) });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

module.exports = router;