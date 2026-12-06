const request = require('supertest');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId;
let p1Token, p1Id, p2Token, p2Id;
let arenaId, listArenaId, emptyArenaId, pendingArenaId;
let counter = 0;
// every slot is counted from this one moment, so slots next to each other never overlap
const baseTime = Date.now();

async function register(label, role) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: label,
      email: label.toLowerCase().replace(/ /g, '_') + '_' + stamp + '@review-test.com',
      password: password,
      role: role,
    });
  return res.body;
}

async function makeFacility(name, approval) {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, address, price_per_slot, approval_status)
     VALUES ($1, $2, 'Block 5, Karachi', 2000, $3) RETURNING id`,
    [ownerId, name, approval]
  );
  return result.rows[0].id;
}

// makes a slot and a booking straight in the database
// finished = true puts the slot in the past, false puts it in the future
async function makeBooking(forFacility, playerId, status, finished) {
  counter++;
  const hours = finished ? -(10 + counter) : 24 + counter;
  const start = new Date(baseTime + hours * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const slot = await pool.query(
    'INSERT INTO slots (facility_id, start_time, end_time) VALUES ($1, $2, $3) RETURNING id',
    [forFacility, start.toISOString(), end.toISOString()]
  );
  const booking = await pool.query(
    `INSERT INTO bookings (slot_id, facility_id, player_id, status, price)
     VALUES ($1, $2, $3, $4, 2000) RETURNING id`,
    [slot.rows[0].id, forFacility, playerId, status]
  );
  return booking.rows[0].id;
}

function withToken(req, token) {
  return token ? req.set('Authorization', 'Bearer ' + token) : req;
}

function review(token, body) {
  return withToken(request(app).post('/api/reviews'), token).send(body);
}
function facilityReviews(token, id) {
  return withToken(request(app).get('/api/reviews/facility/' + id), token);
}
function notes(token) {
  return withToken(request(app).get('/api/notifications'), token);
}
function myBookings(token) {
  return withToken(request(app).get('/api/bookings/mine'), token);
}

async function countReviews(bookingId) {
  const result = await pool.query('SELECT COUNT(*) FROM reviews WHERE booking_id = $1', [bookingId]);
  return Number(result.rows[0].count);
}

beforeAll(async () => {
  const owner = await register('Review Owner', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  const p1 = await register('Review Player One', 'player');
  p1Token = p1.token;
  p1Id = p1.user.id;
  const p2 = await register('Review Player Two', 'player');
  p2Token = p2.token;
  p2Id = p2.user.id;

  arenaId = await makeFacility('Review Test Arena', 'approved');
  listArenaId = await makeFacility('Review List Arena', 'approved');
  emptyArenaId = await makeFacility('Review Empty Arena', 'approved');
  pendingArenaId = await makeFacility('Review Pending Arena', 'pending');
});

afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@review-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@review-test.com'");
  await pool.end();
});

describe('Add a review', () => {
  test('TC-REV-01: a player can review a finished paid booking', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId, rating: 4, comment: 'Great pitch' });
    expect(res.statusCode).toBe(201);
    expect(res.body.review.rating).toBe(4);
    expect(res.body.review.comment).toBe('Great pitch');
    expect(res.body.review.booking_id).toBe(bookingId);
    expect(res.body.review.facility_id).toBe(arenaId);
    expect(res.body.review.player_id).toBe(p1Id);
  });

  test('TC-REV-02: the comment is optional', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(201);
    expect(res.body.review.comment).toBeNull();
  });

  test('TC-REV-03: a comment with only spaces is saved as no comment', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId, rating: 3, comment: '    ' });
    expect(res.statusCode).toBe(201);
    expect(res.body.review.comment).toBeNull();
  });

  test('TC-REV-04: spaces around a comment are removed', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId, rating: 3, comment: '  Nice and clean  ' });
    expect(res.statusCode).toBe(201);
    expect(res.body.review.comment).toBe('Nice and clean');
  });

  test('TC-REV-05: reviewing without a token is refused', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(null, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(401);
  });

  test('TC-REV-06: an owner cannot write a review', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(ownerToken, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(403);
    expect(await countReviews(bookingId)).toBe(0);
  });

  test('TC-REV-07: a player cannot review another player\'s booking', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p2Token, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Booking not found');
    expect(await countReviews(bookingId)).toBe(0);
  });

  test('TC-REV-08: reviewing a booking that does not exist gives 404', async () => {
    const res = await review(p1Token, { bookingId: 999999999, rating: 5 });
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Booking not found');
  });

  test('TC-REV-09: a review without a booking id is refused', async () => {
    const res = await review(p1Token, { rating: 5 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Choose a booking to review');
  });

  test('TC-REV-10: a review without a rating is refused', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Rating must be a whole number from 1 to 5');
  });

  test('TC-REV-11: ratings that are not whole numbers from 1 to 5 are refused', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const badRatings = [0, 6, -1, 3.5, '5', null];
    for (const rating of badRatings) {
      const res = await review(p1Token, { bookingId, rating });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Rating must be a whole number from 1 to 5');
    }
    expect(await countReviews(bookingId)).toBe(0);
  });

  test('TC-REV-12: a comment that is not text is refused', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const res = await review(p1Token, { bookingId, rating: 5, comment: 123 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Comment must be text');
  });

  test('TC-REV-13: a comment can have 500 characters but not 501', async () => {
    const longBooking = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const tooLong = await review(p1Token, {
      bookingId: longBooking,
      rating: 5,
      comment: 'a'.repeat(501),
    });
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.body.message).toBe('Comment can be at most 500 characters');

    const okBooking = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const ok = await review(p1Token, { bookingId: okBooking, rating: 5, comment: 'a'.repeat(500) });
    expect(ok.statusCode).toBe(201);
  });

  test('TC-REV-14: a booking that was not paid cannot be reviewed', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'pending', true);
    const res = await review(p1Token, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Only a paid booking can be reviewed');
  });

  test('TC-REV-15: a cancelled booking cannot be reviewed', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'cancelled', true);
    const res = await review(p1Token, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Only a paid booking can be reviewed');
  });

  test('TC-REV-16: a booking whose slot has not finished cannot be reviewed yet', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', false);
    const res = await review(p1Token, { bookingId, rating: 5 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('You can review a booking after the slot has finished');
  });

  test('TC-REV-17: a booking can only be reviewed once', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    const first = await review(p1Token, { bookingId, rating: 5 });
    expect(first.statusCode).toBe(201);
    const second = await review(p1Token, { bookingId, rating: 1, comment: 'changed my mind' });
    expect(second.statusCode).toBe(409);
    expect(second.body.message).toBe('You have already reviewed this booking');
    expect(await countReviews(bookingId)).toBe(1);
  });

  test('TC-REV-18: the owner is notified about a new review', async () => {
    const bookingId = await makeBooking(arenaId, p1Id, 'confirmed', true);
    await review(p1Token, { bookingId, rating: 4 });
    const res = await notes(ownerToken);
    const note = res.body.notifications.find(
      (n) => n.type === 'new_review' && n.booking_id === bookingId
    );
    expect(note).toBeDefined();
    expect(note.message).toBe('Review Player One gave Review Test Arena 4 out of 5.');
  });
});

describe('Facility reviews', () => {
  test('TC-REV-19: the list has the average, the count and the newest review first', async () => {
    const ratings = [5, 4, 4];
    for (const rating of ratings) {
      const bookingId = await makeBooking(listArenaId, p1Id, 'confirmed', true);
      await review(p1Token, { bookingId, rating, comment: 'rating ' + rating });
    }
    const res = await facilityReviews(p2Token, listArenaId);
    expect(res.statusCode).toBe(200);
    expect(res.body.count).toBe(3);
    // 13 divided by 3 is 4.33, rounded to one decimal
    expect(res.body.average).toBe(4.3);
    expect(res.body.reviews.map((r) => r.rating)).toEqual([4, 4, 5]);
  });

  test('TC-REV-20: reviews show only the first name and no email', async () => {
    const res = await facilityReviews(p2Token, listArenaId);
    const first = res.body.reviews[0];
    expect(first.player_name).toBe('Review');
    expect(first.email).toBeUndefined();
    expect(first.player_id).toBeUndefined();
    expect(first.comment).toBeDefined();
    expect(first.created_at).toBeDefined();
  });

  test('TC-REV-21: a facility with no reviews has no average', async () => {
    const res = await facilityReviews(p1Token, emptyArenaId);
    expect(res.statusCode).toBe(200);
    expect(res.body.average).toBeNull();
    expect(res.body.count).toBe(0);
    expect(res.body.reviews).toEqual([]);
  });

  test('TC-REV-22: a facility that is not approved or does not exist gives 404', async () => {
    expect((await facilityReviews(p1Token, pendingArenaId)).statusCode).toBe(404);
    expect((await facilityReviews(p1Token, 999999999)).statusCode).toBe(404);
    expect((await facilityReviews(p1Token, 'abc')).statusCode).toBe(404);
  });

  test('TC-REV-23: the review list needs a login', async () => {
    const res = await facilityReviews(null, listArenaId);
    expect(res.statusCode).toBe(401);
  });
});

describe('Ratings in other lists', () => {
  test('TC-REV-24: search results show the average rating and review count', async () => {
    const reviewed = await withToken(request(app).get('/api/search/facilities'), p2Token).query({
      q: 'Review List Arena',
    });
    const withReviews = reviewed.body.facilities.find((f) => f.id === listArenaId);
    expect(withReviews.avg_rating).toBe(4.3);
    expect(withReviews.review_count).toBe(3);

    const empty = await withToken(request(app).get('/api/search/facilities'), p2Token).query({
      q: 'Review Empty Arena',
    });
    const without = empty.body.facilities.find((f) => f.id === emptyArenaId);
    expect(without.avg_rating).toBeNull();
    expect(without.review_count).toBe(0);
  });

  test('TC-REV-25: the bookings list shows the rating of reviewed bookings only', async () => {
    const reviewedId = await makeBooking(arenaId, p2Id, 'confirmed', true);
    const notReviewedId = await makeBooking(arenaId, p2Id, 'confirmed', true);
    await review(p2Token, { bookingId: reviewedId, rating: 3 });

    const res = await myBookings(p2Token);
    const reviewed = res.body.bookings.find((b) => b.id === reviewedId);
    const notReviewed = res.body.bookings.find((b) => b.id === notReviewedId);
    expect(reviewed.review_rating).toBe(3);
    expect(notReviewed.review_rating).toBeNull();
  });
});