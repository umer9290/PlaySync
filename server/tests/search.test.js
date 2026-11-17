require('dotenv').config();
const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../index');
const pool = require('../db');

const DOMAIN = '@search-test.com';
const PASSWORD = 'Search1234';

let playerToken;
let paddleId;
let footballId;
let pendingId;
let blockedId;

async function makeUser(name, email, role) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const result = await pool.query(
    'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email, hash, role]
  );
  return result.rows[0].id;
}

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return res.body.token;
}

async function makeFacility(ownerId, name, address, price, status, sport) {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, description, address, price_per_slot, approval_status)
     VALUES ($1, $2, 'Test facility', $3, $4, $5) RETURNING id`,
    [ownerId, name, address, price, status]
  );
  const id = result.rows[0].id;
  await pool.query('INSERT INTO facility_sports (facility_id, sport) VALUES ($1, $2)', [id, sport]);
  await pool.query('INSERT INTO facility_photos (facility_id, url) VALUES ($1, $2)', [
    id,
    '/uploads/test.png',
  ]);
  return id;
}

function search(query) {
  return request(app)
    .get('/api/search/facilities' + query)
    .set('Authorization', 'Bearer ' + playerToken);
}

beforeAll(async () => {
  const ownerId = await makeUser('Search Owner', 'owner' + DOMAIN, 'owner');
  await makeUser('Search Player', 'player' + DOMAIN, 'player');
  playerToken = await login('player' + DOMAIN);

  paddleId = await makeFacility(ownerId, 'srchtest Padel Court', 'Clifton srchaddr', 1500, 'approved', 'Padel');
  footballId = await makeFacility(ownerId, 'srchtest Football Arena', 'Gulshan', 3000, 'approved', 'Football');
  pendingId = await makeFacility(ownerId, 'srchtest Pending Ground', 'Saddar', 1000, 'pending', 'Padel');
  blockedId = await makeFacility(ownerId, 'srchtest Blocked Ground', 'Korangi', 1000, 'blocked', 'Padel');
});

afterAll(async () => {
  await pool.query(
    'DELETE FROM facilities WHERE owner_id IN (SELECT id FROM users WHERE email LIKE $1)',
    ['%' + DOMAIN]
  );
  await pool.query('DELETE FROM users WHERE email LIKE $1', ['%' + DOMAIN]);
  await pool.end();
});

describe('Facility search', () => {
  test('TC-SRCH-01: only approved facilities are listed, pending and blocked are hidden', async () => {
    const res = await search('?q=srchtest');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(paddleId);
    expect(ids).toContain(footballId);
    expect(ids).not.toContain(pendingId);
    expect(ids).not.toContain(blockedId);
  });

  test('TC-SRCH-02: keyword also matches the address', async () => {
    const res = await search('?q=srchaddr');
    expect(res.statusCode).toBe(200);
    expect(res.body.facilities.map((f) => f.id)).toEqual([paddleId]);
  });

  test('TC-SRCH-03: sport filter keeps only facilities with that sport', async () => {
    const res = await search('?q=srchtest&sport=Padel');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(paddleId);
    expect(ids).not.toContain(footballId);
  });

  test('TC-SRCH-04: maximum price filter', async () => {
    const res = await search('?q=srchtest&max_price=2000');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(paddleId);
    expect(ids).not.toContain(footballId);
  });

  test('TC-SRCH-05: minimum price filter', async () => {
    const res = await search('?q=srchtest&min_price=2000');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toContain(footballId);
    expect(ids).not.toContain(paddleId);
  });

  test('TC-SRCH-06: minimum price above maximum price is refused', async () => {
    const res = await search('?min_price=2000&max_price=1000');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Minimum price cannot be more than the maximum price');
  });

  test('TC-SRCH-07: negative price is refused', async () => {
    const res = await search('?min_price=-5');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Price must be a number of 0 or more');
  });

  test('TC-SRCH-08: search without logging in is blocked', async () => {
    const res = await request(app).get('/api/search/facilities');
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Please log in first');
  });

  test('TC-SRCH-09: results show sports and photos but no owner details', async () => {
    const res = await search('?q=srchaddr');
    const facility = res.body.facilities[0];
    expect(facility.sports).toEqual(['Padel']);
    expect(facility.photos.length).toBe(1);
    expect(facility.owner).toBeUndefined();
    expect(facility.approval_status).toBeUndefined();
  });

  test('TC-SRCH-10: a search with no match returns an empty list', async () => {
    const res = await search('?q=nothingmatchesthisword');
    expect(res.statusCode).toBe(200);
    expect(res.body.facilities).toEqual([]);
  });
});


describe('Facility search by distance', () => {
  let noLocationId;

  beforeAll(async () => {
    const owner = await pool.query('SELECT id FROM users WHERE email = $1', ['owner' + DOMAIN]);
    const ownerId = owner.rows[0].id;

    // paddle court is in Clifton, football arena is in Gulshan (about 10 km away)
    await pool.query('UPDATE facilities SET latitude = 24.8607, longitude = 67.0011 WHERE id = $1', [paddleId]);
    await pool.query('UPDATE facilities SET latitude = 24.9056, longitude = 67.0822 WHERE id = $1', [footballId]);
    // the pending facility also has a location, it must stay hidden
    await pool.query('UPDATE facilities SET latitude = 24.8607, longitude = 67.0011 WHERE id = $1', [pendingId]);

    noLocationId = await makeFacility(ownerId, 'srchtest No Location Hall', 'Nowhere', 1200, 'approved', 'Padel');
  });

  test('TC-SRCH-11: results are sorted nearest first and show the distance', async () => {
    const res = await search('?q=srchtest&lat=24.86&lng=67.00');
    expect(res.statusCode).toBe(200);
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).toEqual([paddleId, footballId]);
    expect(res.body.facilities[0].distance_km).toBeLessThan(1);
    expect(res.body.facilities[1].distance_km).toBeGreaterThan(5);
  });

  test('TC-SRCH-12: radius keeps only facilities inside it', async () => {
    const res = await search('?q=srchtest&lat=24.86&lng=67.00&radius_km=5');
    expect(res.statusCode).toBe(200);
    expect(res.body.facilities.map((f) => f.id)).toEqual([paddleId]);
  });

  test('TC-SRCH-13: a far away point with a small radius finds nothing', async () => {
    const res = await search('?q=srchtest&lat=31.52&lng=74.35&radius_km=5');
    expect(res.statusCode).toBe(200);
    expect(res.body.facilities).toEqual([]);
  });

  test('TC-SRCH-14: facilities without a location are left out of a distance search', async () => {
    const res = await search('?q=srchtest&lat=24.86&lng=67.00');
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).not.toContain(noLocationId);
  });

  test('TC-SRCH-15: without a location the same facility is listed with no distance', async () => {
    const res = await search('?q=srchtest');
    const found = res.body.facilities.find((f) => f.id === noLocationId);
    expect(found).toBeDefined();
    expect(found.distance_km).toBeNull();
  });

  test('TC-SRCH-16: latitude without longitude is refused', async () => {
    const res = await search('?lat=24.86');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Location must have a valid latitude and longitude');
  });

  test('TC-SRCH-17: radius without a location is refused', async () => {
    const res = await search('?radius_km=5');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Distance search needs your location');
  });

  test('TC-SRCH-18: radius of 0 is refused', async () => {
    const res = await search('?lat=24.86&lng=67.00&radius_km=0');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Distance must be a number above 0');
  });

  test('TC-SRCH-19: a pending facility stays hidden even in a distance search', async () => {
    const res = await search('?q=srchtest&lat=24.86&lng=67.00&radius_km=50');
    const ids = res.body.facilities.map((f) => f.id);
    expect(ids).not.toContain(pendingId);
  });
});


describe('Facility details', () => {
  beforeAll(async () => {
    // slots are inserted out of order on purpose, one is already over
    await pool.query(
      `INSERT INTO slots (facility_id, start_time, end_time, status) VALUES
        ($1, now() + interval '1 day 1 hour', now() + interval '1 day 2 hours', 'closed'),
        ($1, now() + interval '1 day', now() + interval '1 day 1 hour', 'available'),
        ($1, now() + interval '1 day 2 hours', now() + interval '1 day 3 hours', 'booked'),
        ($1, now() - interval '3 hours', now() - interval '2 hours', 'available')`,
      [paddleId]
    );
  });

  afterAll(async () => {
    await pool.query('DELETE FROM slots WHERE facility_id = $1', [paddleId]);
  });

  function details(id) {
    return request(app)
      .get('/api/search/facilities/' + id)
      .set('Authorization', 'Bearer ' + playerToken);
  }

  test('TC-SRCH-20: an approved facility is returned with its sports, photos and slots', async () => {
    const res = await details(paddleId);
    expect(res.statusCode).toBe(200);
    const facility = res.body.facility;
    expect(facility.id).toBe(paddleId);
    expect(facility.name).toBe('srchtest Padel Court');
    expect(facility.sports).toEqual(['Padel']);
    expect(facility.photos.length).toBe(1);
    expect(Array.isArray(facility.slots)).toBe(true);
  });

  test('TC-SRCH-21: slots are upcoming only, in order, with their status', async () => {
    const res = await details(paddleId);
    const slots = res.body.facility.slots;
    expect(slots.length).toBe(3);
    expect(slots.map((s) => s.status)).toEqual(['available', 'closed', 'booked']);
    const starts = slots.map((s) => new Date(s.start_time).getTime());
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts[0]).toBeGreaterThan(Date.now());
  });

  test('TC-SRCH-22: details show no owner and no approval status', async () => {
    const res = await details(paddleId);
    expect(res.body.facility.owner).toBeUndefined();
    expect(res.body.facility.approval_status).toBeUndefined();
  });

  test('TC-SRCH-23: a pending facility gives 404', async () => {
    const res = await details(pendingId);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Facility not found');
  });

  test('TC-SRCH-24: a blocked facility gives 404', async () => {
    const res = await details(blockedId);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Facility not found');
  });

  test('TC-SRCH-25: a facility that does not exist gives 404', async () => {
    const res = await details(999999999);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Facility not found');
  });

  test('TC-SRCH-26: an id that is not a number gives 404', async () => {
    const res = await details('abc');
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Facility not found');
  });

  test('TC-SRCH-27: details without logging in are blocked', async () => {
    const res = await request(app).get('/api/search/facilities/' + paddleId);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Please log in first');
  });
});


describe('Sports list for the filter', () => {
  test('TC-SRCH-28: the filter gets the full sports list', async () => {
    const { SPORTS } = require('../utils/sports');
    const res = await request(app)
      .get('/api/search/sports')
      .set('Authorization', 'Bearer ' + playerToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.sports).toEqual(SPORTS);
    expect(res.body.sports).toContain('Padel');
  });

  test('TC-SRCH-29: the sports list needs a login', async () => {
    const res = await request(app).get('/api/search/sports');
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Please log in first');
  });
});