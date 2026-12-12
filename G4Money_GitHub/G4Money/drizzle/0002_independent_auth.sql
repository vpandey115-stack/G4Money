CREATE TABLE profiles (
 id TEXT PRIMARY KEY NOT NULL,
 email TEXT NOT NULL,
 name TEXT NOT NULL,
 country TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('sender','recipient')),
 created TEXT NOT NULL
);
CREATE UNIQUE INDEX profiles_email_unique ON profiles(email);
CREATE TABLE app_sessions (
 id_hash TEXT PRIMARY KEY NOT NULL,
 user_id TEXT NOT NULL REFERENCES profiles(id),
 token_cipher TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX app_sessions_expiry ON app_sessions(expires_at);
CREATE TABLE auth_attempts (
 bucket TEXT PRIMARY KEY NOT NULL,
 attempts INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX auth_attempts_expiry ON auth_attempts(expires_at);
