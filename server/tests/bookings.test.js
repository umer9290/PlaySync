const request = require('supertest');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId, otherOwnerToken;
let p1Token, p1Id, p2Token;
let facilityId, pendingFacilityId;
let counter = 0;

async function register(label, role, phone) {
  const body = {
    fullName: label,
    email: label.toLowerCase().replace(/ /g, '_') + '_' + stamp + '@booking-test.com',
    password: password,
    role: role,
  };
  if (phone) body.phone = phone;
  const res = await request(app).post('/api/auth/register').send(body);
  return res.body;
}

// makes a facility straight in the database, so these tests need no photo upload
async function makeFacility(approval) {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, address, price_per_slot, approval_status)
     VALUES ($1, 'Booking Test Arena', 'Block 2, Karachi', 2000, $2) RETURNING id`,
    [ownerId, approval]
  );
  return result.rows[0].id;
}

// makes a one hour slot that starts the given number of hours from now
// every call uses a new hour so the slots of one facility never overlap
async function makeSlot(forFacility, hoursFromNow, status) {
  const start = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const result = await pool.query(
    'INSERT INTO slots (facility_id, start_time, end_time, status) VALUES ($1, $2, $3, $4) RETURNING id',
    [forFacility, start.toISOString(), end.toISOString(), status || 'available']
  );
  return result.rows[0].id;
}

// a free slot in the future for the approved facility
async function freshSlot() {
  counter++;
  return makeSlot(facilityId, 24 + counter);
}

async function slotStatus(slotId) {
  const result = await pool.query('SELECT status FROM slots WHERE id = $1', [slotId]);
  return result.rows[0].status;
}

async function bookingStatus(bookingId) {
  const result = await pool.query('SELECT status FROM bookings WHERE id = $1', [bookingId]);
  return result.rows[0].status;
}

function book(token, slotId) {
  let req = request(app).post('/api/bookings');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return req.send({ slotId: slotId });
}

function cancel(token, bookingId) {
  let req = request(app).patch('/api/bookings/' + bookingId + '/cancel');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return req;
}

function myBookings(token) {
  let req = request(app).get('/api/bookings/mine');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return req;
}

function ownerBookings(token) {
  let req = request(app).get('/api/bookings/owner');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return req;
}

function setSlotStatus(token, slotId, status) {
  return request(app)
    .patch('/api/facilities/' + facilityId + '/slots/' + slotId)
    .set('Authorization', 'Bearer ' + token)
    .send({ status: status });
}

beforeAll(async () => {
  const owner = await register('Owner A', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  otherOwnerToken = (await register('Owner B', 'owner')).token;

  const p1 = await register('Player One', 'player', '03001234567');
  p1Token = p1.token;
  p1Id = p1.user.id;
  p2Token = (await register('Player Two', 'player')).token;

  facilityId = await makeFacility('approved');
  pendingFacilityId = await makeFacility('pending');
});

// bookings and slots go away with the facility and the users
afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@booking-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@booking-test.com'");
  await pool.end();
});

describe('Create a booking', () => {
  test('TC-BKG-01: a player can book an available slot and it is held as pending', async () => {
    const slotId = await freshSlot();
    const res = await book(p1Token, slotId);
    expect(res.statusCode).toBe(201);
    expect(res.body.booking.status).toBe('pending');
    expect(Number(res.body.booking.price)).toBe(2000);
    expect(res.body.booking.slot_id).toBe(slotId);
    expect(new Date(res.body.booking.expires_at) > new Date()).toBe(true);
    expect(await slotStatus(slotId)).toBe('held');
  });

  test('TC-BKG-02: the same player cannot book the same slot twice', async () => {
    const slotId = await freshSlot();
    await book(p1Token, slotId);
    const res = await book(p1Token, slotId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This slot is no longer available');
  });

  test('TC-BKG-03: a second player cannot book a slot that is already held', async () => {
    const slotId = await freshSlot();
    await book(p1Token, slotId);
    const res = await book(p2Token, slotId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This slot is no longer available');
  });

  test('TC-BKG-04: booking without a token is refused', async () => {
    const slotId = await freshSlot();
    const res = await book(null, slotId);
    expect(res.statusCode).toBe(401);
  });

  test('TC-BKG-05: an owner cannot book a slot', async () => {
    const slotId = await freshSlot();
    const res = await book(ownerToken, slotId);
    expect(res.statusCode).toBe(403);
    expect(await slotStatus(slotId)).toBe('available');
  });

  test('TC-BKG-06: booking without a slot id is refused', async () => {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', 'Bearer ' + p1Token)
      .send({});
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Choose a slot to book');
  });

  test('TC-BKG-07: booking a slot that does not exist gives 404', async () => {
    const res = await book(p1Token, 999999999);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Slot not found');
  });

  test('TC-BKG-08: a slot of a facility that is not approved cannot be booked', async () => {
    const slotId = await makeSlot(pendingFacilityId, 30);
    const res = await book(p1Token, slotId);
    expect(res.statusCode).toBe(404);
    expect(await slotStatus(slotId)).toBe('available');
  });

  test('TC-BKG-09: a slot that has already started cannot be booked', async () => {
    const slotId = await makeSlot(facilityId, -3);
    const res = await book(p1Token, slotId);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This slot has already started');
  });

  test('TC-BKG-10: a closed slot cannot be booked', async () => {
    counter++;
    const slotId = await makeSlot(facilityId, 24 + counter, 'closed');
    const res = await book(p1Token, slotId);
    expect(res.statusCode).toBe(409);
  });

  test('TC-BKG-11: when a hold has expired the slot can be booked by someone else', async () => {
    const slotId = await freshSlot();
    const first = await book(p1Token, slotId);
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [
      first.body.booking.id,
    ]);
    const second = await book(p2Token, slotId);
    expect(second.statusCode).toBe(201);
    expect(await bookingStatus(first.body.booking.id)).toBe('expired');
    expect(await bookingStatus(second.body.booking.id)).toBe('pending');
  });

  test('TC-BKG-12: two players booking the same slot at the same time, only one wins', async () => {
    const slotId = await freshSlot();
    const results = await Promise.all([book(p1Token, slotId), book(p2Token, slotId)]);
    const codes = results.map((r) => r.statusCode).sort();
    expect(codes).toEqual([201, 409]);
    const count = await pool.query(
      "SELECT COUNT(*) FROM bookings WHERE slot_id = $1 AND status IN ('pending', 'confirmed')",
      [slotId]
    );
    expect(Number(count.rows[0].count)).toBe(1);
  });
});

describe('Player booking list', () => {
  let slotId, bookingId;

  beforeAll(async () => {
    slotId = await freshSlot();
    const res = await book(p2Token, slotId);
    bookingId = res.body.booking.id;
  });

  test('TC-BKG-13: a player sees their own booking with the facility name', async () => {
    const res = await myBookings(p2Token);
    expect(res.statusCode).toBe(200);
    const found = res.body.bookings.find((b) => b.id === bookingId);
    expect(found).toBeDefined();
    expect(found.facility_name).toBe('Booking Test Arena');
    expect(found.slot_id).toBe(slotId);
    expect(found.start_time).toBeDefined();
    expect(found.end_time).toBeDefined();
  });

  test('TC-BKG-14: a player does not see another player\'s bookings', async () => {
    const res = await myBookings(p1Token);
    expect(res.statusCode).toBe(200);
    const found = res.body.bookings.find((b) => b.id === bookingId);
    expect(found).toBeUndefined();
  });

  test('TC-BKG-15: the player list is refused without a token and for owners', async () => {
    expect((await myBookings(null)).statusCode).toBe(401);
    expect((await myBookings(ownerToken)).statusCode).toBe(403);
  });
});

describe('Cancel a booking', () => {
  test('TC-BKG-16: a player can cancel a pending booking and the slot is free again', async () => {
    const slotId = await freshSlot();
    const created = await book(p1Token, slotId);
    const res = await cancel(p1Token, created.body.booking.id);
    expect(res.statusCode).toBe(200);
    expect(res.body.booking.status).toBe('cancelled');
    expect(res.body.booking.cancelled_at).not.toBeNull();
    expect(await slotStatus(slotId)).toBe('available');
  });

  test('TC-BKG-17: a player cannot cancel another player\'s booking', async () => {
    const slotId = await freshSlot();
    const created = await book(p1Token, slotId);
    const res = await cancel(p2Token, created.body.booking.id);
    expect(res.statusCode).toBe(404);
    expect(await bookingStatus(created.body.booking.id)).toBe('pending');
  });

  test('TC-BKG-18: cancelling a booking twice gives 409', async () => {
    const slotId = await freshSlot();
    const created = await book(p1Token, slotId);
    await cancel(p1Token, created.body.booking.id);
    const res = await cancel(p1Token, created.body.booking.id);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This booking is already cancelled');
  });

  test('TC-BKG-19: a paid (confirmed) booking can be cancelled and frees the slot', async () => {
    const slotId = await freshSlot();
    const created = await book(p1Token, slotId);
    const bookingId = created.body.booking.id;
    await pool.query("UPDATE bookings SET status = 'confirmed' WHERE id = $1", [bookingId]);
    await pool.query("UPDATE slots SET status = 'booked' WHERE id = $1", [slotId]);

    const res = await cancel(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(await slotStatus(slotId)).toBe('available');
  });

  test('TC-BKG-20: a booking id that is not a number gives 400', async () => {
    const res = await cancel(p1Token, 'abc');
    expect(res.statusCode).toBe(400);
  });

  test('TC-BKG-21: a booking whose slot has already started cannot be cancelled', async () => {
    const slotId = await makeSlot(facilityId, -6, 'booked');
    const inserted = await pool.query(
      `INSERT INTO bookings (slot_id, facility_id, player_id, status, price)
       VALUES ($1, $2, $3, 'confirmed', 2000) RETURNING id`,
      [slotId, facilityId, p1Id]
    );
    const res = await cancel(p1Token, inserted.rows[0].id);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This slot has already started');
  });
});

describe('Owner bookings and slot guard', () => {
  let slotId, bookingId;

  beforeAll(async () => {
    slotId = await freshSlot();
    const res = await book(p1Token, slotId);
    bookingId = res.body.booking.id;
  });

  test('TC-BKG-22: an owner sees bookings at their facility with the player contact details', async () => {
    const res = await ownerBookings(ownerToken);
    expect(res.statusCode).toBe(200);
    const found = res.body.bookings.find((b) => b.id === bookingId);
    expect(found).toBeDefined();
    expect(found.player_name).toBe('Player One');
    expect(found.player_email).toContain('@booking-test.com');
    expect(found.player_phone).toBe('03001234567');
    expect(found.facility_name).toBe('Booking Test Arena');
  });

  test('TC-BKG-23: an owner does not see bookings of another owner\'s facility', async () => {
    const res = await ownerBookings(otherOwnerToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.bookings.length).toBe(0);
  });

  test('TC-BKG-24: the owner booking list is refused for players and without a token', async () => {
    expect((await ownerBookings(p1Token)).statusCode).toBe(403);
    expect((await ownerBookings(null)).statusCode).toBe(401);
  });

  test('TC-BKG-25: an owner cannot close or reopen a slot that has an active booking', async () => {
    const closed = await setSlotStatus(ownerToken, slotId, 'closed');
    expect(closed.statusCode).toBe(409);
    const reopened = await setSlotStatus(ownerToken, slotId, 'available');
    expect(reopened.statusCode).toBe(409);
    expect(await slotStatus(slotId)).toBe('held');
  });

  test('TC-BKG-26: after the booking is cancelled the owner can change the slot again', async () => {
    await cancel(p1Token, bookingId);
    const res = await setSlotStatus(ownerToken, slotId, 'closed');
    expect(res.statusCode).toBe(200);
    expect(res.body.slot.status).toBe('closed');
  });

  test('TC-BKG-27: an expired hold does not stop the owner from changing the slot', async () => {
    const newSlot = await freshSlot();
    const created = await book(p2Token, newSlot);
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [
      created.body.booking.id,
    ]);
    const res = await setSlotStatus(ownerToken, newSlot, 'closed');
    expect(res.statusCode).toBe(200);
  });
});