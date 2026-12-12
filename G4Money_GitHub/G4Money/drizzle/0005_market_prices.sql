CREATE TABLE g4_market_cache (
 provider TEXT NOT NULL, symbol TEXT NOT NULL, data TEXT,
 next_refresh INTEGER NOT NULL DEFAULT 0, lease_until INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(provider,symbol)
);
CREATE TABLE g4_market_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX g4_market_limits_expiry ON g4_market_limits(expires_at);
CREATE TABLE g4_allocation_marks (
 profile_id TEXT NOT NULL REFERENCES profiles(id), owner TEXT NOT NULL,
 reference TEXT NOT NULL, provider TEXT NOT NULL, symbol TEXT NOT NULL,
 principal_cents INTEGER NOT NULL, price_micros INTEGER NOT NULL, price_date TEXT NOT NULL, started TEXT NOT NULL,
 PRIMARY KEY(profile_id,owner,reference,provider)
);
ALTER TABLE g4_entries ADD COLUMN price_provider TEXT;
ALTER TABLE g4_entries ADD COLUMN price_date TEXT;
ALTER TABLE g4_entries ADD COLUMN price_micros INTEGER;
