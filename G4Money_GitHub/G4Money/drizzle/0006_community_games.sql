CREATE TABLE g4_friends (
 member_a TEXT NOT NULL REFERENCES profiles(id), member_b TEXT NOT NULL REFERENCES profiles(id),
 requester TEXT NOT NULL REFERENCES profiles(id), status TEXT NOT NULL CHECK(status IN ('pending','accepted','declined','removed','blocked')),
 updated TEXT NOT NULL, PRIMARY KEY(member_a,member_b), CHECK(member_a<member_b)
);
CREATE INDEX g4_friends_b ON g4_friends(member_b,status);
CREATE TABLE g4_games (
 id TEXT PRIMARY KEY, member_a TEXT NOT NULL REFERENCES profiles(id), member_b TEXT NOT NULL REFERENCES profiles(id),
 challenger TEXT NOT NULL REFERENCES profiles(id), request_key TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('invited','active','finished','cancelled')),
 board TEXT NOT NULL, turn TEXT NOT NULL REFERENCES profiles(id), winner TEXT REFERENCES profiles(id),
 version INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, updated TEXT NOT NULL,
 UNIQUE(challenger,request_key), CHECK(member_a<member_b)
);
CREATE UNIQUE INDEX g4_games_open_pair ON g4_games(member_a,member_b) WHERE status IN ('invited','active');
CREATE INDEX g4_games_b ON g4_games(member_b,updated);
