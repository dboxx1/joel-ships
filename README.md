# Joel Ships

Joel's personal website: what I build, with sections for code, places and projects.

A single-file site: everything is in `site/index.html`. Open it in a browser to see it.

## Hosting

Cloudflare Workers (static assets), set up in `wrangler.jsonc`:

- **`main`** is the site. Every push builds the Worker's `main` Preview on its own workers.dev address.
- **`holding`** is the production branch for now: a "coming soon" page.
- Both carry `site/_headers`, which keeps search engines out.

## Visits on the cards

`src/worker.js` answers `/api/visits` with each site's daily visits for the last 30 days (and the 30 before) from
Cloudflare Web Analytics, reused for 6 hours. The page shows the copy it carries, then swaps in the fresh numbers.
It needs one Worker secret, `CF_API_TOKEN`: a custom API token with **Account → Account Analytics → Read** on the
Optix and VibeComps accounts. A new site needs its Web Analytics site tag added to `SITES` in the worker.

**To go live:** delete `site/_headers` on `main`, switch the Worker's production branch from `holding` to `main`, and add the domain under the Worker's Domains tab.
