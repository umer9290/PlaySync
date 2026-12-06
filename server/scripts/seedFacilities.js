// fills the database with 10 demo facilities around Clifton / DHA, Karachi
// run from the server folder:
//   node scripts/seedFacilities.js           -> removes ALL existing facilities, then adds the 10 demo ones
//   node scripts/seedFacilities.js --remove  -> removes only the demo facilities and demo owners again
// demo owners: owner1@test.com ... owner10@test.com, password owner1234
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('../db');

const PASSWORD = 'owner1234';
const PHOTO_DIR = path.join(__dirname, 'seed-photos');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const DAYS = 7;          // how many days of slots to create
const FIRST_HOUR = 16;   // first slot starts at 4 pm (Karachi time)
const LAST_HOUR = 23;    // last slot starts at 11 pm and ends at midnight

const facilities = [
  {
    "slug": "clifton-indoor-cricket",
    "name": "Clifton Indoor Cricket Arena",
    "area": "Block 5, Clifton",
    "address": "Block 5, Clifton, Karachi",
    "lat": 24.8135,
    "lng": 67.0305,
    "price": 8000,
    "sports": [
      "Cricket"
    ],
    "description": "Air-conditioned indoor cricket arena with a full-size synthetic pitch, bowling machine lanes and bright LED floodlights. Gear can be rented at the counter. Ideal for office leagues and weekend matches with friends. Parking and a small cafe are available on site.",
    "owner": {
      "name": "Hamza Sheikh",
      "phone": "03001000001"
    },
    "photos": [
      "clifton-indoor-cricket-1.jpg",
      "clifton-indoor-cricket-2.jpg",
      "clifton-indoor-cricket-3.jpg",
      "clifton-indoor-cricket-4.jpg"
    ]
  },
  {
    "slug": "dha-indoor-football",
    "name": "DHA Indoor Football Arena",
    "area": "Phase 5, DHA",
    "address": "Phase 5, Khayaban-e-Ittehad, DHA, Karachi",
    "lat": 24.7985,
    "lng": 67.0505,
    "price": 6500,
    "sports": [
      "Football",
      "Futsal"
    ],
    "description": "Covered football and futsal arena with FIFA-grade artificial turf, high boundary nets and changing rooms with showers. Open until late night so evening games are never rained off. Bibs and match balls are provided.",
    "owner": {
      "name": "Ayesha Khan",
      "phone": "03001000002"
    },
    "photos": [
      "dha-indoor-football-1.jpg",
      "dha-indoor-football-2.jpg",
      "dha-indoor-football-3.jpg",
      "dha-indoor-football-4.jpg"
    ]
  },
  {
    "slug": "zamzama-table-tennis",
    "name": "Zamzama Table Tennis Club",
    "area": "Zamzama, DHA Phase 5",
    "address": "Zamzama Boulevard, DHA Phase 5, Karachi",
    "lat": 24.812,
    "lng": 67.0385,
    "price": 1500,
    "sports": [
      "Table Tennis"
    ],
    "description": "Quiet club with six tournament-standard tables, proper wooden flooring and even lighting. Rackets and balls can be rented. Coaching sessions for beginners are available on weekday mornings.",
    "owner": {
      "name": "Bilal Ahmed",
      "phone": "03001000003"
    },
    "photos": [
      "zamzama-table-tennis-1.jpg",
      "zamzama-table-tennis-2.jpg",
      "zamzama-table-tennis-3.jpg",
      "zamzama-table-tennis-4.jpg"
    ]
  },
  {
    "slug": "boat-basin-badminton",
    "name": "Boat Basin Badminton Hall",
    "area": "Boat Basin, Clifton",
    "address": "Boat Basin, Clifton, Karachi",
    "lat": 24.8265,
    "lng": 67.0265,
    "price": 2000,
    "sports": [
      "Badminton",
      "Squash"
    ],
    "description": "Indoor hall with four wooden-floor badminton courts and a glass-back squash court. Non-marking floors, good ventilation and clean washrooms. Shuttlecocks are sold at the counter.",
    "owner": {
      "name": "Sara Malik",
      "phone": "03001000004"
    },
    "photos": [
      "boat-basin-badminton-1.jpg",
      "boat-basin-badminton-2.jpg",
      "boat-basin-badminton-3.jpg",
      "boat-basin-badminton-4.jpg"
    ]
  },
  {
    "slug": "sea-view-padel",
    "name": "Sea View Padel Club",
    "area": "Sea View, Clifton",
    "address": "Sea View, Clifton, Karachi",
    "lat": 24.796,
    "lng": 67.021,
    "price": 7000,
    "sports": [
      "Padel",
      "Tennis"
    ],
    "description": "Panoramic glass padel courts a short walk from the beach, plus a hard court for tennis. Floodlit for night play with a lounge for players. Rackets and balls can be rented at reception.",
    "owner": {
      "name": "Usman Raza",
      "phone": "03001000005"
    },
    "photos": [
      "sea-view-padel-1.jpg",
      "sea-view-padel-2.jpg",
      "sea-view-padel-3.jpg",
      "sea-view-padel-4.jpg"
    ]
  },
  {
    "slug": "shahbaz-basketball",
    "name": "Shahbaz Basketball Court",
    "area": "Khayaban-e-Shahbaz, DHA Phase 6",
    "address": "Khayaban-e-Shahbaz, DHA Phase 6, Karachi",
    "lat": 24.803,
    "lng": 67.048,
    "price": 3000,
    "sports": [
      "Basketball",
      "Volleyball"
    ],
    "description": "Full-size indoor court with a sprung wooden floor, regulation hoops and marked lines for volleyball. Good for training sessions and friendly matches. Seating for spectators and a water cooler on site.",
    "owner": {
      "name": "Fatima Noor",
      "phone": "03001000006"
    },
    "photos": [
      "shahbaz-basketball-1.jpg",
      "shahbaz-basketball-2.jpg",
      "shahbaz-basketball-3.jpg",
      "shahbaz-basketball-4.jpg"
    ]
  },
  {
    "slug": "defence-tennis-academy",
    "name": "Defence Tennis Academy",
    "area": "Khayaban-e-Rahat, DHA Phase 6",
    "address": "Khayaban-e-Rahat, DHA Phase 6, Karachi",
    "lat": 24.8085,
    "lng": 67.0445,
    "price": 3500,
    "sports": [
      "Tennis"
    ],
    "description": "Four well-kept hard courts with night lighting and a coaching programme for juniors and adults. Ball machine sessions can be booked on request. Players' lounge and parking available.",
    "owner": {
      "name": "Ali Hassan",
      "phone": "03001000007"
    },
    "photos": [
      "defence-tennis-academy-1.jpg",
      "defence-tennis-academy-2.jpg",
      "defence-tennis-academy-3.jpg",
      "defence-tennis-academy-4.jpg"
    ]
  },
  {
    "slug": "clifton-sports-complex",
    "name": "Clifton Sports Complex",
    "area": "Block 8, Clifton",
    "address": "Block 8, Clifton, Karachi",
    "lat": 24.8235,
    "lng": 67.0345,
    "price": 12000,
    "sports": [
      "Football",
      "Cricket"
    ],
    "description": "Large multi-sport ground with a full-size turf pitch for football and a cricket net area. Floodlit, with changing rooms, a first-aid corner and ample parking. Popular for corporate tournaments.",
    "owner": {
      "name": "Zainab Siddiqui",
      "phone": "03001000008"
    },
    "photos": [
      "clifton-sports-complex-1.jpg",
      "clifton-sports-complex-2.jpg",
      "clifton-sports-complex-3.jpg",
      "clifton-sports-complex-4.jpg"
    ]
  },
  {
    "slug": "kehkashan-squash-tt",
    "name": "Kehkashan Squash & TT Club",
    "area": "Kehkashan, Clifton",
    "address": "Kehkashan, Clifton, Karachi",
    "lat": 24.8185,
    "lng": 67.0235,
    "price": 2500,
    "sports": [
      "Squash",
      "Table Tennis"
    ],
    "description": "Neighbourhood club with two squash courts and a table tennis room. Friendly staff, equipment on rent and a small cafe. Great for after-work games.",
    "owner": {
      "name": "Hassan Javed",
      "phone": "03001000009"
    },
    "photos": [
      "kehkashan-squash-tt-1.jpg",
      "kehkashan-squash-tt-2.jpg",
      "kehkashan-squash-tt-3.jpg",
      "kehkashan-squash-tt-4.jpg"
    ]
  },
  {
    "slug": "teen-talwar-arena",
    "name": "Teen Talwar Futsal & Volleyball Arena",
    "area": "Teen Talwar, Clifton",
    "address": "Teen Talwar, Clifton, Karachi",
    "lat": 24.824,
    "lng": 67.0315,
    "price": 3500,
    "sports": [
      "Futsal",
      "Volleyball"
    ],
    "description": "Compact futsal pitch that converts to a volleyball court. Covered, well lit and easy to reach from Clifton and Defence. Balls and bibs included with every booking.",
    "owner": {
      "name": "Maryam Tariq",
      "phone": "03001000010"
    },
    "photos": [
      "teen-talwar-arena-1.jpg",
      "teen-talwar-arena-2.jpg",
      "teen-talwar-arena-3.jpg",
      "teen-talwar-arena-4.jpg"
    ]
  }
];

function pad(n) {
  return String(n).padStart(2, '0');
}

// Karachi is UTC+5 all year, so a fixed +05:00 offset is fine
function karachiDate(offsetDays) {
  const d = new Date(Date.now() + 5 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

// deletes the files of the given photo urls from the uploads folder
function deleteFiles(urls) {
  urls.forEach((url) => {
    try {
      fs.unlinkSync(path.join(__dirname, '..', url));
    } catch (e) {
      // file was already gone, nothing to do
    }
  });
}

// deletes facilities (and everything that belongs to them) by id list
async function deleteFacilities(client, ids) {
  if (ids.length === 0) return;
  const photos = await client.query('SELECT url FROM facility_photos WHERE facility_id = ANY($1)', [ids]);
  await client.query('DELETE FROM facilities WHERE id = ANY($1)', [ids]);
  deleteFiles(photos.rows.map((p) => p.url));
}

async function removeDemoOnly(client) {
  const emails = facilities.map((f, i) => 'owner' + (i + 1) + '@test.com');
  const owners = await client.query('SELECT id FROM users WHERE LOWER(email) = ANY($1)', [emails]);
  const ownerIds = owners.rows.map((o) => o.id);
  const facs = await client.query('SELECT id FROM facilities WHERE owner_id = ANY($1)', [ownerIds]);
  await deleteFacilities(client, facs.rows.map((r) => r.id));
  await client.query('DELETE FROM users WHERE id = ANY($1)', [ownerIds]);
  console.log('Removed ' + facs.rows.length + ' demo facilities and ' + ownerIds.length + ' demo owners.');
}

async function seed(client) {
  // 1. remove every existing facility (slots, bookings, reviews, matches go with them)
  const old = await client.query('SELECT id FROM facilities');
  await deleteFacilities(client, old.rows.map((r) => r.id));
  console.log('Removed ' + old.rows.length + ' old facilities.');

  const hash = await bcrypt.hash(PASSWORD, 10);

  for (let i = 0; i < facilities.length; i++) {
    const f = facilities[i];
    const email = 'owner' + (i + 1) + '@test.com';

    // 2. owner account (created, or reset if it already exists)
    let user = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    let ownerId;
    if (user.rows.length > 0) {
      ownerId = user.rows[0].id;
      await client.query(
        "UPDATE users SET password_hash = $1, role = 'owner', status = 'active', full_name = $2, phone = $3 WHERE id = $4",
        [hash, f.owner.name, f.owner.phone, ownerId]
      );
    } else {
      const created = await client.query(
        "INSERT INTO users (full_name, email, password_hash, role, phone) VALUES ($1, $2, $3, 'owner', $4) RETURNING id",
        [f.owner.name, email, hash, f.owner.phone]
      );
      ownerId = created.rows[0].id;
    }

    // 3. facility (already approved so it shows up in search)
    const fac = await client.query(
      `INSERT INTO facilities (owner_id, name, description, address, latitude, longitude, price_per_slot, approval_status, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'approved', NOW()) RETURNING id`,
      [ownerId, f.name, f.description, f.address, f.lat, f.lng, f.price]
    );
    const facilityId = fac.rows[0].id;

    for (const sport of f.sports) {
      await client.query('INSERT INTO facility_sports (facility_id, sport) VALUES ($1, $2)', [facilityId, sport]);
    }

    // 4. photos: copy into uploads and save the url like a normal upload
    for (let p = 0; p < f.photos.length; p++) {
      const fileName = 'seed-' + f.photos[p];
      fs.copyFileSync(path.join(PHOTO_DIR, f.photos[p]), path.join(UPLOAD_DIR, fileName));
      await client.query('INSERT INTO facility_photos (facility_id, url, sort_order) VALUES ($1, $2, $3)', [
        facilityId,
        '/uploads/' + fileName,
        p,
      ]);
    }

    // 5. hourly slots for the next few days (only future ones)
    let slotCount = 0;
    for (let d = 0; d < DAYS; d++) {
      const day = karachiDate(d);
      for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
        const start = new Date(day + 'T' + pad(h) + ':00:00+05:00');
        if (start.getTime() <= Date.now()) continue;
        const end = new Date(start.getTime() + 3600 * 1000);
        await client.query(
          "INSERT INTO slots (facility_id, start_time, end_time, status) VALUES ($1, $2, $3, 'available')",
          [facilityId, start.toISOString(), end.toISOString()]
        );
        slotCount++;
      }
    }

    console.log(
      (i + 1) + '. ' + f.name + ' | ' + f.sports.join(', ') + ' | ' + f.photos.length + ' photos | ' +
        slotCount + ' slots | ' + email
    );
  }
}

async function main() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (process.argv.includes('--remove')) {
      await removeDemoOnly(client);
    } else {
      await seed(client);
    }
    await client.query('COMMIT');
    if (!process.argv.includes('--remove')) {
      console.log('Done. Log in with owner1@test.com ... owner10@test.com, password ' + PASSWORD);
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
