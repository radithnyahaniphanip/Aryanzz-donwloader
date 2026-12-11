-- Apply only to Shiro's existing D1 before enabling Claude.
CREATE TABLE IF NOT EXISTS shiro_claude_daily (
  day TEXT PRIMARY KEY NOT NULL,
  calls INTEGER NOT NULL CHECK(calls BETWEEN 1 AND 10)
);
