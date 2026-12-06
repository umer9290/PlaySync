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
    expect(res.body.message).toBe('Password must be between 8 and 128 characters');
  });

  
  test('TC-AUTH-19a: password with no letter is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'No Letter',
      email: 'noletter_' + stamp + '@playsync-test.com',
      password: '12345678',
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Password must include at least one letter');
  });

  test('TC-AUTH-19b: password with no number is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'No Number',
      email: 'nonumber_' + stamp + '@playsync-test.com',
      password: 'abcdefgh',
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Password must include at least one number');
  });

  test('TC-AUTH-19c: password cannot be the same as the email', async () => {
    const sameEmail = 'same_' + stamp + '@playsync-test.com';
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Same Email',
      email: sameEmail,
      password: sameEmail,
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Password cannot be the same as your email');
  });

  test('TC-AUTH-19d: password longer than 128 characters is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Too Long',
      email: 'toolong_' + stamp + '@playsync-test.com',
      password: 'a1'.repeat(65),
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Password must be between 8 and 128 characters');
  });

  test('TC-AUTH-19e: a common password is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Common Pass',
      email: 'common_' + stamp + '@playsync-test.com',
      password: 'Password1',
      role: 'owner',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('That password is too common, please choose another one');
  });

  test('TC-AUTH-19f: a password of exactly 8 characters is accepted', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Eight Chars',
      email: 'eight_' + stamp + '@playsync-test.com',
      password: 'abcdefg1',
      role: 'owner',
    });
    expect(res.statusCode).toBe(201);
  });

  test('TC-AUTH-19g: a password of exactly 128 characters is accepted', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Long Pass',
      email: 'long_' + stamp + '@playsync-test.com',
      password: 'a1'.repeat(64),
      role: 'owner',
    });
    expect(res.statusCode).toBe(201);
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

describe('Phone number (optional)', () => {
  const phoneEmail = 'phone_' + stamp + '@playsync-test.com';
  const badPhoneEmail = 'badphone_' + stamp + '@playsync-test.com';
  const formatMessage = 'Enter a phone number like 03001234567 or +92 300 1234567';
  let phoneToken;

  test('TC-PHN-01: a local number is saved without spaces and dashes', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Phone User',
      email: phoneEmail,
      password: password,
      role: 'player',
      phone: '0300 123-4567',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.user.phone).toBe('03001234567');
    phoneToken = res.body.token;
  });

  test('TC-PHN-02: registering without a phone works and phone is null', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'No Phone',
      email: 'nophone_' + stamp + '@playsync-test.com',
      password: password,
      role: 'owner',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.user.phone).toBeNull();
  });

  test('TC-PHN-03: an empty phone is saved as null', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Empty Phone',
      email: 'emptyphone_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.user.phone).toBeNull();
  });

  test('TC-PHN-04: a +92 number is accepted and saved without spaces', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Plus Phone',
      email: 'plusphone_' + stamp + '@playsync-test.com',
      password: password,
      role: 'owner',
      phone: '+92 300 1234567',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.user.phone).toBe('+923001234567');
  });

  test('TC-PHN-05: letters in the phone are rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Bad Phone',
      email: badPhoneEmail,
      password: password,
      role: 'player',
      phone: 'abc',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(
      'Phone number can only have digits, spaces, dashes and a leading +'
    );
  });

  test('TC-PHN-06: a phone that is too short is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Short Phone',
      email: 'shortphone_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '123',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(formatMessage);
  });

  test('TC-PHN-07: a phone that is too long is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Long Phone',
      email: 'longphone_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '1'.repeat(16),
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(formatMessage);
  });

  test('TC-PHN-08: a rejected phone does not create an account', async () => {
    const result = await pool.query('SELECT id FROM users WHERE email = $1', [badPhoneEmail]);
    expect(result.rows.length).toBe(0);
  });

  test('TC-PHN-09: the phone is returned when the user logs in', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: phoneEmail,
      password: password,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.user.phone).toBe('03001234567');
  });

  test('TC-PHN-10: the phone is returned by /api/auth/me', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + phoneToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.user.phone).toBe('03001234567');
  });

  test('TC-PHN-11: a local number with 10 digits is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Ten Digits',
      email: 'tendigits_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '0300123456',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(formatMessage);
  });

  test('TC-PHN-12: a local number with 12 digits is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Twelve Digits',
      email: 'twelvedigits_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '030012345678',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(formatMessage);
  });

  test('TC-PHN-13: a +92 number with an extra 0 is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Extra Zero',
      email: 'extrazero_' + stamp + '@playsync-test.com',
      password: password,
      role: 'player',
      phone: '+92 0300 1234567',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(formatMessage);
  });
});