-- The authenticated Access subject is hashed by the Worker, never submitted by the client.
CREATE TABLE IF NOT EXISTS music_libraries (
  owner TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK(revision > 0),
  operation TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  updated INTEGER NOT NULL
) WITHOUT ROWID;
