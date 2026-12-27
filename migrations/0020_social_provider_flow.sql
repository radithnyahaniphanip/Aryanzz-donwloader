-- Provider selected when OAuth starts is bound to the server-side PKCE flow.
CREATE TABLE IF NOT EXISTS auth_social_flow_providers (
 flow_hash TEXT PRIMARY KEY,
 provider TEXT NOT NULL,
 FOREIGN KEY(flow_hash) REFERENCES auth_social_flows(flow_hash) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_social_subject_unique ON auth_social_identities(subject);
