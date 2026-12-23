# DukanDarpan

*A mirror for your shop: see where it shows up on Google Maps, who is beating it, and what to fix.*

**Live demo:** https://dukandarpan.vercel.app (open the "Demo Cafe" tab for a labeled sample category with 30 days of generated history)

## The problem

A small shop's customers search "cafe near me", "salon in Katpadi", "gym near VIT". Whoever shows up in the top few
Google Maps results gets the walk-ins, and the owner has no way to see where they stand, whether they are slipping,
or why a competitor is ahead. Rank trackers exist, but they are priced and built for agencies, not for a shop owner.

## What DukanDarpan does

It tracks a set of businesses against real Google Maps (and regular Google) results through a search data provider
([SerpApi](https://serpapi.com/) today), once a day and on demand, and turns the history into things an owner can act on:

- **Rank over time.** Every check is stored; a chart shows each business's rank, with a trend arrow and the size of the move.
- **Who is beating you.** The competitors ranked above a business, with their review counts, ratings, and how many
  reviews they gained this week (read from stored results, so it costs nothing extra).
- **Overtake alerts.** When a competitor that was behind you passes you and you are still ranked #10 or better, you get an alert naming them
  ("Kettle & Crumb just outranked you (you are now #3, they are #2)"), plus the usual alerts for a drop of 3+ places or
  falling out of the top 20. Alerts go to Telegram and show on the dashboard.
- **Share of voice.** "Google Maps: #3 | Google Search: Not ranking", with a plain-language note when you are
  strong on the map but invisible in regular Google results.
- **Competitor teardown.** Two plain sentences on what your listing is missing compared with the top 3, quoting the
  exact numbers (reviews vs their average, rating, website, claimed listing, phone, closing time, online ordering),
  and the one thing to fix first by a fixed priority. It is written by deterministic code from the search results
  already stored, so the same data always gives the same text, with no external service involved.
  Available in English and Hinglish (Roman script). It sits beside a benchmark (rating, reviews, price level) and a
  listing-health checklist. When there is nothing to compare, it falls back to built-in rule-based advice.
- **Local grid.** Your rank from a 3 x 3, 5 x 5 or 7 x 7 grid of points around the tracked area, as a heatmap you can click through: where you are strong, where you fade, and who ranks above you at each point. A scan costs one search credit per point, needs a confirmed cost, and is limited to one per business per day.
- **Any country and language.** Each tracked query has its own country and result language (India and English by default).
- **Run check now.** A button that checks the selected business immediately (with a 1-hour cooldown per business).
- **Share on WhatsApp.** A one-tap summary (rank, change, top competitor, advice) as a `wa.me` link, no backend.
- **Demo mode.** A clearly labeled sample category with 30 days of generated history, so the dashboard is full the
  moment it opens (see below).

Everything the dashboard shows comes from search responses stored in Postgres, so reading it never spends a credit.

## Telegram bot

DukanDarpan has a Telegram bot that sends rank alerts to your chat, so an owner hears about a problem without opening
the dashboard. It is send-only: it has no commands to type, it just messages you when something changes.

A message looks like this:

```
🔻 Brew & Bloom Cafe
dropped from #4 to #8 (down 4)
Query: "cafe near me" (cafe)
```

| Alert | When it is sent |
| --- | --- |
| 🔻 Rank drop | A business falls 3 or more places |
| 🚨 Fell out | A business drops out of the top 20 |
| ⚠️ Overtaken | A competitor that was behind you passes you and you are still #10 or better; the message names them |

- Alerts are sent after the daily check and after "Run check now".
- Every alert also shows on the dashboard, so the app works fully without Telegram.
- **Set it up:** create a bot with [@BotFather](https://t.me/BotFather) (`/newbot`), then put `TELEGRAM_BOT_TOKEN` and
  `TELEGRAM_CHAT_ID` in `.env.local` (see Environment variables below).
- **Try it:** `npm run test:alert` sends one real test message to your chat without touching the database.

## Data providers

All live searches go through a small provider layer (`lib/providers/`). A provider returns map results and regular
Google results in one agreed shape (documented at the top of `lib/providers/index.mjs`), so the rest of the app does not
care where the data comes from. Pick the provider with `SEARCH_PROVIDER` (default `serpapi`, the only one today). To add
another, write an adapter in `lib/providers/` and register it in `index.mjs`.

**SerpApi adapter**

| Call | Engine and key parameters | When | Cost |
| --- | --- | --- | --- |
| Map results | `engine=google_maps`, `type=search`, `q=<query>`, `ll=@lat,lng,14z` | every check | 1 credit |
| Regular results | `engine=google`, `q=<query>`, `location=<place name saved with the query>`, `gl=<country>`, `hl=<language>` | manual checks only, and only for queries saved with a place name | 1 credit |

- **Matching.** A business is matched to a result by name (accent- and punctuation-insensitive, ignoring words like
  "cafe" or "pvt"): token matching for map listings, whole-word matching in the title and link for regular results.
  Only the first 20 map results are visible, so a rank past 20 is shown as "Not in top 20".
- **Raw responses are kept** (`raw_results`, one row per engine): the Maps response on every check, and the regular-results
  (organic) response too on manual checks that run it. The Maps responses power competitor lists, review growth, overtake
  detection and the benchmark with no further credits, and "View source data" shows both in Maps / Google Search tabs.
- **Spare key.** If the first account reports it has run out of searches, an optional second key
  (`SEARCH_API_KEY_2`) is used automatically, and a key seen out is skipped for an hour. Keys never appear in logs or errors.
- **Retries.** The scheduled run retries a failed query once, with a 3-second gap between searches.

### Credit usage

| Action | Search credits |
| --- | --- |
| Daily cron (`/api/cron`) | **1 per tracked query**, maps only (about `queries x 30` a month) |
| "Run check now" | **2** (map + regular results), or **1** if the query was added with coordinates instead of a place name |
| `/api/run-now` (needs `CRON_SECRET`) | up to 2 for **every** query |
| Competitor panel, review growth, overtake alerts, benchmark, share of voice, WhatsApp text | 0 (stored data) |
| Local grid scan (confirmed in the app) | **9, 25 or 49**: one map search per grid point (3 x 3, 5 x 5 or 7 x 7), once per business per 24 hours |
| Viewing a stored local grid scan | 0 |
| Competitor teardown card | 0 (written from stored results by plain code; cached 24 hours, regenerated on a click) |
| Demo-mode data | 0 (demo queries are never searched) |

## Setup

```bash
npm install
npm run db:migrate   # applies every db/migrations/*.sql that hasn't run yet (idempotent)
npm run db:seed      # optional: the original Vellore sample businesses
npm run dev
```

Run `npm run db:migrate` **before** deploying a new version: the code reads columns that newer migrations add.

## Environment variables

Create `.env.local` in the project root (never committed, see `.gitignore`). `.env.local.example` lists every variable.

| Variable | Required for | Where to get it |
| --- | --- | --- |
| `DATABASE_URL` | everything (the app fails to even start without it) | A [Neon](https://neon.tech) Postgres connection string (`postgres://...`). Free tier is enough. |
| `SEARCH_API_KEY` | running rank checks (`npm run check`, `npm run check:all`, the cron routes, the button) | Your search provider's dashboard. For SerpApi: sign up at [serpapi.com](https://serpapi.com/), the [dashboard](https://serpapi.com/dashboard) has the key. The older name `SERPAPI_API_KEY` still works. |
| `SEARCH_API_KEY_2` (optional) | a spare key, used only when the first account runs out of searches | A second account's key, with its owner's permission. Put it in `.env.local` / your host's env settings only. |
| `SEARCH_PROVIDER` (optional) | choosing the data provider | Defaults to `serpapi`. |
| `CRON_SECRET` | protecting `/api/cron` and `/api/run-now` once deployed | Any random string you pick yourself (e.g. `openssl rand -hex 32`). Optional locally: those routes skip the auth check when it's unset. |
| `TELEGRAM_BOT_TOKEN` | alert delivery to Telegram | Message [@BotFather](https://t.me/BotFather) on Telegram, `/newbot`, follow the prompts. |
| `TELEGRAM_CHAT_ID` | alert delivery to Telegram | Message your new bot once, then open `https://api.telegram.org/bot<TOKEN>/getUpdates`; your chat id is `message.chat.id`. |

Each key is only needed by the feature it powers. **The search provider key is the only service key the app needs for its
data and analysis.** It runs without Telegram too: alerts still appear on the dashboard.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | standard Next.js dev/build/start (don't run `build` while `dev` is running: they share `.next`) |
| `npm test` | runs the offline test suite (`test/*.test.mjs`): no database, network or API keys needed |
| `npm run db:migrate` | applies pending migrations from `db/migrations/` |
| `npm run db:seed` | seeds the original Vellore sample businesses |
| `npm run db:seed:demo` / `db:unseed-demo` | adds / removes the labeled demo-mode data (see below) |
| `npm run check` | runs one rank-check for a single query, no alerts (see `scripts/run-check-cli.mjs`) |
| `npm run check:all` | runs every tracked query, same as the scheduler: evaluates and sends alerts |
| `npm run cron:daemon` | local/self-hosted fallback scheduler (use this OR Vercel Cron, not both) |
| `npm run test:alert` | sends one real Telegram message using your real credentials, without touching the database |
| `npm run query:claim -- <queryId>` | prints a one-time link that lets a browser edit or stop that search (see "Managing searches") |

## Demo mode (demo data)

A fresh database has no history, which makes a dashboard look empty. Demo mode fills a **"demo cafe"** category with
30 days of generated, clearly fictional data: a hero business ("Brew & Bloom Cafe") that climbs from about #12 to #3
but has far fewer reviews than the top three, no website and an unclaimed listing; two more tracked businesses; 19
fictional competitors; rank-drop, fell-out and overtake alerts; review growth; Share of Voice; two 5 x 5 local grid scans two weeks apart (so "Compare with" has something to show); and a pre-filled
competitor teardown. The dashboard opens on the Demo tab, and everything generated is labeled "Demo data".

```bash
npm run db:migrate                       # applies every migration, including the ones that add columns demo data uses
npm run db:seed:demo -- --dry-run        # preview only: prints a summary, needs no database
npm run db:seed:demo                     # replace any earlier demo data and insert fresh
npm run db:unseed-demo                   # remove the demo data (real data is never touched)
```

- **Safe by design:** demo queries are skipped by the cron and by "Run check now" (a live check on sample data is
  refused with a message), so they never cost a search credit. The seed makes no search calls and sends no Telegram messages.
- The seed pre-fills the hero's competitor teardown from the generated results (no external call, no credit), so the
  card opens with a real sentence: about 14 growing to 30 reviews against a top-3 average in the hundreds, no website,
  an unclaimed listing.
- **Timestamps are relative to when you run the seed** (newest check = now). Re-run `npm run db:seed:demo` before a demo
  to refresh the dates, and **re-run it after any migration that adds columns** so the demo rows carry the new fields.
  It first deletes the previous demo data, so it is safe to repeat.
- The generator is deterministic (`lib/demo-data.mjs`), so the story is the same every time. To try it without touching
  your main database, point `DATABASE_URL` at a [Neon branch](https://neon.tech/docs/introduction/branching).

## Protections

- `/api/cron` and `/api/run-now` require `Authorization: Bearer <CRON_SECRET>` when it is set.
- "Run check now" (`POST /api/businesses/:id/check`) needs no secret in the browser: a business can't be re-checked
  within an hour, only one check per query runs at a time, and demo data is refused.
- The competitor teardown is cached for 24 hours and only regenerated on an explicit click.
- A local grid scan (`POST /api/businesses/:id/geo-scan`) only runs when the request confirms its exact cost, at most once per
  business per 24 hours, and never for demo data.
- Adding queries (`POST /api/queries`) has no login, by choice. Each query that is added is searched by the daily cron
  (1 credit a day), so that is where the monthly credit budget goes.
- Editing or stopping a search needs its owner key (see below). Without it the API answers 403.

## Managing searches

There is no login, so changing a search is tied to the browser that added it instead:

- When you add a search, the server makes a random **owner key**, stores only its SHA-256 hash, and sends the key back
  once. Your browser keeps it (localStorage), and that browser then shows **Edit** and **Stop tracking** for the search.
- **Edit** changes the business name, the search text, the place, the country and the language. The place is only looked
  up again when it changed.
- **Stop tracking** hides the search from the dashboard and stops it being searched (the daily check, "Run check now"
  and local grid scans all skip it, so it costs nothing). Nothing is deleted, and an **Undo** shows for 10 seconds.
  It also drops out of the homepage's "searches tracked" and "shops watched" numbers (checks already stored still count).
- **Resume** brings a stopped search back. The browser that holds its key sees a quiet **Stopped searches** list under
  "Add a search", with Resume next to each; adding the same search text again there offers Resume too. The server only
  returns a stopped search's details for a key that checks out, so other browsers see nothing.
- Every change is checked on the server with a constant-time compare. The app sends keys in a request header or body,
  never in a URL, and never logs them. Demo searches can't be edited or stopped. Adding a search with text that
  already exists doesn't change it.

Searches added before this (or in another browser) have no key in your browser. To manage one, claim it:

```bash
npm run query:claim -- 4                             # 4 is the search id (GET /api/queries lists them)
npm run query:claim -- 4 --base https://your-site    # when the dashboard isn't at the default address
```

It prints a link like `/dashboard#claim=<key>&query=4`. The id and `--base` can come in either order. Open it once in the browser that should manage the search: the
key is saved there and removed from the address bar. Claiming again makes a new key, and the old one stops working.
The key travels after `#`, which browsers never send to a server, so it can't end up in an access log. Use the link
as printed: a `?claim=` link also works, but the key would then reach the server's request log.

## Deploying

Deployed on Vercel at https://dukandarpan.vercel.app, with Neon Postgres as the database.

`vercel.json` has a daily cron entry hitting `/api/cron`. Set the same environment variables above in your Vercel
project settings, run `npm run db:migrate` against the production database, and either rely on Vercel Cron or run
`npm run cron:daemon` yourself, not both (see the comment in `scripts/cron-daemon.mjs`).

## Team

Built by Akshit Gupta ([@akshitgupta0901](https://github.com/akshitgupta0901)) and Shivansh Verma.

## AI tools used

We used Claude (through Claude Code) as a coding assistant while building this project.
