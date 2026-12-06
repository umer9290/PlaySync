-- one row per booking a player makes (FR-033, FR-039)
CREATE TABLE IF NOT EXISTS bookings (
  id           SERIAL PRIMARY KEY,
  slot_id      INTEGER NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
  facility_id  INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  player_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
  price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  expires_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ
);

-- a slot can have only one active (pending or confirmed) booking at a time
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_slot
  ON bookings (slot_id) WHERE status IN ('pending', 'confirmed');

CREATE INDEX IF NOT EXISTS bookings_player ON bookings (player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_facility ON bookings (facility_id, created_at DESC);