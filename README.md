# Joel Ships

Joel's personal website: what I build, with sections for code, places and projects.

A single-file site: everything is in `site/index.html`. Open it in a browser to see it.

## Hosting

Cloudflare Workers (static assets), set up in `wrangler.jsonc`:

- **`main`** is the site. Every push builds the Worker's `main` Preview on its own workers.dev address.
- **`holding`** is the production branch for now: a "coming soon" page.
- Both carry `site/_headers`, which keeps search engines out.

**To go live:** delete `site/_headers` on `main`, switch the Worker's production branch from `holding` to `main`, and add the domain under the Worker's Domains tab.
