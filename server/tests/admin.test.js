const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let adminId, adminToken, otherAdminId;
let ownerId, ownerToken, ownerEmail;
let playerId, playerToken, playerEmail;

function emailFor(label) {
  return label.toLowerCase().replace(' ', '_') + '_' + stamp + '@admin-test.com';
}

async function register(label, role) {
  const res = await request(app).post('/api/auth/register').send({
    fullName: label,
    email: emailFor(label),
    password: password,
    role: role,
  });
  return res.body;
}

function login(email) {
  return request(app).post('/api/auth/login').send({ email: email, password: password });
}

// admins cannot register through the site, so these go straight into the database
async function makeAdmin(label) {
  const hash = await bcrypt.hash(password, 10);
  const result = await pool.query(
    "INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING id",
    [label, emailFor(label), hash]
  );
  return result.rows[0].id;
}

// a facility straight in the database, owned by Owner A, starting as pending
async function makeFacility(name) {
  const result = await pool.query(
    "INSERT INTO facilities (owner_id, name, address, price_per_slot) VALUES ($1, $2, 'Block 1, Karachi', 2000) RETURNING id",
    [ownerId, name]
  );
  return result.rows[0].id;
}

function adminGet(path) {
  return request(app).get(path).set('Authorization', 'Bearer ' + adminToken);
}

function setFacilityStatus(token, id, body) {
  return request(app)
    .patch('/api/admin/facilities/' + id + '/status')
    .set('Authorization', 'Bearer ' + token)
    .send(body);
}

function setUserStatus(token, id, body) {
  return request(app)
    .patch('/api/admin/users/' + id + '/status')
    .set('Authorization', 'Bearer ' + token)
    .send(body);
}

async function facilityRow(id) {
  const result = await pool.query(
    'SELECT approval_status, decision_reason FROM facilities WHERE id = $1',
    [id]
  );
  return result.rows[0];
}

async function userStatus(id) {
  const result = await pool.query('SELECT status FROM users WHERE id = $1', [id]);
  return result.rows[0].status;
}

// the newest log entry for something the admin acted on
async function lastAction(targetType, targetId) {
  const result = await pool.query(
    'SELECT action, reason, admin_id FROM admin_actions WHERE target_type = $1 AND target_id = $2 ORDER BY id DESC LIMIT 1',
    [targetType, targetId]
  );
  return result.rows[0];
}

beforeAll(async () => {
  adminId = await makeAdmin('Admin A');
  otherAdminId = await makeAdmin('Admin B');
  adminToken = (await login(emailFor('Admin A'))).body.token;

  const owner = await register('Owner A', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  ownerEmail = emailFor('Owner A');

  const player = await register('Player A', 'player');
  playerToken = player.token;
  playerId = player.user.id;
  playerEmail = emailFor('Player A');
});

// remove the log entries, facilities and users made here, then close the db connection
afterAll(async () => {
  await pool.query(
    "DELETE FROM admin_actions WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@admin-test.com')"
  );
  await pool.query(
    "DELETE FROM facilities WHERE owner_id IN (SELECT id FROM users WHERE email LIKE '%@admin-test.com')"
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@admin-test.com'");
  await pool.end();
});

describe('Admin: facilities', () => {
  let pendingId, approvedId, flowId, blockId;

  beforeAll(async () => {
    pendingId = await makeFacility('Pending Arena');
    approvedId = await makeFacility('Approved Arena');
    await pool.query("UPDATE facilities SET approval_status = 'approved' WHERE id = $1", [
      approvedId,
    ]);
    flowId = await makeFacility('Flow Arena');
    blockId = await makeFacility('Block Arena');
  });

  test('TC-ADM-01: admin sees facilities with their owner, pending ones first', async () => {
    const res = await adminGet('/api/admin/facilities');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(pendingId);
    expect(ids.indexOf(pendingId)).toBeLessThan(ids.indexOf(approvedId));

    const found = res.body.facilities.find((f) => f.id === pendingId);
    expect(found.owner.id).toBe(ownerId);
    expect(found.owner.email).toBe(ownerEmail);
  });

  test('TC-ADM-02: the status filter shows only that status', async () => {
    const res = await adminGet('/api/admin/facilities?status=pending');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(pendingId);
    expect(ids).not.toContain(approvedId);
    res.body.facilities.forEach((f) => expect(f.approval_status).toBe('pending'));
  });

  test('TC-ADM-03: an unknown status filter is refused', async () => {
    const res = await adminGet('/api/admin/facilities?status=sleeping');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Status must be pending, approved, rejected or blocked');
  });

  test('TC-ADM-04: owners, players and logged-out visitors cannot use the admin API', async () => {
    const owner = await request(app)
      .get('/api/admin/facilities')
      .set('Authorization', 'Bearer ' + ownerToken);
    expect(owner.statusCode).toBe(403);

    const player = await request(app)
      .get('/api/admin/facilities')
      .set('Authorization', 'Bearer ' + playerToken);
    expect(player.statusCode).toBe(403);

    const nobody = await request(app).get('/api/admin/facilities');
    expect(nobody.statusCode).toBe(401);
  });

  test('TC-ADM-05: admin can approve a pending facility and it is logged', async () => {
    const res = await setFacilityStatus(adminToken, flowId, { status: 'approved' });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.approval_status).toBe('approved');
    expect(res.body.facility.decision_reason).toBeNull();

    const log = await lastAction('facility', flowId);
    expect(log.action).toBe('approve_facility');
    expect(log.admin_id).toBe(adminId);
  });

  test('TC-ADM-06: approving an approved facility again is refused', async () => {
    const res = await setFacilityStatus(adminToken, flowId, { status: 'approved' });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This facility is already approved');
  });

  test('TC-ADM-07: only a pending facility can be rejected', async () => {
    const res = await setFacilityStatus(adminToken, flowId, {
      status: 'rejected',
      reason: 'Changed my mind',
    });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('Only a pending facility can be rejected');
  });

  test('TC-ADM-08: a rejection without a reason is refused and nothing changes', async () => {
    const res = await setFacilityStatus(adminToken, pendingId, { status: 'rejected' });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Please give a reason');
    expect((await facilityRow(pendingId)).approval_status).toBe('pending');
  });

  test('TC-ADM-09: a rejected facility shows its status and reason to its owner', async () => {
    const res = await setFacilityStatus(adminToken, pendingId, {
      status: 'rejected',
      reason: 'Photos do not show the court',
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.approval_status).toBe('rejected');

    const mine = await request(app)
      .get('/api/facilities/mine')
      .set('Authorization', 'Bearer ' + ownerToken);
    const found = mine.body.facilities.find((f) => f.id === pendingId);
    expect(found.approval_status).toBe('rejected');
    expect(found.decision_reason).toBe('Photos do not show the court');

    const log = await lastAction('facility', pendingId);
    expect(log.action).toBe('reject_facility');
    expect(log.reason).toBe('Photos do not show the court');
  });

  test('TC-ADM-10: an owner cannot approve their own facility', async () => {
    const res = await setFacilityStatus(ownerToken, blockId, { status: 'approved' });
    expect(res.statusCode).toBe(403);
    expect((await facilityRow(blockId)).approval_status).toBe('pending');
  });

  test('TC-ADM-11: a pending facility cannot be blocked', async () => {
    const res = await setFacilityStatus(adminToken, blockId, {
      status: 'blocked',
      reason: 'Not allowed yet',
    });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('Only an approved facility can be blocked');
  });

  test('TC-ADM-12: admin can block an approved facility, with a reason', async () => {
    const noReason = await setFacilityStatus(adminToken, approvedId, { status: 'blocked' });
    expect(noReason.statusCode).toBe(400);
    expect((await facilityRow(approvedId)).approval_status).toBe('approved');

    const res = await setFacilityStatus(adminToken, approvedId, {
      status: 'blocked',
      reason: 'Owner reported closed',
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.approval_status).toBe('blocked');
    expect(res.body.facility.decision_reason).toBe('Owner reported closed');
    expect((await lastAction('facility', approvedId)).action).toBe('block_facility');
  });

  test('TC-ADM-13: admin can reinstate a blocked facility and the reason is cleared', async () => {
    const res = await setFacilityStatus(adminToken, approvedId, { status: 'approved' });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.approval_status).toBe('approved');
    expect(res.body.facility.decision_reason).toBeNull();
    expect((await lastAction('facility', approvedId)).action).toBe('reinstate_facility');
  });

  test('TC-ADM-14: unknown facility gives 404 and an unknown status is refused', async () => {
    const missing = await setFacilityStatus(adminToken, 999999999, { status: 'approved' });
    expect(missing.statusCode).toBe(404);
    expect(missing.body.message).toBe('Facility not found');

    const odd = await setFacilityStatus(adminToken, blockId, { status: 'pending' });
    expect(odd.statusCode).toBe(400);
    expect(odd.body.message).toBe('Status must be approved, rejected or blocked');
  });

    test('TC-ADM-25: the approval queue lists pending facilities oldest first', async () => {
    const oldId = await makeFacility('Old Pending Arena');
    await pool.query("UPDATE facilities SET created_at = now() - interval '3 days' WHERE id = $1", [
      oldId,
    ]);

    const res = await adminGet('/api/admin/facilities?status=pending');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids.indexOf(oldId)).toBeLessThan(ids.indexOf(blockId));
  });
});

describe('Admin: users', () => {
  test('TC-ADM-15: admin can search users and no password data is returned', async () => {
    const res = await adminGet('/api/admin/users?search=' + encodeURIComponent(playerEmail));
    expect(res.statusCode).toBe(200);
    expect(res.body.users.length).toBe(1);
    expect(res.body.users[0].email).toBe(playerEmail);
    expect(res.body.users[0].role).toBe('player');
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  test('TC-ADM-16: users can be filtered by role, and an unknown role is refused', async () => {
    const res = await adminGet('/api/admin/users?role=owner&search=admin-test.com');
    expect(res.statusCode).toBe(200);
    const ids = res.body.users.map((u) => u.id);
    expect(ids).toContain(ownerId);
    expect(ids).not.toContain(playerId);
    res.body.users.forEach((u) => expect(u.role).toBe('owner'));

    const bad = await adminGet('/api/admin/users?role=wizard');
    expect(bad.statusCode).toBe(400);
    expect(bad.body.message).toBe('Role must be player, owner or admin');
  });

  test('TC-ADM-17: owners and players cannot use the user controls', async () => {
    const list = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + ownerToken);
    expect(list.statusCode).toBe(403);

    const suspend = await setUserStatus(playerToken, playerId, {
      status: 'suspended',
      reason: 'Trying it on myself',
    });
    expect(suspend.statusCode).toBe(403);
    expect(await userStatus(playerId)).toBe('active');
  });

  test('TC-ADM-18: suspending without a reason is refused', async () => {
    const res = await setUserStatus(adminToken, playerId, { status: 'suspended' });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Please give a reason');
    expect(await userStatus(playerId)).toBe('active');
  });

  test('TC-ADM-19: a suspended user cannot log in, and the suspension is logged', async () => {
    const res = await setUserStatus(adminToken, playerId, {
      status: 'suspended',
      reason: 'Too many cancelled bookings',
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.user.status).toBe('suspended');

    const attempt = await login(playerEmail);
    expect(attempt.statusCode).toBe(403);

    const log = await lastAction('user', playerId);
    expect(log.action).toBe('suspend_user');
    expect(log.reason).toBe('Too many cancelled bookings');
    expect(log.admin_id).toBe(adminId);
  });

  test('TC-ADM-20: a token from before the suspension stops working straight away', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + playerToken);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Your account has been suspended');
  });

  test('TC-ADM-21: a reactivated user can log in and use the old token again', async () => {
    const res = await setUserStatus(adminToken, playerId, { status: 'active' });
    expect(res.statusCode).toBe(200);
    expect(res.body.user.status).toBe('active');
    expect((await lastAction('user', playerId)).action).toBe('reactivate_user');

    const attempt = await login(playerEmail);
    expect(attempt.statusCode).toBe(200);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + playerToken);
    expect(me.statusCode).toBe(200);
  });

  test('TC-ADM-22: reactivating an active user is refused', async () => {
    const res = await setUserStatus(adminToken, playerId, { status: 'active' });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This user is already active');
  });

  test('TC-ADM-23: the admin cannot suspend themselves or another admin', async () => {
    const self = await setUserStatus(adminToken, adminId, {
      status: 'suspended',
      reason: 'Testing',
    });
    expect(self.statusCode).toBe(400);
    expect(self.body.message).toBe('You cannot change your own account');

    const other = await setUserStatus(adminToken, otherAdminId, {
      status: 'suspended',
      reason: 'Testing',
    });
    expect(other.statusCode).toBe(403);
    expect(other.body.message).toBe('Admin accounts cannot be suspended here');
    expect(await userStatus(otherAdminId)).toBe('active');
  });

  test('TC-ADM-24: an unknown user gives 404 and an unknown status is refused', async () => {
    const missing = await setUserStatus(adminToken, 999999999, {
      status: 'suspended',
      reason: 'Nobody',
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.body.message).toBe('User not found');

    const odd = await setUserStatus(adminToken, playerId, { status: 'banned' });
    expect(odd.statusCode).toBe(400);
    expect(odd.body.message).toBe('Status must be active or suspended');
  });
});