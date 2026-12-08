# BuyTracker

A personal, browser-based price/offer watcher. It runs in **your** browser on **your** home
connection, so it sees real (logged-in, region-correct) prices and gets past bot walls that block
datacenter scrapers. It reads structured prices deterministically, and for the few stores it can't
read on its own, a free recipe creator learns once how to read them. Keeps a **CamelCamelCamel-style
price history** with a step chart and change markers.

## Status: v0.1 MVP (extension-only)

- ✅ One-click **“+ Watch page”** — captures the rendered product (JSON-LD + page text) with your session.
- ✅ **“+ Area”** — click any region of the page (price, promo banner) to watch just that part: when its text changes, BuyTracker alerts **“👀 Watched area changed”** and shows what it reads now.
- ✅ **Right-click to watch** — context menu on any page or link: **“monitor price changes”** or **“monitor availability (restock)”**. Each creates a watch in the matching mode (notifications are filtered to that mode).
- ✅ **Restock / availability detection** — fires **“📦 Back in stock”** on an out-of-stock → in-stock flip. Signal sources, best first: a **Shopify `/products/<handle>.js`** fast-path (free, exact per-variant `available` flag, no bot wall — covers magbak, enhauto, and most D2C stores), schema.org `availability` (read **independently of price**, since shops drop the price when OOS), and a DOM “sold out / add to cart” fallback.
- ✅ **Deterministic extraction**: schema.org/JSON-LD, the Shopify feed and Amazon's buy box first, then the rendered buy box, then a per-store recipe.
- ✅ **Free recipe creator** for stores the built-in reader can't parse: the watch's card offers it, store by store, and nothing about a store is sent until the user allows it. A free, public Cloudflare Worker (`worker/`, Gemma 4 on Workers AI) works out a per-store recipe (CSS selectors for price and stock) once; every later check runs it in the browser with no AI. Experts can run their own copy instead (Settings → Experimental feature).
  A price merely *read off* the rendered page (the DOM scan) counts as the product’s own **only while the product is purchasable** — an unavailable listing usually shows no price at all, so every amount on it belongs to a sponsored / “also viewed” neighbour.
  The DOM scan only considers amounts that speak for *this* product: anchored on the page’s product title (`<h1>`), it skips site chrome (e.g. the header cart panel), recommendation / ad rails, hidden elements, unselected variant options, and anything more than about a screen from the title.
  A check that can’t read a field records it as unknown and carries the last value forward — it never adds a blank point to the history.
- ✅ **Open-tab fallback**: when a plain `fetch()` is bot-blocked (Akamai/PerimeterX) or finds no price, BuyTracker re-checks by briefly opening an **inactive background tab** — a real navigation with your session, which gets past the wall and picks up JS-hydrated prices. The mode goes sticky per watch.
- ✅ **Price history as a step series** (a point is stored only when the price actually changes) + inline SVG chart with lowest-price and current markers.
- ✅ **Product groups** — the same product watched at several stores is one card in the popup: the best price you can buy at now, and the stores inside, cheapest first. Group watches by hand (**Same product as…**), or accept the popup's suggestion when two stores' pages state the same EAN. A drop that makes a store the cheapest alerts **“⬇️ Now cheapest at …”**.
- ✅ **Find in other stores** — opens a Google search for the product (its EAN when known, else its name) in a new tab, where each result gets a **“+ BuyTracker”** button that adds that store to the product's group. Only that tab gets buttons; ads and Google's own pages never do.
- ✅ **Alerts** (Chrome notifications) on price drop (old → new price and the change in %), target-price hit, restock, and a change in a watched area.
- ✅ Per-watch **check interval** and **target price**; pause/resume/delete.
- ⏳ Checks run only while the browser is open (extension-only mode). Always-on scheduling is the planned next step. (Away-from-PC alerting channel TBD — **not** Telegram.)

## Install (load unpacked)

1. Open `chrome://extensions`, enable **Developer mode**.
2. **Load unpacked** → select this folder (`buytracker/`).

The PNG icons are committed. After editing `icons/logo.svg` (or `icons/logo-small.svg`, the 16px version)
regenerate them with `node scripts/generate-icons.js` — it renders them with headless Chrome.

## Firefox

The same source, with a Firefox manifest (an event page instead of the service worker, the add-on id,
and the data-collection declaration Firefox asks the user about). Needs Firefox 140 or later.

```bash
node scripts/build-firefox.js            # → dist/firefox/ and buytracker-firefox.zip
npx web-ext lint -s dist/firefox         # Mozilla's validator: expect 0 errors
```

To try it: `about:debugging` → **This Firefox** → **Load Temporary Add-on** → `dist/firefox/manifest.json`.

Runtime test in the real (headless) Firefox. It covers the background fetch on a live Shopify store, the
consent gate (with a local fake store and worker, so nothing reaches the production service), the
MAIN-world recipe, and the popup and options flows:

```bash
mkdir -p /tmp/bt-fftest && cd /tmp/bt-fftest && npm i puppeteer-core   # once
node /path/to/buytracker/test/firefox.mjs
```

Firefox asks the user itself before an add-on sends data anywhere. `src/lib/consent.js` handles that:
the store's **Allow** button, a wrong-result report, and saving a self-hosted worker each ask
for page data, and the error-report switch is Firefox's own permission. Without consent nothing leaves the
browser. In Chrome all of this answers yes and the settings decide, as before. Firefox can't show
`alert()`/`confirm()` in a popup, so the popup uses its own toast and a two-click delete.

Publishing: [addons.mozilla.org/developers](https://addons.mozilla.org/developers/) (free) → submit
`buytracker-firefox.zip`. No source upload is needed: the package is the unmodified source plus a generated
manifest. Listing notes are in `STORE_LISTING.md`. The add-on id (`buytracker@salamacchine.it`, in
`scripts/build-firefox.js`) is permanent once it's listed.

## Use

- Browse to a product page → click the toolbar icon → **+ Watch this page**.
- The popup lists each watch with its current price, change vs. last, a price-history chart, status, interval, and a target-price field.
- **check now** forces a re-check; **↻** checks everything that’s due.
- **Find in other stores** (in a watch's details, or the 🔍 on a product group) searches Google for the
  product; press **+ BuyTracker** on a store's result to add it to the product's group. **Same product
  as…** groups two watches by hand; a store in a group can be taken out again.
- **Sync between computers** (Settings, on by default): the watch list follows you to your other
  computers through the browser's own sync storage — Chrome with your Google account and sync on,
  Firefox with your Firefox account. What's shared is each watch's setup (page, title, target, interval,
  pause, product group) and its last price/stock point; every computer checks on its own and keeps its own history.
  A computer that receives another's last point takes it as its own, so a drop alerted on one isn't
  alerted again by the next. Sync storage holds 100 KB, about 150–200 watches; past that the newest
  stay on their computer, and their cards say so. Chrome and Firefox don't sync with each other.

## Testing

Automated smoke test (headless Chromium loads the unpacked extension, boots the service worker,
renders popup/options, checks DOM extraction against saved page mirrors in `test/fixtures/` — e.g. an
unavailable amazon.pl listing must yield no price and OutOfStock — and runs a real end-to-end
add-watch + re-check against a live product page):

```bash
mkdir -p /tmp/bt-test && cd /tmp/bt-test && npm i playwright   # once
node /path/to/buytracker/test/smoke.js
```

Sync between computers, in plain Node (no browser, no deps): two fake browsers share one sync area that
enforces Chrome's quotas.

```bash
node test/sync.test.mjs
```

Product groups, EAN checking and the search query, in plain Node:

```bash
node test/groups.test.mjs
```

## How it works

```
Watch this page ─► capture.js (rendered DOM, your session) ─► baseline + first price point
Every N hours  ─► background.js acquires (cheapest reliable signal first):
                   ├─ Shopify /products/<handle>.js  (exact available + price, free)
                   ├─ Amazon: the buy box's hidden fields in the plain HTML (amazon.js), no tab
                   ├─ fetch(url, credentials) from your IP → JSON-LD/schema.org price + availability
                   └─ open-tab fallback (real navigation) if blocked / no price
                        └─ per-store recipe (recipe.js), learned once from the recipe creator
                           (worker/) for a store the user allowed, then run locally
                 ─► storage.js: append a point ONLY on change (step series)
                 ─► notify on drop / target / restock / watched area changed
                 ─► chart.js: SVG step chart in the popup
```

## Files

| File | Role |
|---|---|
| `manifest.json` | MV3 manifest (permissions, background SW, popup, options) |
| `src/background.js` | Service worker: alarms, residential fetch, check loop, notifications |
| `src/lib/extract.js` | DOM-free JSON-LD/price extraction + block detection + hashing |
| `src/lib/capture.js` | Injected to read the live DOM (product + page/area text) at watch-creation and on tab-mode re-checks |
| `src/lib/picker.js` | Injected element picker for **+ Area** — returns a CSS selector + region text |
| `src/lib/recipe.js` | Per-store recipes: page snapshot for the recipe service, applying a recipe, local cache |
| `src/lib/report.js` | Wrong-result reports (opt-in) and error reports (on for new installs) to the developer |
| `src/lib/consent.js` | Firefox's own consent for sending data (a no-op in Chrome) |
| `scripts/build-firefox.js` | Builds the Firefox package from the same source |
| `worker/` | The recipe service (Cloudflare Worker + Workers AI, KV, D1) and report intake |
| `src/lib/storage.js` | chrome.storage wrappers + append-on-change history logic |
| `src/lib/sync.js` | Sync between computers: merges the watch list with `chrome.storage.sync` |
| `src/lib/groups.js` | Product groups: EAN checking, grouping, the cheapest store, result-link cleanup |
| `src/lib/titles.js` | Card titles: telling sibling listings apart, product names without the store, the search query |
| `src/lib/amazon.js` | Reads price and stock from an Amazon page's plain HTML, without a tab |
| `src/search.js` | Content script on Google results, registered only while a "Find in other stores" tab is open |
| `src/lib/chart.js` | Dependency-free SVG step chart |
| `src/popup.*` | Watchlist UI with inline charts |
| `src/options.*` | Settings: free recipe creator, check interval, sync, error reports, own worker (experimental) |

## Notes & limitations

- **Akamai/PerimeterX-class sites** (e.g. eprice.it) block a non-navigational `fetch`, so BuyTracker falls back to the **open-tab** path. That briefly opens an inactive background tab on each check for those watches — heavier and momentarily visible in the tab strip, but it works from your real session. Fine for non-urgent, low-frequency checks.
- **Amazon** is read without a tab. If it answers a scheduled check with a robot check, the watch shows “blocked” and is tried again at its next check; only “Check now” opens a tab then. Kindle books are laid out differently and still use the tab.
- The **area selector** is best-effort (id → stable class → nth-of-type). On sites with churning markup it may need re-creating; price-history watches don’t depend on it.
- The Shopify `.js` fast-path reports price in the store currency but **not a currency code** — the currency is taken from the page’s JSON-LD when you add the watch from an open tab (right-click on the page). Prices are assumed to be in cents (×100); zero-decimal currencies (e.g. JPY) aren’t special-cased yet.

## License

Copyright © 2026 Luca G.

- **The extension** (everything outside `worker/`): [GNU GPL v3](LICENSE) or later.
- **The recipe service** (`worker/`): [GNU AGPL v3](worker/LICENSE) or later. It runs as a network
  service, and the AGPL's extra clause covers exactly that: anyone who runs a modified copy for others to
  use has to offer them its source.
