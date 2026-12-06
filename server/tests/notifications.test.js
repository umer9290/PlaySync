// Stripe and the mailer are replaced with fakes so no test charges money or sends email
jest.mock('../utils/stripe', () => ({
  checkout: {
    sessions: {
      create: jest.fn(),
      retrieve: jest.fn(),
      expire: jest.fn(),
    },
  },
  refunds: { create: jest.fn() },
}));
jest.mock('../utils/mailer', () => ({ sendEmail: jest.fn() }));

const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const stripe = require('../utils/stripe');
const mailer = require('../utils/mailer');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId, ownerEmail;
let p1Token, p1Email, p2Token, p3Id;
let facilityId;
let counter = 0;
let sessionCount = 0;

async function register(label, role) {
  const email = label.toLowerCase().replace(/ /g, '_') + '_' + stamp + '@note-test.com';
  const res = await request(app)
    .post('/api/auth/register')
    .send({ fullName: label, email: email, password: password, role: role });
  return { ...res.body, email: email };
}

async function makeFacility() {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, address, price_per_slot, approval_status)
     VALUES ($1, 'Notification Test Arena', 'Block 4, Karachi', 2000, 'approved') RETURNING id`,
    [ownerId]
  );
  return result.rows[0].id;
}

// a new one hour slot, every call uses a different hour so slots never overlap
async function freshSlot() {
  counter++;
  const start = new Date(Date.now() + (24 + counter) * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const result = await pool.query(
    'INSERT INTO slots (facility_id, start_time, end_time) VALUES ($1, $2, $3) RETURNING id',
    [facilityId, start.toISOString(), end.toISOString()]
  );
  return result.rows[0].id;
}

function withToken(req, token) {
  return token ? req.set('Authorization', 'Bearer ' + token) : req;
}

function book(token, slotId) {
  return withToken(request(app).post('/api/bookings'), token).send({ slotId: slotId });
}
function pay(token, bookingId) {
  return withToken(request(app).post('/api/bookings/' + bookingId + '/pay'), token);
}
function confirm(token, bookingId) {
  return withToken(request(app).post('/api/bookings/' + bookingId + '/confirm-payment'), token);
}
function cancel(token, bookingId) {
  return withToken(request(app).patch('/api/bookings/' + bookingId + '/cancel'), token);
}
function myBookings(token) {
  return withToken(request(app).get('/api/bookings/mine'), token);
}
function notes(token) {
  return withToken(request(app).get('/api/notifications'), token);
}
function markRead(token, id) {
  return withToken(request(app).patch('/api/notifications/' + id + '/read'), token);
}
function readAll(token) {
  return withToken(request(app).patch('/api/notifications/read-all'), token);
}

// player one books a new slot, returns the ids
async function newBooking() {
  const slotId = await freshSlot();
  const res = await book(p1Token, slotId);
  return { slotId: slotId, bookingId: res.body.booking.id };
}

const paidSession = { status: 'complete', payment_status: 'paid', payment_intent: 'pi_note_paid' };

// player one books, pays (fake Stripe says paid) and the booking is confirmed
async function paidBooking() {
  const made = await newBooking();
  await pay(p1Token, made.bookingId);
  stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession);
  await confirm(p1Token, made.bookingId);
  return made;
}

// finds one notification of a type for a booking in a notifications response
function find(res, type, bookingId) {
  return res.body.notifications.find((n) => n.type === type && n.booking_id === bookingId);
}

beforeAll(async () => {
  const owner = await register('Note Owner', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  ownerEmail = owner.email;
  const p1 = await register('Note Player One', 'player');
  p1Token = p1.token;
  p1Email = p1.email;
  p2Token = (await register('Note Player Two', 'player')).token;
  p3Id = (await register('Note Player Three', 'player')).user.id;
  facilityId = await makeFacility();
});

afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@note-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@note-test.com'");
  await pool.end();
});

// the fakes start every test in the same state
beforeEach(() => {
  jest.resetAllMocks();
  stripe.checkout.sessions.create.mockImplementation(async () => {
    sessionCount++;
    return {
      id: 'cs_note_' + sessionCount,
      url: 'https://checkout.stripe.com/c/pay/cs_note_' + sessionCount,
    };
  });
  stripe.checkout.sessions.retrieve.mockResolvedValue({
    status: 'open',
    payment_status: 'unpaid',
    url: 'https://checkout.stripe.com/c/pay/old',
  });
  stripe.checkout.sessions.expire.mockResolvedValue({});
  stripe.refunds.create.mockResolvedValue({});
  mailer.sendEmail.mockResolvedValue(true);
});

describe('In-app notifications', () => {
  test('TC-NTF-01: a player with no activity has no notifications', async () => {
    const res = await notes(p2Token);
    expect(res.statusCode).toBe(200);
    expect(res.body.notifications).toEqual([]);
    expect(res.body.unread).toBe(0);
  });

  test('TC-NTF-02: the notification list needs a login', async () => {
    const res = await notes(null);
    expect(res.statusCode).toBe(401);
  });

  test('TC-NTF-03: a paid booking notifies the player and the owner', async () => {
    const { bookingId } = await paidBooking();
    const player = find(await notes(p1Token), 'booking_confirmed', bookingId);
    const owner = find(await notes(ownerToken), 'new_booking', bookingId);
    expect(player).toBeDefined();
    expect(player.is_read).toBe(false);
    expect(owner).toBeDefined();
    expect(owner.is_read).toBe(false);
  });

  test('TC-NTF-04: the messages name the facility and the player', async () => {
    const { bookingId } = await paidBooking();
    const player = find(await notes(p1Token), 'booking_confirmed', bookingId);
    const owner = find(await notes(ownerToken), 'new_booking', bookingId);
    expect(player.message).toContain('Notification Test Arena');
    expect(player.message).toContain('is confirmed');
    expect(owner.message).toContain('Note Player One booked Notification Test Arena');
  });

  test('TC-NTF-05: a player does not see another player\'s notifications', async () => {
    const { bookingId } = await paidBooking();
    const res = await notes(p2Token);
    expect(res.body.notifications.find((n) => n.booking_id === bookingId)).toBeUndefined();
  });

  test('TC-NTF-06: a notification can be marked as read', async () => {
    const { bookingId } = await paidBooking();
    const before = await notes(ownerToken);
    const target = find(before, 'new_booking', bookingId);

    const res = await markRead(ownerToken, target.id);
    expect(res.statusCode).toBe(200);
    expect(res.body.notification.is_read).toBe(true);

    const after = await notes(ownerToken);
    expect(after.body.unread).toBe(before.body.unread - 1);
  });

  test('TC-NTF-07: a player cannot mark another user\'s notification as read', async () => {
    const { bookingId } = await paidBooking();
    const target = find(await notes(p1Token), 'booking_confirmed', bookingId);

    const res = await markRead(p2Token, target.id);
    expect(res.statusCode).toBe(404);
    const result = await pool.query('SELECT is_read FROM notifications WHERE id = $1', [target.id]);
    expect(result.rows[0].is_read).toBe(false);
  });

  test('TC-NTF-08: a notification id that is not a number gives 400', async () => {
    const res = await markRead(p1Token, 'abc');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Invalid notification id');
  });

  test('TC-NTF-09: mark all as read clears the unread count', async () => {
    await paidBooking();
    const res = await readAll(p1Token);
    expect(res.statusCode).toBe(200);
    const after = await notes(p1Token);
    expect(after.body.unread).toBe(0);
    expect(after.body.notifications.every((n) => n.is_read)).toBe(true);
  });

  test('TC-NTF-10: mark all as read does not touch another user', async () => {
    await paidBooking();
    const ownerBefore = (await notes(ownerToken)).body.unread;
    await readAll(p1Token);
    const ownerAfter = (await notes(ownerToken)).body.unread;
    expect(ownerAfter).toBe(ownerBefore);
    expect(ownerAfter).toBeGreaterThan(0);
  });

  test('TC-NTF-11: cancelling a paid booking notifies the owner and refunds the player', async () => {
    const { bookingId } = await paidBooking();
    await cancel(p1Token, bookingId);
    const owner = find(await notes(ownerToken), 'booking_cancelled', bookingId);
    const player = find(await notes(p1Token), 'payment_refunded', bookingId);
    expect(owner).toBeDefined();
    expect(owner.message).toContain('cancelled their booking');
    expect(player).toBeDefined();
    expect(player.message).toContain('was refunded');
  });

  test('TC-NTF-12: cancelling a booking that was never paid notifies nobody', async () => {
    const before = (await notes(ownerToken)).body.notifications.length;
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    await cancel(p1Token, bookingId);
    const after = await notes(ownerToken);
    expect(after.body.notifications.length).toBe(before);
    expect(find(await notes(p1Token), 'payment_refunded', bookingId)).toBeUndefined();
  });

  test('TC-NTF-13: a hold that runs out notifies the player', async () => {
    const { bookingId } = await newBooking();
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [
      bookingId,
    ]);
    // looking at the bookings frees the expired holds
    await myBookings(p1Token);
    const note = find(await notes(p1Token), 'booking_expired', bookingId);
    expect(note).toBeDefined();
    expect(note.message).toContain('Notification Test Arena');
  });

  test('TC-NTF-14: money that arrives after the booking ended is refunded and the player is told', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    await cancel(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession);

    const res = await confirm(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('refunded');
    const note = find(await notes(p1Token), 'payment_refunded', bookingId);
    expect(note).toBeDefined();
    expect(note.message).toContain('arrived after the booking ended');
  });

  test('TC-NTF-15: the list shows the latest 50 but the unread count is the full number', async () => {
    await pool.query(
      `INSERT INTO notifications (user_id, type, message)
       SELECT $1, 'test', 'message ' || g FROM generate_series(1, 55) AS g`,
      [p3Id]
    );
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'note_player_three_' + stamp + '@note-test.com', password: password });
    const res = await notes(login.body.token);
    expect(res.body.notifications.length).toBe(50);
    expect(res.body.unread).toBe(55);
    // newest first
    expect(res.body.notifications[0].id).toBeGreaterThan(res.body.notifications[49].id);
  });
});

describe('Emails', () => {
  test('TC-NTF-16: a paid booking sends an email to the player and to the owner', async () => {
    await paidBooking();
    expect(mailer.sendEmail).toHaveBeenCalledWith(
      p1Email,
      expect.stringContaining('confirmed'),
      expect.stringContaining('Notification Test Arena')
    );
    expect(mailer.sendEmail).toHaveBeenCalledWith(
      ownerEmail,
      expect.stringContaining('New booking'),
      expect.stringContaining('Note Player One booked')
    );
  });

  test('TC-NTF-17: cancelling a paid booking emails the owner and the player', async () => {
    const { bookingId } = await paidBooking();
    mailer.sendEmail.mockClear();
    await cancel(p1Token, bookingId);
    expect(mailer.sendEmail).toHaveBeenCalledWith(
      ownerEmail,
      expect.stringContaining('cancelled'),
      expect.any(String)
    );
    expect(mailer.sendEmail).toHaveBeenCalledWith(
      p1Email,
      expect.stringContaining('refunded'),
      expect.any(String)
    );
  });

  test('TC-NTF-18: an expired hold sends no email', async () => {
    const { bookingId } = await newBooking();
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [
      bookingId,
    ]);
    await myBookings(p1Token);
    expect(mailer.sendEmail).not.toHaveBeenCalled();
  });

  test('TC-NTF-19: cancelling an unpaid booking sends no email', async () => {
    const { bookingId } = await newBooking();
    await cancel(p1Token, bookingId);
    expect(mailer.sendEmail).not.toHaveBeenCalled();
  });
});