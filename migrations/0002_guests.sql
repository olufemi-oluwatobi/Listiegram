-- Guests: someone who starts making a list before signing up gets a guest account (no email).
-- Signing up later turns it into a real account, or moves its drafts into an existing one.
ALTER TABLE users ADD COLUMN guest INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN created_ip TEXT;   -- a hash, only to limit how many guests one address can make
CREATE INDEX users_guest_ip ON users(created_ip, created_at);
