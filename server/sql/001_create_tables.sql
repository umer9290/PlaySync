-- Needed so the database itself can reject overlapping slots (FR-016)
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('player', 'owner', 'admin')),
  status        VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- one account per email, ignoring upper/lower case
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS facilities (
  id              SERIAL PRIMARY KEY,
  owner_id        INTEGER NOT NULL REFERENCES users(id),
  name            VARCHAR(100) NOT NULL CHECK (CHAR_LENGTH(name) >= 3),
  description     TEXT,
  address         VARCHAR(255) NOT NULL,
  latitude        NUMERIC(9,6),
  longitude       NUMERIC(9,6),
  price_per_slot  NUMERIC(10,2) NOT NULL CHECK (price_per_slot >= 0),
  approval_status VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (approval_status IN ('pending', 'approved', 'rejected', 'blocked')),
  decision_reason TEXT,
  decided_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facility_sports (
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  sport       VARCHAR(50) NOT NULL,
  PRIMARY KEY (facility_id, sport)
);

CREATE TABLE IF NOT EXISTS facility_photos (
  id          SERIAL PRIMARY KEY,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS slots (
  id          SERIAL PRIMARY KEY,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  start_time  TIMESTAMPTZ NOT NULL,
  end_time    TIMESTAMPTZ NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'available'
              CHECK (status IN ('available', 'held', 'booked', 'closed')),
  CHECK (end_time > start_time),
  -- two slots of the same facility cannot overlap in time
  EXCLUDE USING gist (
    facility_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  )
);

CREATE INDEX IF NOT EXISTS slots_facility_start ON slots (facility_id, start_time);