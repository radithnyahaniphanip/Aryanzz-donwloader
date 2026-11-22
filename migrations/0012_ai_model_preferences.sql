-- ARYANZZ AI model and effort preference persistence across devices
CREATE TABLE IF NOT EXISTS ai_model_preferences(
 user_id TEXT PRIMARY KEY,
 model_id TEXT NOT NULL DEFAULT 'topus',
 effort_id TEXT NOT NULL DEFAULT 'low',
 updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
