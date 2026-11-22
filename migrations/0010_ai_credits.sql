-- ARYANZZ AI beta credits and personality preferences
CREATE TABLE IF NOT EXISTS ai_credit_wallet (user_id TEXT PRIMARY KEY,balance INTEGER NOT NULL CHECK(balance>=0),updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS ai_credit_ledger (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS ai_credit_ledger_user ON ai_credit_ledger(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS ai_persona_settings (user_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',style TEXT NOT NULL DEFAULT 'adaptive',updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE);
