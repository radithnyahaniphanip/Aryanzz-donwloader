-- Verified phone identities are separate from existing email and ID accounts.
-- Phone numbers can be used for login only after official provider approval.
CREATE TABLE IF NOT EXISTS auth_verified_phones (
 user_id TEXT NOT NULL PRIMARY KEY,
 phone_e164 TEXT NOT NULL UNIQUE,
 verified_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_verified_phones_phone ON auth_verified_phones(phone_e164);
