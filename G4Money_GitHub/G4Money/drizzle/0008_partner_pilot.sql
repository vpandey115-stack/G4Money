-- Isolated test records. No migration of G4 customer/demo balances.
CREATE TABLE g4_pilot_settings (
 owner TEXT PRIMARY KEY REFERENCES profiles(id),
 data TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 updated INTEGER NOT NULL
);
CREATE TABLE g4_pilot_checks (
 owner TEXT NOT NULL REFERENCES profiles(id),
 fingerprint TEXT NOT NULL,
 profile_id INTEGER NOT NULL,
 checked_at INTEGER NOT NULL,
 PRIMARY KEY(owner,fingerprint)
);
CREATE TABLE g4_pilot_quotes (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES profiles(id),
 mode TEXT NOT NULL CHECK(mode IN ('fixture','wise-sandbox')),
 provider_quote_id TEXT NOT NULL,
 data TEXT NOT NULL,
 created INTEGER NOT NULL,
 UNIQUE(mode,provider_quote_id)
);
CREATE INDEX g4_pilot_quotes_owner ON g4_pilot_quotes(owner,created);
CREATE TABLE g4_pilot_transfers (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES profiles(id),
 mode TEXT NOT NULL CHECK(mode IN ('fixture','wise-sandbox')),
 quote_id TEXT NOT NULL UNIQUE REFERENCES g4_pilot_quotes(id),
 request_key TEXT NOT NULL,
 signature TEXT NOT NULL,
 details TEXT NOT NULL,
 terms TEXT NOT NULL,
 consent_at INTEGER NOT NULL,
 provider_id INTEGER,
 provider_profile_id INTEGER NOT NULL,
 state TEXT NOT NULL,
 provider_status TEXT,
 observation TEXT,
 held INTEGER NOT NULL DEFAULT 0,
 reconciliation TEXT NOT NULL DEFAULT 'not_checked',
 differences TEXT NOT NULL DEFAULT '[]',
 last_checked INTEGER,
 funding_requested_at INTEGER,
 lease_until INTEGER NOT NULL DEFAULT 0,
 lease_token TEXT,
 last_simulation TEXT,
 next_simulation_at INTEGER NOT NULL DEFAULT 0,
 event_at INTEGER NOT NULL DEFAULT 0,
 issue TEXT,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 UNIQUE(owner,request_key),
 UNIQUE(mode,provider_id)
);
CREATE INDEX g4_pilot_transfers_owner ON g4_pilot_transfers(owner,created);
CREATE TABLE g4_pilot_events (
 event_hash TEXT PRIMARY KEY,
 delivery_id TEXT NOT NULL,
 provider_id INTEGER NOT NULL,
 provider_profile_id INTEGER NOT NULL,
 state TEXT NOT NULL,
 occurred_at INTEGER NOT NULL,
 received_at INTEGER NOT NULL,
 processed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX g4_pilot_events_resource ON g4_pilot_events(provider_id,occurred_at);
CREATE TABLE g4_pilot_cases (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES profiles(id),
 transfer_id TEXT NOT NULL REFERENCES g4_pilot_transfers(id),
 request_key TEXT NOT NULL,
 signature TEXT NOT NULL,
 kind TEXT NOT NULL,
 note TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open',
 resolution TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 UNIQUE(owner,request_key)
);
CREATE TABLE g4_pilot_audit (
 sequence INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL REFERENCES profiles(id),
 kind TEXT NOT NULL,
 entity TEXT NOT NULL,
 created INTEGER NOT NULL
);
CREATE INDEX g4_pilot_audit_owner ON g4_pilot_audit(owner,sequence);
