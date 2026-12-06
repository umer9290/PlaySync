-- a game a player posts for one of their paid bookings
CREATE TABLE IF NOT EXISTS match_requests (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  sport VARCHAR(50) NOT NULL,
  spots_needed INTEGER NOT NULL CHECK (spots_needed BETWEEN 1 AND 20),
  note TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- the players who joined a game (the host is not in this table)
CREATE TABLE IF NOT EXISTS match_members (
  request_id INTEGER NOT NULL REFERENCES match_requests(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (request_id, player_id)
);

CREATE INDEX IF NOT EXISTS match_requests_status ON match_requests (status);
CREATE INDEX IF NOT EXISTS match_requests_host ON match_requests (host_id);