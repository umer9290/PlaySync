const request = require('supertest');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId, otherOwnerToken, playerToken;

async function register(label, role) {
  const res = await request(app).post('/api/auth/register').send({
    fullName: label,
    email: label.toLowerCase().replace(' ', '_') + '_' + stamp + '@slot-test.com',
    password: password,
    role: role,
  });
  return res.body;
}

// makes a facility straight in the database, so these tests need no photo upload
async function makeFacility() {
  const result = await pool.query(
    "INSERT INTO facilities (owner_id, name, address, price_per_slot) VALUES ($1, 'Slot Test Arena', 'Block 1, Karachi', 2000) RETURNING id",
    [ownerId]
  );
  return result.rows[0].id;
}

// an ISO time some days from now at the given hour (UTC), always in the future
function at(daysFromNow, hour) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  d.setUTCHours(hour);
  return d.toISOString();
}

function addSlots(token, facilityId, slots) {
  let req = request(app).post('/api/facilities/' + facilityId + '/slots');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return req.send({ slots: slots });
}

function listSlots(token, facilityId) {
  return request(app)
    .get('/api/facilities/' + facilityId + '/slots')
    .set('Authorization', 'Bearer ' + token);
}

function setStatus(token, facilityId, slotId, status) {
  return request(app)
    .patch('/api/facilities/' + facilityId + '/slots/' + slotId)
    .set('Authorization', 'Bearer ' + token)
    .send({ status: status });
}

function removeSlot(token, facilityId, slotId) {
  return request(app)
    .delete('/api/facilities/' + facilityId + '/slots/' + slotId)
    .set('Authorization', 'Bearer ' + token);
}

async function countSlots(facilityId) {
  const result = await pool.query('SELECT COUNT(*) FROM slots WHERE facility_id = $1', [facilityId]);
  return Number(result.rows[0].count);
}

beforeAll(async () => {
  const owner = await register('Owner A', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  otherOwnerToken = (await register('Owner B', 'owner')).token;
  playerToken = (await register('Player A', 'player')).token;
});

// slots are deleted together with their facility, then the users and the db connection
afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@slot-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@slot-test.com'");
  await pool.end();
});

describe('Add slots', () => {
  let facilityId;

  beforeAll(async () => {
    facilityId = await makeFacility();
  });

  test('TC-SLOT-01: owner can add back-to-back slots and they start as available', async () => {
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(2, 10), endTime: at(2, 11) },
      { startTime: at(2, 11), endTime: at(2, 12) },
    ]);
    expect(res.statusCode).toBe(201);
    expect(res.body.slots.length).toBe(2);
    expect(res.body.slots[0].status).toBe('available');
    expect(res.body.slots[0].facility_id).toBe(facilityId);
  });

  test('TC-SLOT-02: a slot overlapping an existing one is refused and nothing is saved', async () => {
    const before = await countSlots(facilityId);
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(2, 15), endTime: at(2, 16) },
      { startTime: at(2, 10).replace(':00:00', ':30:00'), endTime: at(2, 11).replace(':00:00', ':30:00') },
    ]);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe(
      'One of these slots overlaps with an existing slot or another new slot'
    );
    expect(await countSlots(facilityId)).toBe(before);
  });

  test('TC-SLOT-03: two new slots overlapping each other are refused', async () => {
    const before = await countSlots(facilityId);
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(3, 10), endTime: at(3, 12) },
      { startTime: at(3, 11), endTime: at(3, 13) },
    ]);
    expect(res.statusCode).toBe(409);
    expect(await countSlots(facilityId)).toBe(before);
  });

  test('TC-SLOT-04: a slot that starts in the past is refused', async () => {
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(-1, 10), endTime: at(-1, 11) },
    ]);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Slots must start in the future');
  });

  test('TC-SLOT-05: end time before the start time is refused', async () => {
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(4, 12), endTime: at(4, 10) },
    ]);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('End time must be after the start time');
  });

  test('TC-SLOT-06: missing or invalid times are refused', async () => {
    const missing = await addSlots(ownerToken, facilityId, [{ startTime: at(4, 10) }]);
    expect(missing.statusCode).toBe(400);
    expect(missing.body.message).toBe('Each slot needs a start time and an end time');

    const invalid = await addSlots(ownerToken, facilityId, [
      { startTime: 'not a date', endTime: 'also not a date' },
    ]);
    expect(invalid.statusCode).toBe(400);
    expect(invalid.body.message).toBe('Each slot needs a valid start time and end time');
  });

  test('TC-SLOT-07: an empty list of slots is refused', async () => {
    const res = await addSlots(ownerToken, facilityId, []);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Send at least one slot');
  });

  test('TC-SLOT-08: more than 50 slots at once are refused', async () => {
    const many = Array.from({ length: 51 }, () => ({ startTime: at(5, 1), endTime: at(5, 2) }));
    const res = await addSlots(ownerToken, facilityId, many);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('You can add at most 50 slots at once');
  });

  test('TC-SLOT-09: a player cannot add slots', async () => {
    const res = await addSlots(playerToken, facilityId, [
      { startTime: at(6, 10), endTime: at(6, 11) },
    ]);
    expect(res.statusCode).toBe(403);
  });

  test('TC-SLOT-10: adding slots without logging in is blocked', async () => {
    const res = await addSlots(null, facilityId, [{ startTime: at(6, 10), endTime: at(6, 11) }]);
    expect(res.statusCode).toBe(401);
  });

  test("TC-SLOT-11: another owner cannot add slots to this owner's facility", async () => {
    const before = await countSlots(facilityId);
    const res = await addSlots(otherOwnerToken, facilityId, [
      { startTime: at(6, 10), endTime: at(6, 11) },
    ]);
    expect(res.statusCode).toBe(403);
    expect(await countSlots(facilityId)).toBe(before);
  });

  test('TC-SLOT-12: adding slots to a facility that does not exist gives 404', async () => {
    const res = await addSlots(ownerToken, 999999999, [
      { startTime: at(6, 10), endTime: at(6, 11) },
    ]);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Facility not found');
  });
});

describe('List slots', () => {
  let facilityId;

  beforeAll(async () => {
    facilityId = await makeFacility();
    // added in the wrong order on purpose, to check the list is sorted
    await addSlots(ownerToken, facilityId, [
      { startTime: at(5, 12), endTime: at(5, 13) },
      { startTime: at(5, 10), endTime: at(5, 11) },
    ]);
    // a slot that already ended, put straight into the database
    await pool.query(
      "INSERT INTO slots (facility_id, start_time, end_time) VALUES ($1, now() - interval '3 hours', now() - interval '2 hours')",
      [facilityId]
    );
  });

  test('TC-SLOT-13: the list shows only upcoming slots, earliest first', async () => {
    const res = await listSlots(ownerToken, facilityId);
    expect(res.statusCode).toBe(200);
    expect(res.body.slots.length).toBe(2);
    expect(new Date(res.body.slots[0].start_time).toISOString()).toBe(at(5, 10));
    expect(new Date(res.body.slots[1].start_time).toISOString()).toBe(at(5, 12));
  });

  test("TC-SLOT-14: another owner cannot list this owner's slots", async () => {
    const res = await listSlots(otherOwnerToken, facilityId);
    expect(res.statusCode).toBe(403);
  });

  test('TC-SLOT-15: a player cannot use the owner slot list', async () => {
    const res = await listSlots(playerToken, facilityId);
    expect(res.statusCode).toBe(403);
  });
});

describe('Change slot status and delete', () => {
  let facilityId;
  let otherFacilityId;
  let slotA;
  let slotB;
  let otherSlot;

  beforeAll(async () => {
    facilityId = await makeFacility();
    otherFacilityId = await makeFacility();
    const res = await addSlots(ownerToken, facilityId, [
      { startTime: at(7, 10), endTime: at(7, 11) },
      { startTime: at(7, 11), endTime: at(7, 12) },
    ]);
    slotA = res.body.slots[0].id;
    slotB = res.body.slots[1].id;
    const other = await addSlots(ownerToken, otherFacilityId, [
      { startTime: at(7, 10), endTime: at(7, 11) },
    ]);
    otherSlot = other.body.slots[0].id;
  });

  test('TC-SLOT-16: owner can mark a slot as booked', async () => {
    const res = await setStatus(ownerToken, facilityId, slotA, 'booked');
    expect(res.statusCode).toBe(200);
    expect(res.body.slot.status).toBe('booked');
  });

  test('TC-SLOT-17: the owner cannot set a slot to held by hand', async () => {
    const res = await setStatus(ownerToken, facilityId, slotB, 'held');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Status must be available, booked or closed');
  });

  test('TC-SLOT-18: an unknown status is refused', async () => {
    const res = await setStatus(ownerToken, facilityId, slotB, 'sold');
    expect(res.statusCode).toBe(400);
  });

  test("TC-SLOT-19: another owner cannot change this owner's slot", async () => {
    const res = await setStatus(otherOwnerToken, facilityId, slotB, 'closed');
    expect(res.statusCode).toBe(403);

    const check = await pool.query('SELECT status FROM slots WHERE id = $1', [slotB]);
    expect(check.rows[0].status).toBe('available');
  });

  test('TC-SLOT-20: a slot from a different facility gives 404', async () => {
    const res = await setStatus(ownerToken, facilityId, otherSlot, 'closed');
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Slot not found');
  });

  test('TC-SLOT-21: a booked slot cannot be deleted', async () => {
    const res = await removeSlot(ownerToken, facilityId, slotA);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe(
      'A booked slot cannot be deleted. Mark it available or closed first'
    );
  });

  test("TC-SLOT-22: another owner cannot delete this owner's slot", async () => {
    const res = await removeSlot(otherOwnerToken, facilityId, slotB);
    expect(res.statusCode).toBe(403);

    const check = await pool.query('SELECT id FROM slots WHERE id = $1', [slotB]);
    expect(check.rows.length).toBe(1);
  });

  test('TC-SLOT-23: owner can delete an available slot', async () => {
    const res = await removeSlot(ownerToken, facilityId, slotB);
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe('Slot deleted');

    const check = await pool.query('SELECT id FROM slots WHERE id = $1', [slotB]);
    expect(check.rows.length).toBe(0);
  });
});