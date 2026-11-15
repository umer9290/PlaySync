const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../index');
const pool = require('../db');

const stamp = Date.now();
const password = 'testpass123';
let ownerToken, ownerId, otherOwnerToken, playerToken;

// a tiny real PNG image (1 pixel) to use as a test photo
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

async function register(label, role) {
  const res = await request(app).post('/api/auth/register').send({
    fullName: label,
    email: label.toLowerCase().replace(' ', '_') + '_' + stamp + '@facility-test.com',
    password: password,
    role: role,
  });
  return res.body;
}

// sends the add-facility form. Pass undefined for a field to leave it out.
function addFacility(token, overrides = {}, files = [{ buffer: png, name: 'court.png' }]) {
  const fields = {
    name: 'Test Arena',
    description: 'Test description',
    address: 'Block 1, Karachi',
    pricePerSlot: '2000',
    sports: ['Padel', 'Tennis'],
    latitude: '24.8138',
    longitude: '67.0300',
    ...overrides,
  };
  let req = request(app).post('/api/facilities');
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    [].concat(value).forEach((v) => {
      req = req.field(key, v);
    });
  }
  files.forEach((f) => {
    req = req.attach('photos', f.buffer, f.name);
  });
  return req;
}

async function countFacilities(ownerIdToCount) {
  const result = await pool.query('SELECT COUNT(*) FROM facilities WHERE owner_id = $1', [ownerIdToCount]);
  return Number(result.rows[0].count);
}

beforeAll(async () => {
  const owner = await register('Owner A', 'owner');
  ownerToken = owner.token;
  ownerId = owner.user.id;
  otherOwnerToken = (await register('Owner B', 'owner')).token;
  playerToken = (await register('Player A', 'player')).token;
});

// delete the test photos, facilities and users, then close the db connection
afterAll(async () => {
  const photos = await pool.query(
    `SELECT p.url FROM facility_photos p
     JOIN facilities f ON f.id = p.facility_id
     JOIN users u ON u.id = f.owner_id
     WHERE u.email LIKE '%@facility-test.com'`
  );
  for (const row of photos.rows) {
    await fs.promises.unlink(path.join(__dirname, '..', row.url)).catch(() => {});
  }
  await pool.query(
    `DELETE FROM facilities WHERE owner_id IN
       (SELECT id FROM users WHERE email LIKE '%@facility-test.com')`
  );
  await pool.query("DELETE FROM users WHERE email LIKE '%@facility-test.com'");
  await pool.end();
});

describe('Add facility', () => {
  test('TC-FAC-01: owner can add a facility and it starts as pending', async () => {
    const res = await addFacility(ownerToken);
    expect(res.statusCode).toBe(201);
    expect(res.body.facility.name).toBe('Test Arena');
    expect(res.body.facility.approval_status).toBe('pending');
    expect(res.body.facility.price_per_slot).toBe(2000);
    expect(res.body.facility.sports).toEqual(['Padel', 'Tennis']);
    expect(res.body.facility.photos.length).toBe(1);
    expect(res.body.facility.photos[0].url.startsWith('/uploads/')).toBe(true);
  });

  test('TC-FAC-02: facility without a photo is rejected and nothing is saved', async () => {
    const before = await countFacilities(ownerId);
    const res = await addFacility(ownerToken, {}, []);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Add at least one photo');
    expect(await countFacilities(ownerId)).toBe(before);
  });

  test('TC-FAC-03: name that is too short is rejected', async () => {
    const res = await addFacility(ownerToken, { name: 'ab' });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Facility name must be between 3 and 100 characters');
  });

  test('TC-FAC-04: missing address is rejected', async () => {
    const res = await addFacility(ownerToken, { address: undefined });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Address is required');
  });

  test('TC-FAC-05: negative price is rejected', async () => {
    const res = await addFacility(ownerToken, { pricePerSlot: '-5' });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Price must be a number of 0 or more');
  });

  test('TC-FAC-06: price that is not a number is rejected', async () => {
    const res = await addFacility(ownerToken, { pricePerSlot: 'abc' });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Price must be a number of 0 or more');
  });

  test('TC-FAC-07: facility with no sport is rejected', async () => {
    const res = await addFacility(ownerToken, { sports: undefined });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Choose at least one sport');
  });

  test('TC-FAC-08: sport that is not in the list is rejected', async () => {
    const res = await addFacility(ownerToken, { sports: ['Quidditch'] });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('One of the selected sports is not in the list');
  });

  test('TC-FAC-09: latitude without longitude is rejected', async () => {
    const res = await addFacility(ownerToken, { longitude: undefined });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Map position must have a valid latitude and longitude');
  });

  test('TC-FAC-10: facility can be saved without a map position', async () => {
    const res = await addFacility(ownerToken, { latitude: undefined, longitude: undefined });
    expect(res.statusCode).toBe(201);
    expect(res.body.facility.latitude).toBeNull();
    expect(res.body.facility.longitude).toBeNull();
  });

  test('TC-FAC-11: a file that is not JPEG or PNG is rejected and nothing is saved', async () => {
    const before = await countFacilities(ownerId);
    const res = await addFacility(ownerToken, {}, [{ buffer: Buffer.from('hello'), name: 'notes.txt' }]);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('Only JPEG and PNG photos are allowed');
    expect(res.body.message).toContain('notes.txt');
    expect(await countFacilities(ownerId)).toBe(before);
  });

  test('TC-FAC-12: a photo over 5 MB is rejected', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    const res = await addFacility(ownerToken, {}, [{ buffer: big, name: 'big.png' }]);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Each photo must be 5 MB or smaller');
  });

  test('TC-FAC-13: more than 10 photos are rejected', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ buffer: png, name: 'p' + i + '.png' }));
    const res = await addFacility(ownerToken, {}, many);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('You can upload at most 10 photos');
  });

  test('TC-FAC-14: a player cannot add a facility', async () => {
    const res = await addFacility(playerToken);
    expect(res.statusCode).toBe(403);
  });

  test('TC-FAC-15: adding a facility without logging in is blocked', async () => {
    const res = await addFacility(null);
    expect(res.statusCode).toBe(401);
  });
});

describe('My facilities', () => {
  test('TC-FAC-16: owner sees only their own facilities with approval status', async () => {
    const res = await request(app)
      .get('/api/facilities/mine')
      .set('Authorization', 'Bearer ' + ownerToken);
    expect(res.statusCode).toBe(200);
    // only TC-FAC-01 and TC-FAC-10 saved a facility, so failed attempts created nothing
    expect(res.body.facilities.length).toBe(2);
    expect(res.body.facilities[0].approval_status).toBe('pending');
    expect(res.body.facilities[0].decision_reason).toBeNull();
  });

  test('TC-FAC-17: another owner does not see these facilities', async () => {
    const res = await request(app)
      .get('/api/facilities/mine')
      .set('Authorization', 'Bearer ' + otherOwnerToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.facilities).toEqual([]);
  });
});


describe('Edit facility and photos', () => {
  let facilityId;
  let firstPhotoId;

  // a fresh facility to edit
  beforeAll(async () => {
    const res = await addFacility(ownerToken, { name: 'Edit Arena' });
    facilityId = res.body.facility.id;
    firstPhotoId = res.body.facility.photos[0].id;
  });

  function editFacility(token, id, body) {
    return request(app)
      .put('/api/facilities/' + id)
      .set('Authorization', 'Bearer ' + token)
      .send(body);
  }

  function getFacility(token, id) {
    return request(app)
      .get('/api/facilities/' + id)
      .set('Authorization', 'Bearer ' + token);
  }

  test('TC-FAC-18: owner can edit their own facility and it stays pending', async () => {
    const res = await editFacility(ownerToken, facilityId, {
      name: 'Edit Arena Renamed',
      description: 'New description',
      address: 'Block 9, DHA, Karachi',
      pricePerSlot: 3500,
      sports: ['Futsal'],
      latitude: 24.8,
      longitude: 67.1,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.name).toBe('Edit Arena Renamed');
    expect(res.body.facility.price_per_slot).toBe(3500);
    expect(res.body.facility.sports).toEqual(['Futsal']);
    expect(res.body.facility.approval_status).toBe('pending');
  });

  test('TC-FAC-19: an invalid edit leaves the saved values unchanged', async () => {
    const res = await editFacility(ownerToken, facilityId, {
      name: 'Should Not Save',
      address: 'Somewhere',
      pricePerSlot: -1,
      sports: ['Futsal'],
    });
    expect(res.statusCode).toBe(400);

    const check = await getFacility(ownerToken, facilityId);
    expect(check.body.facility.name).toBe('Edit Arena Renamed');
    expect(check.body.facility.price_per_slot).toBe(3500);
  });

  test("TC-FAC-20: another owner cannot view or edit this owner's facility", async () => {
    const edit = await editFacility(otherOwnerToken, facilityId, {
      name: 'Hijacked Arena',
      address: 'Somewhere',
      pricePerSlot: 1,
      sports: ['Futsal'],
    });
    expect(edit.statusCode).toBe(403);
    expect(edit.body.message).toBe('You can only manage your own facilities');

    const view = await getFacility(otherOwnerToken, facilityId);
    expect(view.statusCode).toBe(403);

    const check = await getFacility(ownerToken, facilityId);
    expect(check.body.facility.name).toBe('Edit Arena Renamed');
  });

  test('TC-FAC-22: a price of 0 is accepted', async () => {
    const res = await editFacility(ownerToken, facilityId, {
      name: 'Edit Arena Renamed',
      address: 'Block 9, DHA, Karachi',
      pricePerSlot: 0,
      sports: ['Futsal'],
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.price_per_slot).toBe(0);
  });

  test('TC-FAC-23: editing a facility that does not exist gives 404', async () => {
    const res = await editFacility(ownerToken, 999999999, {
      name: 'Nothing Here',
      address: 'Nowhere',
      pricePerSlot: 1,
      sports: ['Futsal'],
    });
    expect(res.statusCode).toBe(404);
  });

  test('TC-FAC-24: adding photos keeps the valid ones and lists the rejected ones', async () => {
    const res = await request(app)
      .post('/api/facilities/' + facilityId + '/photos')
      .set('Authorization', 'Bearer ' + ownerToken)
      .attach('photos', png, 'second.png')
      .attach('photos', Buffer.from('hello'), 'notes.txt');
    expect(res.statusCode).toBe(201);
    expect(res.body.facility.photos.length).toBe(2);
    expect(res.body.rejected.length).toBe(1);
    expect(res.body.rejected[0]).toContain('notes.txt');
  });

  test('TC-FAC-25: a facility cannot go over 10 photos', async () => {
    let req = request(app)
      .post('/api/facilities/' + facilityId + '/photos')
      .set('Authorization', 'Bearer ' + ownerToken);
    for (let i = 0; i < 10; i++) {
      req = req.attach('photos', png, 'many' + i + '.png');
    }
    const res = await req;
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('at most 10 photos');

    const check = await getFacility(ownerToken, facilityId);
    expect(check.body.facility.photos.length).toBe(2);
  });

  test('TC-FAC-26: owner can remove a photo', async () => {
    const res = await request(app)
      .delete('/api/facilities/' + facilityId + '/photos/' + firstPhotoId)
      .set('Authorization', 'Bearer ' + ownerToken);
    expect(res.statusCode).toBe(200);
    expect(res.body.facility.photos.length).toBe(1);
  });

  test('TC-FAC-27: the last photo cannot be removed', async () => {
    const check = await getFacility(ownerToken, facilityId);
    const lastPhotoId = check.body.facility.photos[0].id;

    const res = await request(app)
      .delete('/api/facilities/' + facilityId + '/photos/' + lastPhotoId)
      .set('Authorization', 'Bearer ' + ownerToken);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('A facility must keep at least one photo');
  });

  test("TC-FAC-28: another owner cannot add or remove this facility's photos", async () => {
    const check = await getFacility(ownerToken, facilityId);
    const photoId = check.body.facility.photos[0].id;

    const add = await request(app)
      .post('/api/facilities/' + facilityId + '/photos')
      .set('Authorization', 'Bearer ' + otherOwnerToken)
      .attach('photos', png, 'sneaky.png');
    expect(add.statusCode).toBe(403);

    const remove = await request(app)
      .delete('/api/facilities/' + facilityId + '/photos/' + photoId)
      .set('Authorization', 'Bearer ' + otherOwnerToken);
    expect(remove.statusCode).toBe(403);
  });

    test('TC-FAC-29: sports list is available to the form', async () => {
    const res = await request(app)
      .get('/api/facilities/sports')
      .set('Authorization', 'Bearer ' + ownerToken);

    expect(res.status).toBe(200);
    expect(res.body.sports.length).toBe(10);
    expect(res.body.sports).toContain('Padel');
  });
});