# RiftGuide

A League of Legends build-planning prototype built with React and TypeScript.
Choose a champion, role, and matchup to compare item choices. The recommendation
logic scores damage, healing, shields, and other enemy-team threats, then explains
why an item fits the selected game state.

[Open the static demo](https://bjnorwalk.github.io/riftguide/).
Champion and item planning runs in the browser. Account features use the server
proxy described below (local Node proxy or Vercel Serverless Function).

## Run locally

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open [localhost:5174](http://127.0.0.1:5174). The app combines local profiles and
guides with Riot Data Dragon. A network connection is needed for uncached static
data. Selections can be shared through the URL, including a cleared enemy team,
and saved plans use localStorage. Links without an `enemies` parameter keep the
default team; `enemies=` represents an explicitly empty team.

## Optional account features (local dev)

Copy `.env.example` to `.env` and add your Riot API key. Start the proxy in a second
terminal:

```sh
npm run api
```

Vite forwards `/api` requests to port 8787. Match history, timelines, and ladder
sampling need this server and a valid key. The key stays on the server. Cached
account and match data are not included in the repository.

## Deploy on Vercel (with live Riot API proxy)

RiftGuide includes a Vercel configuration (`vercel.json`) and serverless function
entrypoint (`api/riot.mjs`) backed by `server/riotProxyCore.mjs`:

1. Import the repository in Vercel (Vite framework preset, build command `npm run build`, output directory `dist`).
2. Add `RIOT_API_KEY` in **Vercel Project Settings -> Environment Variables** (server-side only; never prefixed with `VITE_`).
3. Optionally configure `RIOT_REGIONAL_ROUTING` (default `americas`), `RIOT_PLATFORM_ROUTING` (default `na1`), or an explicit `RIOT_ALLOWED_ORIGINS` list.

`vercel.json` rewrites `/api/health` and `/api/riot/*` to `/api/riot` so live
Riot account lookups, match histories, leaderboards, and high-elo build sampling
work out of the box as soon as `RIOT_API_KEY` is configured. When `RIOT_API_KEY`
is unset, `/api/health` reports `configured: false` and live Riot endpoints
return HTTP `503` JSON cleanly while static build planning remains fully usable.

## Checks

```sh
npm run check
```

This runs the tests and production build, and also runs in GitHub Actions.

The build runs TypeScript before bundling the frontend (with Vite manual chunk
splitting for React vendor code, source-checked build tables, and mode guides).
Tests cover champion data, recommendation behavior, Riot ID parsing, shared
build URL round trips, and Riot API proxy validation/caching/CORS behavior.
There is no separate lint script.

## Architecture

| Location                                    | Responsibility                                                                |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/main.tsx`, `src/App.tsx`               | Thin React entrypoint and top-level layout / state coordination               |
| `src/components/`                           | Modular UI sections (hero, setup, guide, matchups, items, tier list, player analytics, tools, quick guide, esports, lore) |
| `src/utils/`                                | Formatting, item stats/summaries, setup helpers, quick-guide builder, player analytics, source-review utilities |
| `src/recommender.ts`                        | Item scoring and recommendation explanations                                  |
| `src/data/`                                 | Profiles, guides, matchup data, mode guides, and source-checked references    |
| `src/dataDragon.ts`                         | Riot Data Dragon static data client                                           |
| `src/urlState.ts`, `src/storage.ts`         | Shared URL selections and localStorage saved plans                            |
| `src/riotApi.ts`, `src/riotId.ts`           | Browser client for `/api/riot/*` and Riot ID helpers                          |
| `server/riotProxyCore.mjs`                  | Shared Riot API client, routing, input/region validation, CORS, rate limiting, and in-memory TTL cache |
| `server/riotApi.mjs`                        | Local Node HTTP entrypoint (`npm run api`) delegating to `riotProxyCore.mjs`  |
| `api/riot.mjs`, `vercel.json`               | Vercel Serverless Function entrypoint and `/api/*` rewrites                   |

## Limits

Some tier, win-rate, confidence, and guide values are seeded or estimated.
Source-checked profiles are distinguished from profiles calculated from champion
and role tags. These values are not a comprehensive live statistical sample.

The manual Pages workflow deploys only the static frontend. Riot account features
require either the Vercel serverless deployment (`RIOT_API_KEY` configured) or a
separately hosted proxy.

League of Legends and related content belong to Riot Games. This project is not
endorsed by Riot Games. Data references are kept in `src/data/`.
