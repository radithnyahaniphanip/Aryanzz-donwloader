-- Provider preferences v2: stores Auto and Gemini without changing paid
-- membership, old provider settings or any historical chat messages.
CREATE TABLE IF NOT EXISTS ai_provider_preferences_v2 (
 user_id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL DEFAULT 'auto',
 updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
INSERT OR IGNORE INTO ai_provider_preferences_v2(user_id,provider_id,updated_at)
 SELECT user_id,provider_id,updated_at FROM ai_provider_preferences
 WHERE provider_id IN ('aryanzz','openai','anthropic');
