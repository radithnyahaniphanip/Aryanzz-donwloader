CREATE TABLE IF NOT EXISTS ai_content_moderation_v2 (
  user_id TEXT PRIMARY KEY,
  warning_count INTEGER NOT NULL DEFAULT 0 CHECK (warning_count BETWEEN 0 AND 6),
  muted_until INTEGER NOT NULL DEFAULT 0,
  permanent_banned INTEGER NOT NULL DEFAULT 0 CHECK (permanent_banned IN (0,1)),
  last_category TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_world_chat_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  content TEXT NOT NULL CHECK (length(content) <= 500),
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_world_chat_recent ON ai_world_chat_messages(created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS ai_world_chat_rate_limits (
  user_id TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
