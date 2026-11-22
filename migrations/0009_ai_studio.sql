-- ARYANZZ AI Studio: conversation storage in existing private Cloudflare D1.
CREATE TABLE IF NOT EXISTS ai_threads (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_threads_user_latest ON ai_threads(user_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS ai_messages (
 id TEXT PRIMARY KEY, thread_id TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('user','assistant')),
 content TEXT NOT NULL, created_at INTEGER NOT NULL,
 FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_messages_thread_order ON ai_messages(thread_id,created_at ASC);
CREATE TABLE IF NOT EXISTS ai_daily_usage (
 subject TEXT NOT NULL, day TEXT NOT NULL, action TEXT NOT NULL,
 used INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(subject,day,action)
);
