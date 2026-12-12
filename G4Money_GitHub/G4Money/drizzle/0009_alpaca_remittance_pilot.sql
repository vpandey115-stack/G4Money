-- Founder-only sandbox evidence. No customer balances or G4Money custody.
CREATE TABLE IF NOT EXISTS g4_pilot_amount_reviews (
 owner TEXT NOT NULL,
 transfer_id TEXT NOT NULL REFERENCES g4_pilot_transfers(id),
 observation TEXT NOT NULL,
 reviewed_at INTEGER NOT NULL,
 PRIMARY KEY(owner,transfer_id)
);
CREATE TABLE IF NOT EXISTS g4_broker_allocations (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL,
 transfer_id TEXT NOT NULL REFERENCES g4_pilot_transfers(id),
 account_id TEXT NOT NULL,
 symbol TEXT NOT NULL,
 amount_minor INTEGER NOT NULL CHECK(amount_minor>=100 AND amount_minor<=10000),
 client_order_id TEXT NOT NULL UNIQUE,
 provider_order_id TEXT,
 state TEXT NOT NULL,
 observation TEXT,
 consent_at INTEGER NOT NULL,
 lease_until INTEGER NOT NULL DEFAULT 0,
 lease_token TEXT,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 UNIQUE(owner,transfer_id)
);
CREATE TABLE IF NOT EXISTS g4_broker_account_locks (
 account_id TEXT PRIMARY KEY,
 lease_until INTEGER NOT NULL DEFAULT 0,
 lease_token TEXT
);
