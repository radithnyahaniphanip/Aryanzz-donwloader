-- Only owner/admin can view device summaries. Store no raw IP or full user-agent.
-- Rows older than 30 days are purged when the admin dashboard is opened.
CREATE TABLE IF NOT EXISTS auth_visitor_devices (
 user_id TEXT NOT NULL,
 device_hash TEXT NOT NULL,
 device_type TEXT NOT NULL,
 operating_system TEXT NOT NULL,
 browser TEXT NOT NULL,
 device_model TEXT NOT NULL DEFAULT '',
 first_seen_at INTEGER NOT NULL,
 last_seen_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,device_hash),
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_visitor_devices_latest ON auth_visitor_devices(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_visitor_devices_user ON auth_visitor_devices(user_id,last_seen_at DESC);
