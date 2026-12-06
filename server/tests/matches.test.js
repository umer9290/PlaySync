const request = require('supertest');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId;
let hostToken, hostId, p2Token, p2Id, p3Token, p3Id, p4Token, p4Id;
let arenaId, pendingArenaId;
let counter = 0;
// every slot is counted from this one moment, so slots next to each other never overlap
const baseTime = Date.now();

const HOST_PHONE = '03001234567';
const P2_PHONE = '03111234567';

async function register(label, role, phone) {
  const body = {
    fullName: label,
    email: label.toLowerCase().replace(/ /g, '_') + '_' + stamp + '@match-test.com',
    password: password,
    role: role,
  };
  if (phone) body.phone = phone;
  const res = await request(app).post('/api/auth/register').send(body);
  return res.body;
}

// the facility sits in Karachi and offers Football only
async function makeFacility(name, approval) {
  const result = await pool.query(
    `INSERT INTO facilities (owner_id, name, address, price_per_slot, approval_status, latitude, longitude)
     VALUES ($1, $2, 'Block 5, Karachi', 2000, $3, 24.86, 67.0) RETURNING id`,
    [ownerId, name, approval]
  );
  await pool.query("INSERT INTO facility_sports (facility_id, sport) VALUES ($1, 'Football')", [
    result.rows[0].id,
  ]);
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

// makes a game straight in the database, the host is the main test host
async function makeGame(options) {
  const opts = options || {};
  const facility = opts.facilityId || arenaId;
  const bookingId = await makeBooking(facility, hostId, 'confirmed', opts.finished === true);
  const result = await pool.query(
    `INSERT INTO match_requests (booking_id, host_id, facility_id, sport, spots_needed, status)
     VALUES ($1, $2, $3, 'Football', $4, $5) RETURNING id`,
    [bookingId, hostId, facility, opts.spots || 2, opts.status || 'open']
  );
  return { bookingId, matchId: result.rows[0].id };
}

function withToken(req, token) {
  return token ? req.set('Authorization', 'Bearer ' + token) : req;
}

function create(token, body) {
  return withToken(request(app).post('/api/matches'), token).send(body);
}
function browse(token, query) {
  return withToken(request(app).get('/api/matches' + (query || '')), token);
}
function mine(token) {
  return withToken(request(app).get('/api/matches/mine'), token);
}
function join(token, id) {
  return withToken(request(app).post('/api/matches/' + id + '/join'), token);
}
function leave(token, id) {
  return withToken(request(app).post('/api/matches/' + id + '/leave'), token);
}
function cancelGame(token, id) {
  return withToken(request(app).patch('/api/matches/' + id + '/cancel'), token);
}
function cancelBooking(token, id) {
  return withToken(request(app).patch('/api/bookings/' + id + '/cancel'), token);
}
function notes(token) {
  return withToken(request(app).get('/api/notifications'), token);
}

// true if the person has a notification of this type
async function hasNote(token, type) {
  const res = await notes(token);
  return res.body.notifications.some((n) => n.type === type);
}

async function gameStatus(matchId) {
  const result = await pool.query('SELECT status FROM match_requests WHERE id = $1', [matchId]);
  return result.rows[0].status;
}

beforeAll(async () => {
  const owner = await register('Match Owner', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  const host = await register('Match Host', 'player', HOST_PHONE);
  hostToken = host.token;
  hostId = host.user.id;
  const p2 = await register('Match Player Two', 'player', P2_PHONE);
  p2Token = p2.token;
  p2Id = p2.user.id;
  const p3 = await register('Match Player Three', 'player');
  p3Token = p3.token;
  p3Id = p3.user.id;
  const p4 = await register('Match Player Four', 'player');
  p4Token = p4.token;
  p4Id = p4.user.id;

  arenaId = await makeFacility('Match Test Arena', 'approved');
  pendingArenaId = await makeFacility('Match Pending Arena', 'pending');
});

afterAll(async () => {
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@match-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@match-test.com'");
  await pool.end();
});

describe('Post a game', () => {
  test('TC-MAT-01: a player can post a game for a paid booking', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, {
      bookingId,
      sport: 'Football',
      spotsNeeded: 3,
      note: 'Friendly game, all levels',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.match.status).toBe('open');
    expect(res.body.match.spots_needed).toBe(3);
    expect(res.body.match.sport).toBe('Football');
    expect(res.body.match.host_id).toBe(hostId);
    expect(res.body.match.booking_id).toBe(bookingId);
  });

  test('TC-MAT-02: posting a game without a token is refused', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(null, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(401);
  });

  test('TC-MAT-03: an owner cannot post a game', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(ownerToken, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(403);
  });

  test('TC-MAT-04: a game needs a booking', async () => {
    const res = await create(hostToken, { sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Choose a booking for the game');
  });

  test('TC-MAT-05: a game needs a sport', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, { bookingId, spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Choose a sport');
  });

  test('TC-MAT-06: players needed must be a whole number from 1 to 20', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const values = [undefined, 0, 21, '2', 1.5];
    for (const spotsNeeded of values) {
      const res = await create(hostToken, { bookingId, sport: 'Football', spotsNeeded });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Players needed must be a whole number from 1 to 20');
    }
  });

  test('TC-MAT-07: a note that is not text is refused', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, { bookingId, sport: 'Football', spotsNeeded: 2, note: 5 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Note must be text');
  });

  test('TC-MAT-08: a note longer than 300 characters is refused', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, {
      bookingId,
      sport: 'Football',
      spotsNeeded: 2,
      note: 'a'.repeat(301),
    });
    expect(res.statusCode).toBe(400);
  });

  test('TC-MAT-09: a note with only spaces is saved as no note', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, {
      bookingId,
      sport: 'Football',
      spotsNeeded: 2,
      note: '     ',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.match.note).toBeNull();
  });

  test('TC-MAT-10: a sport the facility does not offer is refused', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(hostToken, { bookingId, sport: 'Chess', spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This facility does not offer that sport');
  });

  test("TC-MAT-11: a player cannot post a game for someone else's booking", async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const res = await create(p2Token, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Booking not found');
  });

  test('TC-MAT-12: a booking that is not paid cannot have a game', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'pending', false);
    const res = await create(hostToken, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Only a paid booking can have a game');
  });

  test('TC-MAT-13: a cancelled booking cannot have a game', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'cancelled', false);
    const res = await create(hostToken, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Only a paid booking can have a game');
  });

  test('TC-MAT-14: a slot that already started cannot have a game', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', true);
    const res = await create(hostToken, { bookingId, sport: 'Football', spotsNeeded: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This slot has already started');
  });

  test('TC-MAT-15: a booking can only have one game', async () => {
    const bookingId = await makeBooking(arenaId, hostId, 'confirmed', false);
    const body = { bookingId, sport: 'Football', spotsNeeded: 2 };
    const first = await create(hostToken, body);
    expect(first.statusCode).toBe(201);
    const second = await create(hostToken, body);
    expect(second.statusCode).toBe(409);
    expect(second.body.message).toBe('This booking already has a game');
  });
});

describe('Browse games', () => {
  test('TC-MAT-16: a player sees an open game with its details', async () => {
    const game = await makeGame({ spots: 3 });
    const res = await browse(p2Token);
    expect(res.statusCode).toBe(200);
    const found = res.body.matches.find((m) => m.id === game.matchId);
    expect(found).toBeDefined();
    expect(found.host_name).toBe('Match');
    expect(found.spots_left).toBe(3);
    expect(found.joined).toBe(false);
    expect(found.facility_name).toBe('Match Test Arena');
    expect(found.sport).toBe('Football');
  });

  test('TC-MAT-17: a player does not see their own game in the list', async () => {
    const game = await makeGame();
    const res = await browse(hostToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-18: the sport filter keeps only that sport', async () => {
    const game = await makeGame();
    const yes = await browse(p2Token, '?sport=Football');
    expect(yes.body.matches.find((m) => m.id === game.matchId)).toBeDefined();
    const no = await browse(p2Token, '?sport=Chess');
    expect(no.statusCode).toBe(200);
    expect(no.body.matches).toEqual([]);
  });

  test('TC-MAT-19: a distance without a location is refused', async () => {
    const res = await browse(p2Token, '?radius_km=5');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Distance search needs your location');
  });

  test('TC-MAT-20: a wrong location is refused', async () => {
    const res = await browse(p2Token, '?lat=abc&lng=0');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Location must have a valid latitude and longitude');
  });

  test('TC-MAT-21: the distance filter keeps only games that are near', async () => {
    const game = await makeGame();
    const near = await browse(p2Token, '?lat=24.86&lng=67.0&radius_km=5');
    expect(near.statusCode).toBe(200);
    expect(near.body.matches.find((m) => m.id === game.matchId)).toBeDefined();
    const far = await browse(p2Token, '?lat=0&lng=0&radius_km=5');
    expect(far.statusCode).toBe(200);
    expect(far.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-22: the list shows the distance when a location is sent', async () => {
    const game = await makeGame();
    const res = await browse(p2Token, '?lat=24.87&lng=67.0');
    const found = res.body.matches.find((m) => m.id === game.matchId);
    expect(typeof found.distance_km).toBe('number');
    expect(found.distance_km).toBeGreaterThan(0);
    expect(found.distance_km).toBeLessThan(5);
  });

  test('TC-MAT-23: a game that already started is not listed', async () => {
    const game = await makeGame({ finished: true });
    const res = await browse(p2Token);
    expect(res.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-24: a game at a facility that is not approved is not listed', async () => {
    const game = await makeGame({ facilityId: pendingArenaId });
    const res = await browse(p2Token);
    expect(res.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-25: browsing without a token is refused', async () => {
    const res = await browse(null);
    expect(res.statusCode).toBe(401);
  });
});

describe('Join and leave', () => {
  test('TC-MAT-26: a player can join and the host is told', async () => {
    const game = await makeGame({ spots: 3 });
    const res = await join(p2Token, game.matchId);
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe('You joined the game');
    expect(res.body.full).toBe(false);
    expect(await hasNote(hostToken, 'match_joined')).toBe(true);
    const list = await browse(p2Token);
    const found = list.body.matches.find((m) => m.id === game.matchId);
    expect(found.joined).toBe(true);
    expect(found.spots_left).toBe(2);
  });

  test('TC-MAT-27: a wrong game id is refused', async () => {
    const bad = await join(p2Token, 'abc');
    expect(bad.statusCode).toBe(400);
    expect(bad.body.message).toBe('Invalid game id');
    const missing = await join(p2Token, 999999999);
    expect(missing.statusCode).toBe(404);
    expect(missing.body.message).toBe('Game not found');
  });

  test('TC-MAT-28: the host cannot join their own game', async () => {
    const game = await makeGame();
    const res = await join(hostToken, game.matchId);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('You cannot join your own game');
  });

  test('TC-MAT-29: a player cannot join the same game twice', async () => {
    const game = await makeGame({ spots: 3 });
    await join(p2Token, game.matchId);
    const res = await join(p2Token, game.matchId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('You are already in this game');
  });

  test('TC-MAT-30: the last spot closes the game and everyone is told', async () => {
    const game = await makeGame({ spots: 2 });
    const first = await join(p2Token, game.matchId);
    expect(first.body.full).toBe(false);
    const second = await join(p3Token, game.matchId);
    expect(second.statusCode).toBe(200);
    expect(second.body.full).toBe(true);
    expect(await gameStatus(game.matchId)).toBe('full');
    expect(await hasNote(hostToken, 'match_full')).toBe(true);
    expect(await hasNote(p2Token, 'match_full')).toBe(true);
    expect(await hasNote(p3Token, 'match_full')).toBe(true);
  });

  test('TC-MAT-31: a full game cannot be joined and is not listed', async () => {
    const game = await makeGame({ spots: 1 });
    await join(p2Token, game.matchId);
    const res = await join(p3Token, game.matchId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This game is already full');
    const list = await browse(p4Token);
    expect(list.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-32: leaving a full game opens it again and the host is told', async () => {
    const game = await makeGame({ spots: 1 });
    await join(p2Token, game.matchId);
    expect(await gameStatus(game.matchId)).toBe('full');
    const res = await leave(p2Token, game.matchId);
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe('You left the game');
    expect(await gameStatus(game.matchId)).toBe('open');
    expect(await hasNote(hostToken, 'match_left')).toBe(true);
    const list = await browse(p4Token);
    expect(list.body.matches.find((m) => m.id === game.matchId)).toBeDefined();
  });

  test('TC-MAT-33: a player who is not in the game cannot leave it', async () => {
    const game = await makeGame();
    const res = await leave(p4Token, game.matchId);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('You are not in this game');
  });

  test('TC-MAT-34: a cancelled game cannot be joined or left', async () => {
    const game = await makeGame({ status: 'cancelled' });
    const joined = await join(p2Token, game.matchId);
    expect(joined.statusCode).toBe(409);
    expect(joined.body.message).toBe('This game was cancelled');
    const left = await leave(p2Token, game.matchId);
    expect(left.statusCode).toBe(409);
  });

  test('TC-MAT-35: a game that already started cannot be joined', async () => {
    const game = await makeGame({ finished: true });
    const res = await join(p2Token, game.matchId);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This game has already started');
  });

  test('TC-MAT-36: my games show the members and the host with their phones', async () => {
    const game = await makeGame({ spots: 3 });
    await join(p2Token, game.matchId);
    const hostView = await mine(hostToken);
    expect(hostView.statusCode).toBe(200);
    const hosted = hostView.body.hosted.find((m) => m.id === game.matchId);
    expect(hosted).toBeDefined();
    expect(hosted.members.length).toBe(1);
    expect(hosted.members[0].name).toBe('Match Player Two');
    expect(hosted.members[0].phone).toBe(P2_PHONE);
    const playerView = await mine(p2Token);
    const joined = playerView.body.joined.find((m) => m.id === game.matchId);
    expect(joined).toBeDefined();
    expect(joined.host_name).toBe('Match Host');
    expect(joined.host_phone).toBe(HOST_PHONE);
  });
});

describe('Cancel a game', () => {
  test('TC-MAT-37: the host can cancel and the members are told', async () => {
    const game = await makeGame({ spots: 3 });
    await join(p2Token, game.matchId);
    const res = await cancelGame(hostToken, game.matchId);
    expect(res.statusCode).toBe(200);
    expect(res.body.match.status).toBe('cancelled');
    expect(await hasNote(p2Token, 'match_cancelled')).toBe(true);
    const list = await browse(p4Token);
    expect(list.body.matches.find((m) => m.id === game.matchId)).toBeUndefined();
  });

  test('TC-MAT-38: only the host can cancel a game', async () => {
    const game = await makeGame();
    const res = await cancelGame(p2Token, game.matchId);
    expect(res.statusCode).toBe(404);
    expect(res.body.message).toBe('Game not found');
  });

  test('TC-MAT-39: a game cannot be cancelled twice', async () => {
    const game = await makeGame();
    await cancelGame(hostToken, game.matchId);
    const res = await cancelGame(hostToken, game.matchId);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('This game is already cancelled');
  });

  test('TC-MAT-40: a game that already started cannot be cancelled', async () => {
    const game = await makeGame({ finished: true });
    const res = await cancelGame(hostToken, game.matchId);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('This game has already started');
  });

  test('TC-MAT-41: cancelling the booking cancels its game', async () => {
    const game = await makeGame({ spots: 3 });
    await join(p3Token, game.matchId);
    const res = await cancelBooking(hostToken, game.bookingId);
    expect(res.statusCode).toBe(200);
    expect(await gameStatus(game.matchId)).toBe('cancelled');
    expect(await hasNote(p3Token, 'match_cancelled')).toBe(true);
  });
});