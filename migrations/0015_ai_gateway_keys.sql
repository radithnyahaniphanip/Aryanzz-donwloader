-- Owner-issued ARYANZZ gateway keys (hashed at rest; never store raw tokens).
CREATE TABLE IF NOT EXISTS ai_gateway_keys (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 name TEXT NOT NULL,
 prefix TEXT NOT NULL,
 key_hash TEXT NOT NULL UNIQUE,
 daily_limit INTEGER NOT NULL DEFAULT 30,
 daily_used INTEGER NOT NULL DEFAULT 0,
 usage_day TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 last_used_at INTEGER,
 revoked_at INTEGER,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_gateway_keys_owner ON ai_gateway_keys(user_id,created_at DESC);
-- Optional owner/account provider preference; stores only the provider ID.
CREATE TABLE IF NOT EXISTS ai_provider_preferences(
 user_id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL DEFAULT 'aryanzz'
  CHECK(provider_id IN ('aryanzz','openai','anthropic')),
 updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
