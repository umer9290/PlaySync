// Stripe is replaced with a fake so no test calls the real Stripe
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

const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const stripe = require('../utils/stripe');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId, p1Token, p2Token, facilityId;
let counter = 0;
let sessionCount = 0;

async function register(label, role) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: label,
      email: label.toLowerCase().replace(/ /g, '_') + '_' + stamp + '@pay-test.com',
      password: password,
      role: role,
    });
  return res.body;
}

async function makeFacility() {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, address, price_per_slot, approval_status)
     VALUES ($1, 'Payment Test Arena', 'Block 3, Karachi', 2000, 'approved') RETURNING id`,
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

// player one books a new slot, returns the ids
async function newBooking() {
  const slotId = await freshSlot();
  const res = await book(p1Token, slotId);
  return { slotId: slotId, bookingId: res.body.booking.id };
}

async function getBooking(bookingId) {
  const result = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
  return result.rows[0];
}

async function slotStatus(slotId) {
  const result = await pool.query('SELECT status FROM slots WHERE id = $1', [slotId]);
  return result.rows[0].status;
}

const paidSession = { status: 'complete', payment_status: 'paid', payment_intent: 'pi_test_paid' };

beforeAll(async () => {
  const owner = await register('Pay Owner', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  p1Token = (await register('Pay One', 'player')).token;
  p2Token = (await register('Pay Two', 'player')).token;
  facilityId = await makeFacility();
});

afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@pay-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@pay-test.com'");
  await pool.end();
});

// the fake Stripe starts every test in the same state
beforeEach(() => {
  jest.resetAllMocks();
  stripe.checkout.sessions.create.mockImplementation(async () => {
    sessionCount++;
    return {
      id: 'cs_test_' + sessionCount,
      url: 'https://checkout.stripe.com/c/pay/cs_test_' + sessionCount,
    };
  });
  stripe.checkout.sessions.retrieve.mockResolvedValue({
    status: 'open',
    payment_status: 'unpaid',
    url: 'https://checkout.stripe.com/c/pay/old',
  });
  stripe.checkout.sessions.expire.mockResolvedValue({});
  stripe.refunds.create.mockResolvedValue({});
});

describe('Start a payment', () => {
  test('TC-PAY-01: paying a pending booking returns the Stripe page and saves the session', async () => {
    const { bookingId } = await newBooking();
    const res = await pay(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.url).toContain('https://checkout.stripe.com/');

    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
    const args = stripe.checkout.sessions.create.mock.calls[0][0];
    expect(args.mode).toBe('payment');
    expect(args.line_items[0].price_data.currency).toBe('pkr');
    expect(args.line_items[0].price_data.unit_amount).toBe(200000);
    expect(args.metadata.bookingId).toBe(String(bookingId));

    const booking = await getBooking(bookingId);
    expect(booking.stripe_session_id).toMatch(/^cs_test_/);
    expect(booking.status).toBe('pending');
  });

  test('TC-PAY-02: starting a payment holds the slot for about 30 minutes', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    const result = await pool.query(
      "SELECT expires_at > now() + interval '25 minutes' AS longer FROM bookings WHERE id = $1",
      [bookingId]
    );
    expect(result.rows[0].longer).toBe(true);
  });

  test('TC-PAY-03: paying again while the Stripe page is still open reuses it', async () => {
    const { bookingId } = await newBooking();
    const first = await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue({ status: 'open', url: first.body.url });
    const second = await pay(p1Token, bookingId);
    expect(second.statusCode).toBe(200);
    expect(second.body.url).toBe(first.body.url);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
  });

  test('TC-PAY-04: a new Stripe page is made when the old one has expired', async () => {
    const { bookingId } = await newBooking();
    const first = await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue({ status: 'expired' });
    const second = await pay(p1Token, bookingId);
    expect(second.statusCode).toBe(200);
    expect(second.body.url).not.toBe(first.body.url);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(2);
  });

  test('TC-PAY-05: a player cannot pay for another player\'s booking', async () => {
    const { bookingId } = await newBooking();
    const res = await pay(p2Token, bookingId);
    expect(res.statusCode).toBe(404);
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  test('TC-PAY-06: paying is refused without a token and for owners', async () => {
    const { bookingId } = await newBooking();
    expect((await pay(null, bookingId)).statusCode).toBe(401);
    expect((await pay(ownerToken, bookingId)).statusCode).toBe(403);
  });

  test('TC-PAY-07: a booking id that is not a number gives 400', async () => {
    const res = await pay(p1Token, 'abc');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Invalid booking id');
  });

  test('TC-PAY-08: a booking that is already paid cannot be paid again', async () => {
    const { bookingId } = await newBooking();
    await pool.query("UPDATE bookings SET status = 'confirmed' WHERE id = $1", [bookingId]);
    const res = await pay(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This booking is already paid');
  });

  test('TC-PAY-09: a cancelled booking cannot be paid', async () => {
    const { bookingId } = await newBooking();
    await cancel(p1Token, bookingId);
    const res = await pay(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This booking is cancelled');
  });

  test('TC-PAY-10: a booking whose hold has run out cannot be paid', async () => {
    const { bookingId } = await newBooking();
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [
      bookingId,
    ]);
    const res = await pay(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This booking is expired');
  });

  test('TC-PAY-11: if Stripe fails the player gets 502 and the booking is unchanged', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { bookingId } = await newBooking();
    const stripeError = new Error('Stripe is down');
    stripeError.type = 'StripeAPIError';
    stripe.checkout.sessions.create.mockRejectedValue(stripeError);

    const res = await pay(p1Token, bookingId);
    expect(res.statusCode).toBe(502);
    const booking = await getBooking(bookingId);
    expect(booking.status).toBe('pending');
    expect(booking.stripe_session_id).toBeNull();
    spy.mockRestore();
  });
});

describe('Confirm a payment', () => {
  test('TC-PAY-12: a paid session confirms the booking and books the slot', async () => {
    const { bookingId, slotId } = await newBooking();
    await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession);

    const res = await confirm(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.booking.status).toBe('confirmed');
    expect(res.body.booking.paid_at).not.toBeNull();
    expect(await slotStatus(slotId)).toBe('booked');
  });

  test('TC-PAY-13: confirming twice is fine and does not ask Stripe again', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession);
    await confirm(p1Token, bookingId);
    const second = await confirm(p1Token, bookingId);
    expect(second.statusCode).toBe(200);
    expect(second.body.booking.status).toBe('confirmed');
    expect(stripe.checkout.sessions.retrieve).toHaveBeenCalledTimes(1);
  });

  test('TC-PAY-14: an unpaid session does not confirm the booking', async () => {
    const { bookingId, slotId } = await newBooking();
    await pay(p1Token, bookingId);
    // the fake Stripe still says the page is open and unpaid
    const res = await confirm(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('The payment was not completed');
    expect((await getBooking(bookingId)).status).toBe('pending');
    expect(await slotStatus(slotId)).toBe('held');
  });

  test('TC-PAY-15: confirming a booking with no payment started gives 400', async () => {
    const { bookingId } = await newBooking();
    const res = await confirm(p1Token, bookingId);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('No payment was started for this booking');
    expect(stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
  });

  test('TC-PAY-16: confirming is refused for other players, without a token and for owners', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    expect((await confirm(p2Token, bookingId)).statusCode).toBe(404);
    expect((await confirm(null, bookingId)).statusCode).toBe(401);
    expect((await confirm(ownerToken, bookingId)).statusCode).toBe(403);
  });

  test('TC-PAY-17: a booking id that is not a number gives 400 when confirming', async () => {
    const res = await confirm(p1Token, 'abc');
    expect(res.statusCode).toBe(400);
  });

  test('TC-PAY-18: money that arrives after the booking was cancelled is refunded', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    await cancel(p1Token, bookingId);

    stripe.checkout.sessions.retrieve.mockResolvedValue({
      status: 'complete',
      payment_status: 'paid',
      payment_intent: 'pi_late',
    });
    const res = await confirm(p1Token, bookingId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('refunded');
    expect(stripe.refunds.create).toHaveBeenCalledWith({ payment_intent: 'pi_late' });
    expect((await getBooking(bookingId)).status).toBe('cancelled');
  });
});

describe('Cancel and Stripe', () => {
  test('TC-PAY-19: cancelling a booking closes its open Stripe page', async () => {
    const { bookingId } = await newBooking();
    await pay(p1Token, bookingId);
    const sessionId = (await getBooking(bookingId)).stripe_session_id;

    const res = await cancel(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.payment).toBe('closed');
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith(sessionId);
    expect(stripe.refunds.create).not.toHaveBeenCalled();
  });

  test('TC-PAY-20: cancelling a paid booking refunds the payment and frees the slot', async () => {
    const { bookingId, slotId } = await newBooking();
    await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession);
    await confirm(p1Token, bookingId);

    const res = await cancel(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.booking.status).toBe('cancelled');
    expect(res.body.payment).toBe('refunded');
    expect(stripe.refunds.create).toHaveBeenCalledWith({ payment_intent: 'pi_test_paid' });
    expect(await slotStatus(slotId)).toBe('available');
  });

  test('TC-PAY-21: cancelling a booking that never started paying does not call Stripe', async () => {
    const { bookingId } = await newBooking();
    const res = await cancel(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.payment).toBeNull();
    expect(stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
    expect(stripe.checkout.sessions.expire).not.toHaveBeenCalled();
  });

  test('TC-PAY-22: the booking is still cancelled if Stripe cannot be reached', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { bookingId, slotId } = await newBooking();
    await pay(p1Token, bookingId);
    stripe.checkout.sessions.retrieve.mockRejectedValue(new Error('network problem'));

    const res = await cancel(p1Token, bookingId);
    expect(res.statusCode).toBe(200);
    expect(res.body.booking.status).toBe('cancelled');
    expect(res.body.payment).toBeNull();
    expect(await slotStatus(slotId)).toBe('available');
    spy.mockRestore();
  });
});