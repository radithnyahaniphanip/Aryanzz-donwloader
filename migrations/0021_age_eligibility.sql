CREATE TABLE IF NOT EXISTS auth_age_eligibility (
  user_id TEXT PRIMARY KEY,
  eligible INTEGER NOT NULL CHECK(eligible IN (0,1)),
  age INTEGER CHECK((eligible=0 AND age IS NULL) OR (eligible=1 AND age IS NOT NULL AND age BETWEEN 17 AND 100)),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE
);
