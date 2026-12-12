CREATE TABLE g4_recipient_plans (
 profile_id TEXT PRIMARY KEY REFERENCES profiles(id), name TEXT NOT NULL,
 target_cents INTEGER NOT NULL CHECK(target_cents>=100), reserve_cents INTEGER NOT NULL CHECK(reserve_cents>=0),
 version INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL
);
