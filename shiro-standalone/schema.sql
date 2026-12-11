CREATE TABLE IF NOT EXISTS shiro_chat_quota (id INTEGER PRIMARY KEY CHECK (id=1), used INTEGER NOT NULL);
INSERT OR IGNORE INTO shiro_chat_quota(id,used) VALUES(1,0);
CREATE TABLE IF NOT EXISTS shiro_tasks (id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('github','cloudflare')), status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed')), created INTEGER NOT NULL, updated INTEGER NOT NULL, lease TEXT, result TEXT);
CREATE INDEX IF NOT EXISTS shiro_tasks_recent ON shiro_tasks(owner,created DESC);
CREATE INDEX IF NOT EXISTS shiro_tasks_draining ON shiro_tasks(status,updated);
