-- An account that signed up with a phone number has no address to send a reset
-- link to, so it had no way back in. This column is that address: optional at
-- sign-up, asked for from settings, and the second place a reset looks.
ALTER TABLE accounts ADD COLUMN recovery_email TEXT;

CREATE INDEX IF NOT EXISTS idx_accounts_recovery_email ON accounts (recovery_email);

-- An email account that asked to move to a new address keeps the old one until
-- the new one answers the link: a typo must not lock a student out.
ALTER TABLE accounts ADD COLUMN pending_email TEXT;
