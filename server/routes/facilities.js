const express = require('express');
const fs = require('fs');
const path = require('path');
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

// loads one facility and sends it back
async function sendFacility(res, facilityId, status = 200, extra = {}) {
  const result = await pool.query(FACILITY_SELECT + ' WHERE f.id = $1', [facilityId]);
  res.status(status).json({ facility: formatFacility(result.rows[0]), ...extra });
}

// deletes a saved photo file from the uploads folder
function deleteStoredFile(url) {
  fs.unlink(path.join(__dirname, '..', url), () => {});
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

// checks the facility details. Gives back { error } or { data }
function validateDetails(body) {
  const { name, description, address, latitude, longitude, pricePerSlot } = body;

  const cleanName = String(name || '').trim();
  if (cleanName.length < 3 || cleanName.length > 100) {
    return { error: 'Facility name must be between 3 and 100 characters' };
  }

  const cleanAddress = String(address || '').trim();
  if (!cleanAddress) {
    return { error: 'Address is required' };
  }
  if (cleanAddress.length > 255) {
    return { error: 'Address must be 255 characters or less' };
  }

  // a price of 0 is allowed, so check for "missing" instead of "falsy"
  const priceText = pricePerSlot === undefined || pricePerSlot === null ? '' : String(pricePerSlot).trim();
  const price = Number(priceText);
  if (priceText === '' || !Number.isFinite(price) || price < 0 || price > 99999999) {
    return { error: 'Price must be a number of 0 or more' };
  }

  const sports = [...new Set([].concat(body.sports || []))];
  if (sports.length === 0) {
    return { error: 'Choose at least one sport' };
  }
  if (!sports.every((s) => SPORTS.includes(s))) {
    return { error: 'One of the selected sports is not in the list' };
  }

  // map position is optional, but if one coordinate is sent we need both
  let lat = null;
  let lng = null;
  const hasLat = latitude !== undefined && latitude !== null && latitude !== '';
  const hasLng = longitude !== undefined && longitude !== null && longitude !== '';
  if (hasLat || hasLng) {
    lat = Number(latitude);
    lng = Number(longitude);
    const bad =
      !hasLat || !hasLng ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180;
    if (bad) {
      return { error: 'Map position must have a valid latitude and longitude' };
    }
  }

  return {
    data: {
      name: cleanName,
      description: String(description || '').trim() || null,
      address: cleanAddress,
      price: price,
      sports: sports,
      lat: lat,
      lng: lng,
    },
  };
}

// makes sure the facility exists and belongs to the logged-in owner (FR-019)
async function loadOwnFacility(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(404).json({ message: 'Facility not found' });
  }
  try {
    const result = await pool.query('SELECT id, owner_id FROM facilities WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Facility not found' });
    }
    if (result.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ message: 'You can only manage your own facilities' });
    }
    req.facilityId = id;
    next();
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
}

// add a new facility (it starts as pending)
router.post('/', requireAuth, requireRole('owner'), handleUpload, async (req, res) => {
  const files = req.files || [];

  // if anything is wrong, delete the uploaded photos and send the error
  function fail(message) {
    removeFiles(files);
    return res.status(400).json({ message });
  }

  if (req.rejectedFiles && req.rejectedFiles.length > 0) {
    return fail('Only JPEG and PNG photos are allowed. Rejected: ' + req.rejectedFiles.join(', '));
  }

  const { error, data } = validateDetails(req.body);
  if (error) {
    return fail(error);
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
      [req.user.id, data.name, data.description, data.address, data.lat, data.lng, data.price]
    );
    const facilityId = created.rows[0].id;

    for (const sport of data.sports) {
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
    await sendFacility(res, facilityId, 201);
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

// the list of sports an owner can choose from
router.get('/sports', (req, res) => {
  res.json({ sports: SPORTS });
});

// one of the owner's facilities (used to fill the edit form)
router.get('/:id', requireAuth, requireRole('owner'), loadOwnFacility, async (req, res) => {
  try {
    await sendFacility(res, req.facilityId);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

// change the details of an own facility. The approval status stays as it is.
router.put('/:id', requireAuth, requireRole('owner'), loadOwnFacility, async (req, res) => {
  const { error, data } = validateDetails(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE facilities
       SET name = $1, description = $2, address = $3, latitude = $4,
           longitude = $5, price_per_slot = $6, updated_at = NOW()
       WHERE id = $7`,
      [data.name, data.description, data.address, data.lat, data.lng, data.price, req.facilityId]
    );

    await client.query('DELETE FROM facility_sports WHERE facility_id = $1', [req.facilityId]);
    for (const sport of data.sports) {
      await client.query(
        'INSERT INTO facility_sports (facility_id, sport) VALUES ($1, $2)',
        [req.facilityId, sport]
      );
    }

    await client.query('COMMIT');
    await sendFacility(res, req.facilityId);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  } finally {
    client.release();
  }
});

// add more photos to an own facility. Valid files are kept, the others are listed.
router.post('/:id/photos', requireAuth, requireRole('owner'), loadOwnFacility, handleUpload, async (req, res) => {
  const files = req.files || [];
  const rejected = (req.rejectedFiles || []).map((n) => n + ' (only JPEG and PNG are allowed)');

  if (files.length === 0) {
    return res.status(400).json({
      message: rejected.length > 0 ? 'No valid photos were uploaded' : 'Choose at least one photo',
      rejected: rejected,
    });
  }

  const client = await pool.connect();
  try {
    const info = await client.query(
      'SELECT COUNT(*) AS count, COALESCE(MAX(sort_order), -1) + 1 AS next FROM facility_photos WHERE facility_id = $1',
      [req.facilityId]
    );
    const count = Number(info.rows[0].count);
    const next = Number(info.rows[0].next);

    if (count + files.length > MAX_FILES) {
      removeFiles(files);
      return res.status(400).json({
        message: 'A facility can have at most ' + MAX_FILES + ' photos (this one has ' + count + ')',
        rejected: rejected,
      });
    }

    await client.query('BEGIN');
    for (let i = 0; i < files.length; i++) {
      await client.query(
        'INSERT INTO facility_photos (facility_id, url, sort_order) VALUES ($1, $2, $3)',
        [req.facilityId, photoUrl(files[i]), next + i]
      );
    }
    await client.query('COMMIT');
    await sendFacility(res, req.facilityId, 201, { rejected: rejected });
  } catch (err) {
    await client.query('ROLLBACK');
    removeFiles(files);
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  } finally {
    client.release();
  }
});

// remove one photo. At least one photo has to stay.
router.delete('/:id/photos/:photoId', requireAuth, requireRole('owner'), loadOwnFacility, async (req, res) => {
  const photoId = Number(req.params.photoId);
  try {
    const photos = await pool.query(
      'SELECT id, url FROM facility_photos WHERE facility_id = $1',
      [req.facilityId]
    );
    const photo = photos.rows.find((p) => p.id === photoId);
    if (!photo) {
      return res.status(404).json({ message: 'Photo not found' });
    }
    if (photos.rows.length <= 1) {
      return res.status(400).json({ message: 'A facility must keep at least one photo' });
    }

    await pool.query('DELETE FROM facility_photos WHERE id = $1', [photoId]);
    deleteStoredFile(photo.url);
    await sendFacility(res, req.facilityId);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

module.exports = router;