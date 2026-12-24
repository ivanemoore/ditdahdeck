-- DitDahDeck anonymous usage statistics (Cloudflare D1).
-- One row per install per UTC day. "uid" is a hash of the app's random install id, never the id itself.
CREATE TABLE IF NOT EXISTS pings (
  day TEXT NOT NULL,          -- YYYY-MM-DD (UTC)
  uid TEXT NOT NULL,          -- SHA-256(install id + server salt), hex
  platform TEXT NOT NULL,     -- mac, windows, linux, android, web
  form TEXT NOT NULL,         -- desktop, phone, tablet
  app TEXT NOT NULL,          -- app version
  rig TEXT NOT NULL,          -- radio model
  country TEXT NOT NULL,      -- two-letter country from Cloudflare, or XX
  data TEXT NOT NULL,         -- JSON: {"features":[],"modes":[],"setup":[],"qsos":"0"}
  PRIMARY KEY (day, uid)
);
CREATE INDEX IF NOT EXISTS pings_day ON pings(day);
-- First day each install was seen (kept after old pings are deleted, for the all-time count).
CREATE TABLE IF NOT EXISTS installs (uid TEXT PRIMARY KEY, first_day TEXT NOT NULL, platform TEXT NOT NULL);
-- Daily active installs per platform, kept after old pings are deleted (for the long-term chart).
CREATE TABLE IF NOT EXISTS daily (day TEXT NOT NULL, platform TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, platform));
