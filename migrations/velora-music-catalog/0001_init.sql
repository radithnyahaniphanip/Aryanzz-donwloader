CREATE TABLE IF NOT EXISTS music_tracks (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  artwork_url TEXT NOT NULL DEFAULT '',
  stream_url TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  license_url TEXT NOT NULL DEFAULT '',
  attribution TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  is_dj INTEGER NOT NULL DEFAULT 0,
  is_playable INTEGER NOT NULL DEFAULT 0,
  title_norm TEXT NOT NULL DEFAULT '',
  artist_norm TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  indexed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_verified_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE(provider, provider_id)
);
CREATE INDEX IF NOT EXISTS idx_music_tracks_provider ON music_tracks(provider, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_tracks_title ON music_tracks(title_norm);
CREATE INDEX IF NOT EXISTS idx_music_tracks_artist ON music_tracks(artist_norm);
CREATE INDEX IF NOT EXISTS idx_music_tracks_playable ON music_tracks(is_playable, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_tracks_dj ON music_tracks(is_dj, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_tracks_genre ON music_tracks(genre, updated_at DESC);

CREATE TABLE IF NOT EXISTS catalog_sync_state (
  provider TEXT NOT NULL,
  query_key TEXT NOT NULL,
  cursor TEXT NOT NULL DEFAULT '',
  page INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'idle',
  last_success_at INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  lease_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(provider, query_key)
);
CREATE TABLE IF NOT EXISTS catalog_sync_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  query_key TEXT NOT NULL,
  cursor TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  run_after INTEGER NOT NULL DEFAULT 0,
  lease_until INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(provider, query_key, cursor)
);
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_ready ON catalog_sync_jobs(status, priority DESC, run_after ASC);
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_lease ON catalog_sync_jobs(status, lease_until ASC);

CREATE TABLE IF NOT EXISTS catalog_search_cache (
  cache_key TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_catalog_cache_expiry ON catalog_search_cache(expires_at);
CREATE TABLE IF NOT EXISTS catalog_metrics (
  metric_key TEXT PRIMARY KEY,
  metric_value INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS music_tracks_fts USING fts5(
  title, artist, album, genre, search_text,
  content='music_tracks',
  content_rowid='rowid',
  tokenize='unicode61'
);
CREATE TRIGGER IF NOT EXISTS music_tracks_ai AFTER INSERT ON music_tracks BEGIN
  INSERT INTO music_tracks_fts(rowid,title,artist,album,genre,search_text)
  VALUES(new.rowid,new.title,new.artist,new.album,new.genre,new.search_text);
END;
CREATE TRIGGER IF NOT EXISTS music_tracks_ad AFTER DELETE ON music_tracks BEGIN
  INSERT INTO music_tracks_fts(music_tracks_fts,rowid,title,artist,album,genre,search_text)
  VALUES('delete',old.rowid,old.title,old.artist,old.album,old.genre,old.search_text);
END;
CREATE TRIGGER IF NOT EXISTS music_tracks_au AFTER UPDATE ON music_tracks BEGIN
  INSERT INTO music_tracks_fts(music_tracks_fts,rowid,title,artist,album,genre,search_text)
  VALUES('delete',old.rowid,old.title,old.artist,old.album,old.genre,old.search_text);
  INSERT INTO music_tracks_fts(rowid,title,artist,album,genre,search_text)
  VALUES(new.rowid,new.title,new.artist,new.album,new.genre,new.search_text);
END;
