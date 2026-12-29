# Usage statistics server

A small Cloudflare Worker that collects DitDahDeck's anonymous daily reports and serves totals for
[the stats page](https://www.ditdahdeck.com/stats.html). Cloudflare's free plan covers it many times over.

## What it keeps

- One row per install per UTC day: a hash of the app's random install id, Mac/Windows/Linux/Android/web,
  desktop/phone/tablet, app version, radio model, country (from Cloudflare, two letters), the features and modes
  used that day, which services are set up (yes/no only, never keys), a QSO count bracket (0, 1–9, 10–49, 50+), and the number of QSOs logged in each mode (FT8 12, SSB 3…; numbers
  only).
- Rows older than 90 days are deleted each night. What's kept after that is the number of installs per day and the
  first day each install was seen.
- No IP addresses, callsigns, grids, names or log contents. The install id is hashed with a secret salt before it's
  stored, so a row can't be matched to the id in an app.
- The summary shows countries only when at least 5 installs share one.

## One-time setup (about 15 minutes)

You need a free Cloudflare account (dash.cloudflare.com → Sign up) and Node on your Mac.

1. In Terminal, from the repository folder:
   ```
   cd server/stats
   npx wrangler login
   npx wrangler d1 create ditdahdeck-stats
   ```
   Copy the `database_id` it prints into `wrangler.toml` in place of `PUT-THE-DATABASE-ID-HERE`.
2. Create the tables:
   ```
   npx wrangler d1 execute ditdahdeck-stats --remote --file=schema.sql
   ```
3. Set the secret salt (type any long random text when asked, and don't share it):
   ```
   npx wrangler secret put SALT
   ```
4. Publish the Worker:
   ```
   npx wrangler deploy
   ```
   It prints the Worker's address, like `https://ditdahdeck-stats.<your-name>.workers.dev`.
5. Optional, nicer address: if ditdahdeck.com's DNS is on Cloudflare, add a custom domain such as
   `stats.ditdahdeck.com` (Workers & Pages → ditdahdeck-stats → Settings → Domains & Routes).
6. Put the address in two places and push:
   - `src/statsconfig.ts` → `STATS_URL`
   - `website/site.js` → `STATS_URL`

   Until `STATS_URL` is set, the app never asks about reporting and sends nothing.

Check it: open `<address>/v1/summary` in a browser. It shows zeros until the first report arrives.

## Changing it later

Edit `src/index.js`, then `npx wrangler deploy` again. The tests are in `tests/statsserver.ts` (`npm test`).
To look at the raw table: `npx wrangler d1 execute ditdahdeck-stats --remote --command "SELECT * FROM pings LIMIT 20"`.
