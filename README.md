# ShuttleRank — BWF Live Rankings

A live dashboard for Badminton World Federation (BWF) rankings across all five
disciplines — Men's Singles, Women's Singles, Men's Doubles, Women's Doubles and
Mixed Doubles. It combines the official published rankings with a projection of
the current tournament week, so you can see where players are likely to move
before the next BWF update.

## Features

- **Three ranking modes**
  - `live` — projected standings for the current week, applying in-progress
    results on top of the latest official rankings.
  - `world` — the latest official BWF world rankings.
  - `race` — the race to the BWF World Tour Finals.
- **BWF v6 points model** — 52-week, best-10-tournament calculation including
  the mandatory 10th/11th-best floors and the current BWF points table.
- **Current-week tournaments** — which events are being played, their level and
  how many matches have been processed.
- **Search, country filter, active-player filter, sorting and pagination** —
  all handled server-side.
- **Player dossier** — form, ranking history, peak rank, recent results and
  AI-generated notes for the selected player.
- **Head-to-head comparison** — side-by-side record and AI-generated analysis
  for any two players in a discipline.
- **Watchlist** — pin players across disciplines; persisted in `localStorage`.
- Responsive, keyboard-friendly UI with a light editorial theme.

## Tech stack

| Layer     | Technology                                              |
| --------- | ------------------------------------------------------- |
| Frontend  | React 19, TypeScript, Tailwind CSS 4, Motion, Lucide     |
| Backend   | Node.js, Express 4, Vite (dev middleware / prod build)  |
| AI        | Google Gemini via `@google/genai`                        |
| Tooling   | Vite 8, tsx, TypeScript, Bun or npm                     |

The Express server doubles as the API and the SPA host: in development it mounts
Vite as middleware, and in production it serves the static `dist/` build.

## Getting started

### Prerequisites

- **Node.js 22.18+** (or 24 LTS) — the server runs TypeScript directly via
  Node's built-in type stripping. Bun 1.2+ also works.
- A **Gemini API key** for the AI-assisted player dossier and head-to-head
  analysis. The rankings themselves work without it.

### Install and run

```bash
git clone git@github.com:hengsin/bwf_live_ranking.git
cd bwf_live_ranking

# npm install  (or: bun install)
npm install

cp .env.example .env
# edit .env and set GEMINI_API_KEY

npm run dev
```

Open <http://localhost:3000>.

### Production build

```bash
npm run build
NODE_ENV=production npm start
```

The server listens on `0.0.0.0:$PORT` (default `3000`).

## Environment variables

| Variable         | Required | Description                                                        |
| ---------------- | -------- | ------------------------------------------------------------------ |
| `GEMINI_API_KEY` | For AI   | API key used for player dossiers and head-to-head analysis.        |
| `PORT`           | No       | HTTP port, default `3000`.                                          |
| `APP_URL`        | No       | Public URL of the deployment, used for self-referential links.     |
| `NODE_ENV`       | No       | Set to `production` to serve the built SPA instead of Vite dev.    |
| `DISABLE_HMR`    | No       | Set to `true` to disable Vite HMR and file watching.               |

`.env` files are git-ignored; only `.env.example` is tracked.

## API

| Method | Endpoint                      | Description                                                                 |
| ------ | ----------------------------- | --------------------------------------------------------------------------- |
| `GET`  | `/api/rankings`               | Paginated rankings. Query: `discipline` (`MS`/`WS`/`MD`/`WD`/`XD`), `mode` (`live`/`world`/`race`), `page`, `pageSize`, `search`, `country`, `onlyActive`, `sortBy`, `sortDir`, `refresh`. |
| `GET`  | `/api/tournaments/current-week` | Tournaments in the current week, points table and data-source metadata. Add `refresh=true` to bypass the cache. |
| `POST` | `/api/player-profile`         | Player dossier. Body: `{ name, discipline, countryCode?, countryName? }`.   |
| `POST` | `/api/compare`                | Head-to-head analysis. Body: `{ playerA, playerB, discipline }`.            |

Responses are cached in memory (15 minutes for rankings and tournament data,
30 minutes for dossiers and comparisons); pass `refresh=true` on the GET
endpoints to force an upstream fetch.

## Project structure

```text
.
├── server.ts              # Express API, upstream data fetching, Gemini calls
├── bwfLiveEngine.ts       # BWF v6 points model, live-week dataset and projection
├── index.html             # Vite entry HTML
├── vite.config.ts         # Vite plugins, aliases and build config
├── src/
│   ├── App.tsx            # Application shell and data orchestration
│   ├── components/        # Sidebar, TopBar, rankings table, dossier, H2H, watchlist
│   ├── types/rankings.ts  # Shared API/UI types
│   ├── utils/countries.ts # Country code/name/flag helpers
│   ├── assets/images/     # Bundled imagery
│   └── index.css          # Tailwind entry and theme
├── metadata.json          # App metadata
└── .env.example           # Environment template
```

## Data sources

Rankings and tournament data are fetched server-side from public sources such as
the BWF tournament calendar and ranking pages, Badonavi ranking pages, and
Wikipedia/Wikidata. All fetched data is cached in memory to keep upstream
requests reasonable. This project is not affiliated with or endorsed by the BWF;
rankings are unofficial and provided for informational purposes only.

## Scripts

| Script            | Description                                  |
| ----------------- | -------------------------------------------- |
| `npm run dev`     | Start the Express server with Vite HMR.      |
| `npm run build`   | Build the client bundle into `dist/`.        |
| `npm start`       | Run the server (serve `dist/` in production).|
| `npm run preview` | Preview the Vite production build.           |
| `npm run lint`    | Type-check with `tsc --noEmit`.              |
| `npm run clean`   | Remove `dist/` and generated server output.  |

## License

This project is licensed under the **GNU General Public License v2.0**. See
[LICENSE](LICENSE) for the full text.

```text
Copyright (C) 2026 hengsin

This program is free software; you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation; version 2 of the License.
```
