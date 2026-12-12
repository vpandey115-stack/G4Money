CREATE TABLE g4_accounts (
 account_number INTEGER PRIMARY KEY AUTOINCREMENT CHECK(account_number BETWEEN 67770001 AND 99999999),
 profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id),
 balance_cents INTEGER NOT NULL DEFAULT 0 CHECK(balance_cents >= 0 AND balance_cents <= 9000000000000),
 version INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL
);
INSERT INTO sqlite_sequence(name,seq) VALUES('g4_accounts',67770000);
INSERT INTO g4_accounts(profile_id,balance_cents,created)
SELECT p.id, CASE WHEN p.role='sender' THEN
 COALESCE((SELECT COALESCE(json_extract(w.data,'$.demoAccount.openingCents'),MAX(1000000,COALESCE((SELECT SUM(json_extract(t.value,'$.total')-COALESCE(json_extract(t.value,'$.refunded'),0)) FROM json_each(w.data,'$.transfers') t),0)))
 + COALESCE((SELECT SUM(json_extract(t.value,'$.cents')) FROM json_each(w.data,'$.demoAccount.topUps') t),0)
 - COALESCE((SELECT SUM(json_extract(t.value,'$.total')-COALESCE(json_extract(t.value,'$.refunded'),0)) FROM json_each(w.data,'$.transfers') t),0)
 FROM workspaces w WHERE w.owner=p.id),1000000) ELSE 0 END,p.created
FROM profiles p ORDER BY p.created,p.id;
CREATE TABLE g4_remittance_credits (
 profile_id TEXT NOT NULL REFERENCES profiles(id),
 owner TEXT NOT NULL,
 recipient TEXT NOT NULL,
 credited_cents INTEGER NOT NULL CHECK(credited_cents >= 0),
 PRIMARY KEY(profile_id,owner,recipient)
);
INSERT INTO g4_remittance_credits(profile_id,owner,recipient,credited_cents)
SELECT p.id,a.owner,a.recipient,COALESCE(SUM(CASE WHEN json_extract(t.value,'$.recipient')=a.recipient AND json_extract(t.value,'$.status')='Delivered (simulation)' THEN json_extract(t.value,'$.cash') ELSE 0 END),0)
FROM recipient_accounts a JOIN profiles p ON p.email=a.email JOIN workspaces w ON w.owner=a.owner
LEFT JOIN json_each(w.data,'$.transfers') t GROUP BY p.id,a.owner,a.recipient;
UPDATE g4_accounts SET balance_cents=balance_cents+COALESCE((SELECT SUM(credited_cents) FROM g4_remittance_credits c WHERE c.profile_id=g4_accounts.profile_id),0);
CREATE TABLE g4_entries (
 sequence INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT UNIQUE NOT NULL,
 profile_id TEXT NOT NULL REFERENCES profiles(id),
 request_key TEXT NOT NULL,
 signature TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('topUp','transfer','buy','sell')),
 destination INTEGER REFERENCES g4_accounts(account_number),
 cents INTEGER NOT NULL CHECK(cents > 0),
 symbol TEXT,
 shares_micro INTEGER,
 price_cents INTEGER,
 cost_basis_cents INTEGER,
 note TEXT NOT NULL DEFAULT '',
 created TEXT NOT NULL,
 UNIQUE(profile_id,request_key)
);
CREATE INDEX g4_entries_destination ON g4_entries(destination,created);
CREATE INDEX g4_entries_profile ON g4_entries(profile_id,created);
