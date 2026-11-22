-- ARYANZZ AI: five-hour free quota and verified membership credit receipts
-- Never mint based on a browser checkout status.
CREATE TABLE IF NOT EXISTS ai_membership_grants (
 order_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,
 plan_id TEXT NOT NULL,period TEXT NOT NULL,
 credits INTEGER NOT NULL CHECK(credits>0),
 created_at INTEGER NOT NULL,applied_at INTEGER
);
CREATE INDEX IF NOT EXISTS ai_member_grants_user ON ai_membership_grants(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS ai_membership_access (
 user_id TEXT PRIMARY KEY,tier TEXT NOT NULL,period TEXT NOT NULL,
 expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 source_order_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_free_windows (
 user_id TEXT PRIMARY KEY,
 window_started_at INTEGER NOT NULL,
 used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0)
);
