-- payment details for a booking (Stripe test mode)
ALTER TABLE bookings
  ADD COLUMN stripe_session_id VARCHAR(255),
  ADD COLUMN paid_at TIMESTAMPTZ;