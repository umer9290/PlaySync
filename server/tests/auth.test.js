const request = require('supertest');
const app = require('../index');
const pool = require('../db');

// unique email each run so old test data never clashes
const stamp = Date.now();
const ownerEmail = 'owner_' + stamp + '@playsync-test.com';
const password = 'testpass123';
let token;

// remove the test users we created and close the db connection
afterAll(async () => {
  await pool.query("DELETE FROM users WHERE email LIKE '%@playsync-test.com'");
  await pool.end();
});

describe('Registration', () => {
  test('TC-AUTH-01: owner can register with valid details', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Test Owner',
      email: ownerEmail,
      password: password,
      role: 'owner',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('owner');
    expect(res.body.user.email).toBe(ownerEmail);
    token = res.body.token;
  });

  test('TC-AUTH-02: duplicate email is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Another Owner',
      email: ownerEmail,
      password: password,
      role: 'owner',
    });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('Email already registered');
  });

  test('TC-AUTH-03: duplicate email is rejected even in capital letters', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Another Owner',
      email: ownerEmail.toUpperCase(),
      password: password,
      role: 'owner',
    });
    expect(res.statusCode).toBe(409);
  });

  test('TC-AUTH-04: weak password is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Weak Pass',
      email: 'weak_' + stamp + '@playsync-test.com',
      password: 'abc',
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Password must be at least 8 characters and include a number');
  });

  test('TC-AUTH-05: invalid email format is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Bad Email',
      email: 'notanemail',
      password: password,
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Enter a valid email address');
  });

  test('TC-AUTH-06: cannot register as admin', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Sneaky Admin',
      email: 'admin_' + stamp + '@playsync-test.com',
      password: password,
      role: 'admin',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Role must be player or owner');
  });

  test('TC-AUTH-07: missing fields are rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'missing_' + stamp + '@playsync-test.com',
    });
    expect(res.statusCode).toBe(400);
  });

  test('TC-AUTH-08: password is stored hashed, not as plain text', async () => {
    const result = await pool.query(
      'SELECT password_hash FROM users WHERE email = $1',
      [ownerEmail]
    );
    expect(result.rows[0].password_hash).not.toBe(password);
    expect(result.rows[0].password_hash.startsWith('$2')).toBe(true);
  });
});

describe('Login', () => {
  test('TC-AUTH-09: login works with correct details', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: password,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('owner');
  });

  test('TC-AUTH-10: wrong password is rejected', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: 'wrongpass1',
    });
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Incorrect email or password');
  });

  test('TC-AUTH-11: unknown email gets the same error as a wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'nobody_' + stamp + '@playsync-test.com',
      password: password,
    });
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Incorrect email or password');
  });

  test('TC-AUTH-12: suspended account cannot log in', async () => {
    await pool.query('UPDATE users SET status = $1 WHERE email = $2', ['suspended', ownerEmail]);
    const res = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: password,
    });
    expect(res.statusCode).toBe(403);
    await pool.query('UPDATE users SET status = $1 WHERE email = $2', ['active', ownerEmail]);
  });
});

describe('Token check (protected route)', () => {
  test('TC-AUTH-13: request without a token is blocked', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Please log in first');
  });

  test('TC-AUTH-14: request with a fake token is blocked', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer thisisnotarealtoken');
    expect(res.statusCode).toBe(401);
  });

  test('TC-AUTH-15: request with a valid token returns the user', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + token);
    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe(ownerEmail);
    expect(res.body.user.role).toBe('owner');
  });
});