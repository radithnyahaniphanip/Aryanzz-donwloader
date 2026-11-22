-- One-time promotional credit for new ARYANZZ account IDs. Nonmonetary balance.
-- Not a membership purchase; applied_at stops replays and multiple wallet grants.
CREATE TABLE IF NOT EXISTS ai_welcome_grants (
 user_id TEXT PRIMARY KEY,
 amount INTEGER NOT NULL CHECK(amount=1000),
 created_at INTEGER NOT NULL,
 applied_at INTEGER,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
