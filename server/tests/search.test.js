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