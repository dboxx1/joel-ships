// joel-ships Worker: serves the site from site/ and answers /api/visits with the last 30 days of visits
// from Cloudflare Web Analytics, so the project cards stay current without anybody re-syncing them.
//
// Needs one secret, CF_API_TOKEN: a custom API token with Account > Account Analytics > Read on the
// Optix and VibeComps accounts. Without it /api/visits answers 503 and the page keeps the copy it carries.

const ACCOUNTS = [
  'a9c9908ebeb150d0a263b0001a7087e9', // Optix
  '2e9cdae3bb3a3390e83884412168edcc', // VibeComps
];

// Web Analytics site tag -> the domain a project card is keyed by. A new site needs a line here.
const SITES = {
  addbbdafcf5646a48eee58c80d4df561: 'agencyoptix.co.uk',
  '9562f3c8712944eaae9e8bdb2088a3cb': 'builderdata.uk',
  '2296e219f34c459ea52998e8d1d5db17': 'buildoptix.co.uk',
  '061776ce7ca4412eb2a33d86f73b7c05': 'careoptix.co.uk',
  e3bd9653a60243e59a6552ff0b949fb6: 'cleaningdata.uk',
  '0ecc702def3a4f65a1fcf43a27b6909b': 'cleanoptix.co.uk',
  '6f61f7b7a33040eab1d037f7d4c43208': 'facilitiesdata.uk',
  ae09d049411f4f51aeca18079eaf88b9: 'facilityoptix.co.uk',
  '7ee697612e484497903205e7f9177df6': 'firedata.uk',
  d2e1d4564dc9478cbbdcc0bd1ca04115: 'fireoptix.co.uk',
  '637632e9d9424761988e09e49bfee9a0': 'fleetoptix.co.uk',
  '3845396c2e744dc893dbaae9a4cd8a4e': 'haulagedata.uk',
  '3898fbf419b9407e8a0bc1beee1c3123': 'law99.co.uk',
  ca8c0f6d94df446bab6e519e9c484b5c: 'lettingsdata.uk',
  '6cc3f4fa03604634b8693b449e0b5c3e': 'propertyoptix.co.uk',
  baadb4d80704440084d3774df5204f04: 'recruiterdata.uk',
  '07a63998692a41aea51d2bf475123120': 'scaffolddata.uk',
  '4c16c1710a6f4fb2909c62cbd8ec2cfe': 'scaffoldoptix.co.uk',
  '60c56c1d108e4c6a98deec43c0013491': 'secureoptix.co.uk',
  '0af626842b0a4d0fbaa31cac9d785f23': 'securitydata.uk',
  '5bc916b7c8b34fa6bd639c65e61201b4': 'socialcaredata.uk',
  '397b455b02fc4b21aca976597dcf372b': 'solicitordata.com',
  '9c196c69a3644ab7b2e91472451c8bdf': 'wastedata.uk',
  '5d7f4da26ad8431286037398a5f09b60': 'wasteoptix.co.uk',
  b35db1d823ef47079e2ea257b9a35b3c: 'compsdata.org',
  '0a217607a9094c8ea03f21bb266c4c8b': 'vibecomps.com',
};

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const FRESH_MS = 6 * 3600 * 1000; // how long one answer is reused
let memo = null; // { at, body } — per isolate, for workers.dev, where the Cache API stores nothing

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/visits') return visits(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
};

async function visits(request, env, ctx) {
  if (!env.CF_API_TOKEN) return json({ error: 'CF_API_TOKEN is not set' }, 503, 'no-store');
  if (memo && Date.now() - memo.at < FRESH_MS) return json(memo.body, 200, 'public, max-age=3600');
  const cache = caches.default;
  const key = new Request(new URL('/api/visits', request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const body = await collect(env.CF_API_TOKEN);
    memo = { at: Date.now(), body };
    const res = json(body, 200, 'public, max-age=3600, s-maxage=' + FRESH_MS / 1000);
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 502, 'no-store');
  }
}

// the 30 full days ending yesterday (UTC), day by day, and the 30 days before that as one total per site
async function collect(token) {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const to = today - DAY, from = to - 29 * DAY, prevTo = from - DAY, prevFrom = prevTo - 29 * DAY;
  const days = [];
  for (let t = from; t <= to; t += DAY) days.push(iso(t));
  const series = {}, prev = {};
  for (const host of Object.values(SITES)) { series[host] = new Array(days.length).fill(0); prev[host] = 0; }
  const q = `query($a: string!, $s: Date!, $u: Date!){ viewer { accounts(filter:{accountTag:$a}) {
    rumPageloadEventsAdaptiveGroups(limit:5000, filter:{date_geq:$s, date_leq:$u}) { sum { visits } dimensions { date siteTag } } } } }`;
  for (const a of ACCOUNTS) {
    for (const x of await gql(token, q, { a, s: iso(from), u: iso(to) })) {
      const host = SITES[x.dimensions.siteTag], k = days.indexOf(x.dimensions.date);
      if (host && k >= 0) series[host][k] += x.sum.visits;
    }
    for (const x of await gql(token, q, { a, s: iso(prevFrom), u: iso(prevTo) })) {
      const host = SITES[x.dimensions.siteTag];
      if (host) prev[host] += x.sum.visits;
    }
  }
  return { source: 'Cloudflare Web Analytics', from: days[0], to: days[days.length - 1], prevFrom: iso(prevFrom), prevTo: iso(prevTo), series, prev, updated: new Date().toISOString() };
}

async function gql(token, query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors && j.errors.length) throw new Error(j.errors.map((e) => e.message).join('; '));
  return (j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0] && j.data.viewer.accounts[0].rumPageloadEventsAdaptiveGroups) || [];
}

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cacheControl, 'x-robots-tag': 'noindex' },
  });
}
