// Where anonymous usage reports go (the Cloudflare Worker in server/stats). Empty = reporting is off: the app
// never asks and sends nothing. Set this after following server/stats/README.md, and the same address in website/site.js.
export const STATS_URL = 'https://ditdahdeck-stats.ditdahdeck-stats.workers.dev';
/** The public stats page. */
export const STATS_PAGE = 'https://www.ditdahdeck.com/stats.html';
