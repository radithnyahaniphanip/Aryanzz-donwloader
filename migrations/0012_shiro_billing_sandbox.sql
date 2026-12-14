-- Separate Shiro invoices and grants; do not modify Downloader membership.
CREATE TABLE IF NOT EXISTS shiro_billing_orders (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, plan TEXT NOT NULL CHECK(plan IN ('sharing','private','email')),
 amount INTEGER NOT NULL CHECK ((plan='sharing' AND amount=78000) OR (plan='private' AND amount=129000) OR (plan='email' AND amount=260000)),
 status TEXT NOT NULL CHECK(status IN ('creating','pending','paid','expired','failed')),
 transaction_id TEXT UNIQUE, total_amount INTEGER, qr_url TEXT, pay_url TEXT, expires_at TEXT,
 created_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS shiro_billing_one_pending ON shiro_billing_orders(owner) WHERE status IN ('creating','pending');
CREATE TABLE IF NOT EXISTS shiro_billing_grants (
 order_id TEXT PRIMARY KEY REFERENCES shiro_billing_orders(id), owner TEXT NOT NULL,
 plan TEXT NOT NULL, starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK(expires_at>starts_at)
);
CREATE INDEX IF NOT EXISTS shiro_billing_grants_owner ON shiro_billing_grants(owner,expires_at);
