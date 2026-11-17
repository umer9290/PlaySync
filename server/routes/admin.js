const express = require('express');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// every route in this file is for admins only
router.use(requireAuth, requireRole('admin'));

const STATUSES = ['pending', 'approved', 'rejected', 'blocked'];
const DECISIONS = ['approved', 'rejected', 'blocked'];

// a facility with its owner, sports and photos
const FACILITY_QUERY = `
  SELECT f.id, f.name, f.description, f.address, f.latitude, f.longitude,
         f.price_per_slot, f.approval_status, f.decision_reason, f.decided_at, f.created_at,
         u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email,
         COALESCE((SELECT array_agg(s.sport ORDER BY s.sport)
                   FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports,
         COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.sort_order, p.id)
                   FROM facility_photos p WHERE p.facility_id = f.id), '[]'::json) AS photos
  FROM facilities f
  JOIN users u ON u.id = f.owner_id
`;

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
    decided_at: row.decided_at,
    created_at: row.created_at,
    owner: { id: row.owner_id, full_name: row.owner_name, email: row.owner_email },
    sports: row.sports,
    photos: row.photos,
  };
}

// all facilities, pending ones first. Optional ?status=pending
router.get('/facilities', async (req, res) => {
  try {
    const status = req.query.status;
    if (status !== undefined && !STATUSES.includes(status)) {
      return res
        .status(400)
        .json({ message: 'Status must be pending, approved, rejected or blocked' });
    }

    const params = [];
    let where = '';
    if (status) {
      params.push(status);
      where = 'WHERE f.approval_status = $1';
    }

    const result = await pool.query(
      FACILITY_QUERY +
        where +
            " ORDER BY (f.approval_status = 'pending') DESC, CASE WHEN f.approval_status = 'pending' THEN f.created_at END ASC, f.created_at DESC",
      params
    );
    res.json({ facilities: result.rows.map(formatFacility) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// approve, reject or block a facility: body is { status, reason }
// approving a blocked facility reinstates it
router.patch('/facilities/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  if (!Number.isInteger(id)) {
    return res.status(404).json({ message: 'Facility not found' });
  }
  if (!DECISIONS.includes(status)) {
    return res.status(400).json({ message: 'Status must be approved, rejected or blocked' });
  }
  if ((status === 'rejected' || status === 'blocked') && reason === '') {
    return res.status(400).json({ message: 'Please give a reason' });
  }
  if (reason.length > 500) {
    return res.status(400).json({ message: 'The reason must be 500 characters or less' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const found = await client.query(
      'SELECT approval_status FROM facilities WHERE id = $1 FOR UPDATE',
      [id]
    );

    let problem = null;
    let current = null;
    if (found.rows.length === 0) {
      problem = { code: 404, message: 'Facility not found' };
    } else {
      current = found.rows[0].approval_status;
      if (current === status) {
        problem = { code: 409, message: 'This facility is already ' + status };
      } else if (status === 'blocked' && current !== 'approved') {
        problem = { code: 409, message: 'Only an approved facility can be blocked' };
      } else if (status === 'rejected' && current !== 'pending') {
        problem = { code: 409, message: 'Only a pending facility can be rejected' };
      }
    }
    if (problem) {
      await client.query('ROLLBACK');
      return res.status(problem.code).json({ message: problem.message });
    }

    // an approval clears any old reason
    const savedReason = status === 'approved' ? null : reason;
    await client.query(
      `UPDATE facilities
       SET approval_status = $1, decision_reason = $2, decided_at = now(), updated_at = now()
       WHERE id = $3`,
      [status, savedReason, id]
    );

    let action = 'approve_facility';
    if (status === 'approved' && current === 'blocked') action = 'reinstate_facility';
    if (status === 'rejected') action = 'reject_facility';
    if (status === 'blocked') action = 'block_facility';

    // keep a record of what the admin did
    await client.query(
      `INSERT INTO admin_actions (admin_id, action, target_type, target_id, reason)
       VALUES ($1, $2, 'facility', $3, $4)`,
      [req.user.id, action, id, savedReason]
    );

    await client.query('COMMIT');

    const updated = await pool.query(FACILITY_QUERY + 'WHERE f.id = $1', [id]);
    res.json({ facility: formatFacility(updated.rows[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

// list users. Optional ?search=text&role=player&status=suspended
router.get('/users', async (req, res) => {
  try {
    const { search, role, status } = req.query;
    if (role !== undefined && !['player', 'owner', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role must be player, owner or admin' });
    }
    if (status !== undefined && !['active', 'suspended'].includes(status)) {
      return res.status(400).json({ message: 'Status must be active or suspended' });
    }

    const conditions = [];
    const params = [];
    if (role) {
      params.push(role);
      conditions.push('role = $' + params.length);
    }
    if (status) {
      params.push(status);
      conditions.push('status = $' + params.length);
    }
    if (typeof search === 'string' && search.trim() !== '') {
      params.push('%' + search.trim() + '%');
      conditions.push(
        '(full_name ILIKE $' + params.length + ' OR email ILIKE $' + params.length + ')'
      );
    }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const result = await pool.query(
      'SELECT id, full_name, email, role, status, created_at FROM users ' +
        where +
        ' ORDER BY created_at DESC LIMIT 100',
      params
    );
    res.json({ users: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
});

// suspend or reactivate a user: body is { status, reason }
router.patch('/users/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  if (!Number.isInteger(id)) {
    return res.status(404).json({ message: 'User not found' });
  }
  if (status !== 'active' && status !== 'suspended') {
    return res.status(400).json({ message: 'Status must be active or suspended' });
  }
  if (status === 'suspended' && reason === '') {
    return res.status(400).json({ message: 'Please give a reason' });
  }
  if (reason.length > 500) {
    return res.status(400).json({ message: 'The reason must be 500 characters or less' });
  }
  if (id === req.user.id) {
    return res.status(400).json({ message: 'You cannot change your own account' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const found = await client.query('SELECT role, status FROM users WHERE id = $1 FOR UPDATE', [
      id,
    ]);

    let problem = null;
    if (found.rows.length === 0) {
      problem = { code: 404, message: 'User not found' };
    } else if (found.rows[0].role === 'admin') {
      problem = { code: 403, message: 'Admin accounts cannot be suspended here' };
    } else if (found.rows[0].status === status) {
      problem = { code: 409, message: 'This user is already ' + status };
    }
    if (problem) {
      await client.query('ROLLBACK');
      return res.status(problem.code).json({ message: problem.message });
    }

    await client.query('UPDATE users SET status = $1 WHERE id = $2', [status, id]);

    const action = status === 'suspended' ? 'suspend_user' : 'reactivate_user';
    await client.query(
      `INSERT INTO admin_actions (admin_id, action, target_type, target_id, reason)
       VALUES ($1, $2, 'user', $3, $4)`,
      [req.user.id, action, id, reason === '' ? null : reason]
    );

    await client.query('COMMIT');

    const updated = await pool.query(
      'SELECT id, full_name, email, role, status, created_at FROM users WHERE id = $1',
      [id]
    );
    res.json({ user: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  } finally {
    client.release();
  }
});

module.exports = router;