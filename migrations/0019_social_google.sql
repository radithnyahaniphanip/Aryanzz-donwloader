-- Google/Supabase login is a separate identity mapping; no Shiro data or paid tier is copied.
CREATE TABLE IF NOT EXISTS auth_social_identities (
 provider TEXT NOT NULL,
 subject TEXT NOT NULL,
 user_id TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL,
 PRIMARY KEY(provider,subject),
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS auth_social_flows (
 flow_hash TEXT PRIMARY KEY,
 verifier TEXT NOT NULL,
 device_hash TEXT NOT NULL,
 session_hash TEXT NOT NULL,
 link_id TEXT NOT NULL DEFAULT '',
 expires_at INTEGER NOT NULL
);
