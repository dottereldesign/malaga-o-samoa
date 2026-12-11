CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, session TEXT NOT NULL, release TEXT NOT NULL, at INTEGER NOT NULL,
  received INTEGER NOT NULL, screen TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL,
  ms REAL, style TEXT, metric TEXT, value REAL, incident TEXT, sample REAL,
  motion TEXT, engine TEXT, fault TEXT
);
CREATE INDEX IF NOT EXISTS events_time ON events(at);
CREATE INDEX IF NOT EXISTS events_release ON events(release,at);
CREATE INDEX IF NOT EXISTS events_session ON events(session,at);
CREATE INDEX IF NOT EXISTS events_incident ON events(incident) WHERE incident IS NOT NULL;
