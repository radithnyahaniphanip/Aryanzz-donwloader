CREATE TABLE IF NOT EXISTS ai_agent_tasks (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 thread_id TEXT,
 kind TEXT NOT NULL,
 goal TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('planned','running','needs_approval','completed','failed','cancelled')),
 outcome TEXT,
 events_json TEXT NOT NULL DEFAULT '[]',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE,
 FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_agent_tasks_user_latest
 ON ai_agent_tasks(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS ai_agent_tasks_thread_latest
 ON ai_agent_tasks(thread_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS ai_agent_steps (
 id TEXT PRIMARY KEY,
 task_id TEXT NOT NULL,
 step_id TEXT NOT NULL,
 tool_id TEXT NOT NULL,
 risk TEXT NOT NULL CHECK(risk IN ('read','write','external')),
 status TEXT NOT NULL CHECK(status IN ('pending','running','completed','failed','cancelled')),
 created_at INTEGER NOT NULL,
 started_at INTEGER,
 completed_at INTEGER,
 failure_code TEXT,
 UNIQUE(task_id,step_id),
 FOREIGN KEY(task_id) REFERENCES ai_agent_tasks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_agent_steps_task_order
 ON ai_agent_steps(task_id,created_at ASC);
