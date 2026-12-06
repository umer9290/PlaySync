// adds 30 demo players with reviews, ratings, bookings and a few open games
// run seedFacilities.js FIRST, then from the server folder:
//   node scripts/seedPlayers.js           -> (re)creates the demo players and their data
//   node scripts/seedPlayers.js --remove  -> removes the demo players and everything they booked
// demo players: player1@test.com ... player30@test.com, password player1234
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../db');

const PASSWORD = 'player1234';
const PLAYER_COUNT = 30;
const BOOK_FROM = '2026-12-10'; // future bookings start from this date (Karachi time)
const FUTURE_DAYS = 10;         // how many days after BOOK_FROM get slots / bookings
const PAST_DAYS = 20;           // reviews come from bookings in the last 20 days
const FIRST_HOUR = 16;
const LAST_HOUR = 23;

const firstNames = [
  'Ahmed', 'Ali', 'Hamza', 'Usman', 'Bilal', 'Hassan', 'Zain', 'Saad', 'Fahad', 'Danish',
  'Ayesha', 'Fatima', 'Sara', 'Zainab', 'Maryam', 'Hira', 'Noor', 'Iqra', 'Mahnoor', 'Areeba',
  'Omar', 'Taha', 'Rayyan', 'Shayan', 'Faizan', 'Anum', 'Sana', 'Laiba', 'Haider', 'Talha',
];
const lastNames = [
  'Khan', 'Sheikh', 'Malik', 'Raza', 'Ansari', 'Qureshi', 'Siddiqui', 'Memon', 'Baig', 'Hussain',
  'Farooqui', 'Butt', 'Mirza', 'Chaudhry', 'Javed',
];
const phonePrefixes = ['0300', '0301', '0311', '0321', '0333', '0345', '0312'];

const comments = {
  5: [
    'Excellent facility, the court was spotless and the lights were great.',
    'Best place to play in Karachi. Staff were very helpful.',
    'Loved it! Booking was easy and the slot started right on time.',
    'Great surface and good atmosphere. Will definitely come back.',
    'Perfect for our weekly game with friends. Highly recommended.',
    'Very well maintained and easy to reach. Worth every rupee.',
  ],
  4: [
    'Really good place, only parking was a bit tight.',
    'Nice court and friendly staff. Washrooms could be cleaner.',
    'Good value for the price. We enjoyed our game.',
    'Solid facility. Would be perfect with a few more fans inside.',
    'Enjoyed it, the booking process was smooth.',
  ],
  3: [
    'Decent place but it was a bit crowded when we arrived.',
    'Okay overall. The floor could use some maintenance.',
    'Average experience, nothing special but fine for a casual game.',
    'Good location, but the lighting was a little dim in one corner.',
  ],
  2: [
    'Court was not as clean as expected for the price.',
    'We had to wait ten minutes before our slot started.',
  ],
};

// small fixed-seed random generator so every run gives the same data
let seedState = 20261206;
function rand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick(list) {
  return list[Math.floor(rand() * list.length)];
}
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pad(n) {
  return String(n).padStart(2, '0');
}

// rating mostly 4 and 5, some 3, a few 2
function randomRating() {
  const r = rand();
  if (r < 0.45) return 5;
  if (r < 0.78) return 4;
  if (r < 0.94) return 3;
  return 2;
}

function karachiDay(offsetDays) {
  const d = new Date(Date.now() + 5 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
function addDays(dateString, days) {
  const d = new Date(dateString + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
function slotStart(day, hour) {
  return new Date(day + 'T' + pad(hour) + ':00:00+05:00');
}

async function removePlayers(client) {
  const emails = [];
  for (let i = 1; i <= PLAYER_COUNT; i++) emails.push('player' + i + '@test.com');
  const users = await client.query('SELECT id FROM users WHERE LOWER(email) = ANY($1)', [emails]);
  const ids = users.rows.map((u) => u.id);
  if (ids.length === 0) return 0;

  const slots = await client.query('SELECT DISTINCT slot_id FROM bookings WHERE player_id = ANY($1)', [ids]);
  const slotIds = slots.rows.map((s) => s.slot_id);

  // bookings, reviews and games go away with the players (ON DELETE CASCADE)
  await client.query('DELETE FROM users WHERE id = ANY($1)', [ids]);
  // slots that were only made for old reviews are deleted, future slots become free again
  await client.query('DELETE FROM slots WHERE id = ANY($1) AND start_time < NOW()', [slotIds]);
  await client.query("UPDATE slots SET status = 'available' WHERE id = ANY($1) AND status = 'booked'", [slotIds]);
  return ids.length;
}

async function createBooking(client, slotId, facility, playerId) {
  const res = await client.query(
    `INSERT INTO bookings (slot_id, facility_id, player_id, status, price, created_at, paid_at, stripe_session_id)
     VALUES ($1, $2, $3, 'confirmed', $4, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day', $5) RETURNING id`,
    [slotId, facility.id, playerId, facility.price, 'seed_' + slotId]
  );
  await client.query("UPDATE slots SET status = 'booked' WHERE id = $1", [slotId]);
  return res.rows[0].id;
}

async function seed(client) {
  const facRes = await client.query(
    `SELECT f.id, f.name, f.price_per_slot AS price,
            COALESCE((SELECT array_agg(s.sport) FROM facility_sports s WHERE s.facility_id = f.id), '{}') AS sports
     FROM facilities f WHERE f.approval_status = 'approved' ORDER BY f.id`
  );
  const facilities = facRes.rows;
  if (facilities.length === 0) {
    throw new Error('No approved facilities found. Run node scripts/seedFacilities.js first.');
  }

  const removed = await removePlayers(client);
  if (removed > 0) console.log('Removed ' + removed + ' old demo players first.');

  // 1. players (some have a phone number, some do not)
  const hash = await bcrypt.hash(PASSWORD, 10);
  const players = [];
  for (let i = 1; i <= PLAYER_COUNT; i++) {
    const name = firstNames[i - 1] + ' ' + lastNames[(i * 7) % lastNames.length];
    const phone = i % 3 === 0 ? null : pick(phonePrefixes) + String(1000000 + Math.floor(rand() * 8999999));
    const res = await client.query(
      "INSERT INTO users (full_name, email, password_hash, role, phone) VALUES ($1, $2, $3, 'player', $4) RETURNING id",
      [name, 'player' + i + '@test.com', hash, phone]
    );
    players.push({ id: res.rows[0].id, name, phone });
  }
  console.log('Created ' + players.length + ' players (' + players.filter((p) => p.phone).length + ' with phone numbers).');

  // 2. past bookings + reviews
  let reviewCount = 0;
  const reviewsPerFacility = {};
  for (const fac of facilities) {
    const reviewers = shuffle(players).slice(0, 8 + Math.floor(rand() * 5)); // 8 to 12 reviews
    const used = new Set();
    for (const player of reviewers) {
      let day;
      let hour;
      let key;
      do {
        day = karachiDay(-(1 + Math.floor(rand() * PAST_DAYS)));
        hour = FIRST_HOUR + Math.floor(rand() * (LAST_HOUR - FIRST_HOUR + 1));
        key = day + hour;
      } while (used.has(key));
      used.add(key);

      const start = slotStart(day, hour);
      const end = new Date(start.getTime() + 3600 * 1000);
      const slot = await client.query(
        "INSERT INTO slots (facility_id, start_time, end_time, status) VALUES ($1, $2, $3, 'booked') RETURNING id",
        [fac.id, start.toISOString(), end.toISOString()]
      );
      const bookingId = await createBooking(client, slot.rows[0].id, fac, player.id);
      const rating = randomRating();
      await client.query(
        `INSERT INTO reviews (booking_id, facility_id, player_id, rating, comment, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [bookingId, fac.id, player.id, rating, rand() < 0.85 ? pick(comments[rating]) : null, new Date(end.getTime() + 3600 * 1000 * 2).toISOString()]
      );
      reviewCount++;
      reviewsPerFacility[fac.id] = (reviewsPerFacility[fac.id] || 0) + 1;
    }
  }
  console.log('Created ' + reviewCount + ' reviews with ratings.');

  // 3. future bookings: top up slots from BOOK_FROM, then book roughly a third of them
  const futureBookings = [];
  const busy = new Set(); // one player cannot be at two places at the same time
  for (const fac of facilities) {
    for (let d = 0; d < FUTURE_DAYS; d++) {
      const day = addDays(BOOK_FROM, d);
      for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
        const start = slotStart(day, h);
        const end = new Date(start.getTime() + 3600 * 1000);
        await client.query(
          `INSERT INTO slots (facility_id, start_time, end_time, status)
           SELECT $1, $2, $3, 'available'
           WHERE NOT EXISTS (SELECT 1 FROM slots WHERE facility_id = $1 AND start_time = $2)`,
          [fac.id, start.toISOString(), end.toISOString()]
        );
      }
    }
    const free = await client.query(
      `SELECT id, start_time FROM slots
       WHERE facility_id = $1 AND status = 'available' AND start_time >= $2
       ORDER BY start_time`,
      [fac.id, new Date(BOOK_FROM + 'T00:00:00+05:00').toISOString()]
    );
    for (const slot of free.rows) {
      if (rand() > 0.32) continue;
      const timeKey = new Date(slot.start_time).getTime();
      const player = shuffle(players).find((p) => !busy.has(p.id + '-' + timeKey));
      if (!player) continue;
      busy.add(player.id + '-' + timeKey);
      const bookingId = await createBooking(client, slot.id, fac, player.id);
      futureBookings.push({ bookingId, fac, player });
    }
  }
  console.log('Created ' + futureBookings.length + ' future bookings (from ' + BOOK_FROM + ').');

  // 4. a few open games on some of those bookings
  const notes = [
    'Friendly game, all levels welcome.',
    'Looking for a few more players, bring your own water.',
    'Casual evening match, nothing too serious.',
    'Need players for a quick practice session.',
  ];
  let games = 0;
  for (const b of shuffle(futureBookings).slice(0, 10)) {
    const members = shuffle(players.filter((p) => p.id !== b.player.id)).slice(0, 1 + Math.floor(rand() * 3));
    const spots = members.length + Math.floor(rand() * 3); // 0 extra spots = the game is full
    const full = spots === members.length;
    const req = await client.query(
      `INSERT INTO match_requests (booking_id, host_id, facility_id, sport, spots_needed, note, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [b.bookingId, b.player.id, b.fac.id, pick(b.fac.sports), Math.max(spots, 1), pick(notes), full ? 'full' : 'open']
    );
    for (const m of members) {
      await client.query('INSERT INTO match_members (request_id, player_id) VALUES ($1, $2)', [req.rows[0].id, m.id]);
    }
    games++;
  }
  console.log('Created ' + games + ' games.');

  // 5. average rating per facility so you can see the result
  const avg = await client.query(
    `SELECT f.name, ROUND(AVG(r.rating), 1) AS average, COUNT(*) AS count
     FROM reviews r JOIN facilities f ON f.id = r.facility_id GROUP BY f.name ORDER BY f.name`
  );
  avg.rows.forEach((r) => console.log('  ' + r.name + ': ' + r.average + ' (' + r.count + ' reviews)'));
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (process.argv.includes('--remove')) {
      const n = await removePlayers(client);
      console.log('Removed ' + n + ' demo players and their bookings, reviews and games.');
    } else {
      await seed(client);
    }
    await client.query('COMMIT');
    if (!process.argv.includes('--remove')) {
      console.log('Done. Log in with player1@test.com ... player' + PLAYER_COUNT + '@test.com, password ' + PASSWORD);
    }
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed, nothing was changed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
