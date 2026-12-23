CREATE TABLE IF NOT EXISTS social_snapshots(provider TEXT NOT NULL, stamp TEXT NOT NULL, source TEXT NOT NULL, followers INTEGER, payload TEXT NOT NULL, PRIMARY KEY(provider,stamp));
CREATE TABLE IF NOT EXISTS social_status(provider TEXT PRIMARY KEY, stamp TEXT NOT NULL, ok INTEGER NOT NULL CHECK(ok IN (0,1)));
