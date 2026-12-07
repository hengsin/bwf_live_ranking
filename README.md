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
  biographies for both singles players and doubles partnerships.
- **Head-to-head comparison** — side-by-side ranking and 2026 season comparison
  for any two players in a discipline.
- **Watchlist** — pin players across disciplines; persisted in `localStorage`.
- Responsive, keyboard-friendly UI with a light editorial theme.

## Tech stack

| Layer     | Technology                                              |
| --------- | ------------------------------------------------------- |
| Frontend  | React 19, TypeScript, Tailwind CSS 4, Motion, Lucide     |
| Backend   | Node.js, Express 4, Vite (dev middleware / prod build)  |
| Tooling   | Vite 8, tsx, TypeScript, Bun or npm                     |

The Express server doubles as the API and the SPA host: in development it mounts
Vite as middleware, and in production it serves the static `dist/` build.

## Getting started

### Prerequisites

- **Node.js 22.18+** (or 24 LTS) — the server runs TypeScript directly via
  Node's built-in type stripping. Bun 1.2+ also works.

### Clone and install

```bash
git clone git@github.com:hengsin/bwf_live_ranking.git
cd bwf_live_ranking

npm install        # or: bun install
```

### Configure (optional)

```bash
cp .env.example .env
```

### Run in development

The dev server mounts Vite in middleware mode, so the API and the UI are served
from a single port with hot module replacement.

```bash
npm run dev        # or: bun run dev
```

Open <http://localhost:3000> (in local development the server binds to `localhost` by default; pass `HOST=0.0.0.0` to expose it on your network). To use another port:

```bash
PORT=8080 npm run dev
```

### Build and run in production

```bash
# optional: type-check before building
npm run lint

# build the client bundle into dist/
npm run build

# serve the built SPA and API
NODE_ENV=production PORT=3000 npm start
```

With Bun, the equivalent production start is:

```bash
NODE_ENV=production PORT=3000 bun server.ts
```

The server listens on `0.0.0.0:$PORT` (default `3000`). If `dist/` is missing,
the production server responds with `404 Build output not found. Run npm run
build first.`

### Clean build output

```bash
npm run clean      # removes dist/ and any generated server output
```

## Environment variables

| Variable      | Required | Description                                                     |
| ------------- | -------- | --------------------------------------------------------------- |
| `PORT`        | No       | HTTP port, default `3000`.                                      |
| `HOST`        | No       | Bind host; defaults to `localhost` in local dev and `0.0.0.0` in production. |
| `APP_URL`     | No       | Public URL of the deployment, used for self-referential links.  |
| `NODE_ENV`    | No       | Set to `production` to serve the built SPA instead of Vite dev. |
| `DISABLE_HMR` | No       | Set to `true` to disable Vite HMR and file watching.            |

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
├── server.ts              # Express API and upstream data fetching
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
requests reasonable. Rankings are unofficial and provided for informational
purposes only.

## Scripts

| Script                      | Description                                                                   |
| --------------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`               | Start the Express server with Vite HMR.                                       |
| `npm run build`             | Build the web client bundle into `dist/`.                                     |
| `npm start`                 | Run the server (serve `dist/` in production).                                 |
| `npm run preview`           | Preview the Vite production build.                                            |
| `npm run dev:desktop`       | Build embedded server and launch the Electron desktop app locally.            |
| `npm run build:desktop:linux` | Package standalone Linux desktop builds (`AppImage`, `tar.gz`) in `release/desktop/`. |
| `npm run build:desktop:win` | Package standalone Windows desktop builds (`nsis`, `zip`) in `release/desktop/`. |
| `npm run build:desktop:mac` | Package standalone macOS arm64 disk image (`dmg`) in `release/desktop/`.      |
| `npm run build:desktop:mac:zip` | Package standalone macOS arm64 archive (`zip`) in `release/desktop/`.     |
| `npm run build:extension`   | Build unpacked Chrome Extension (Manifest V3) into `dist-extension/`.         |
| `npm run build:extension:zip` | Build and zip Chrome Extension into `release/extension/shuttlerank-chrome-extension-<version>.zip`. |
| `npm run build:android:sync` | Build web assets and generate/sync the Capacitor Android project in `android/`. |
| `npm run build:android:apk` | Build debug Android APK into `release/android/`.                              |
| `npm run build:android:apk:release` | Build release Android APK into `release/android/`.                    |
| `npm run build:android:aab` | Build release Android App Bundle (`.aab`) into `release/android/`.            |
| `npm run lint`              | Type-check with `tsc --noEmit`.                                               |
| `npm run clean`             | Remove `dist/`, `dist-desktop/`, `dist-extension/`, and `release/`.           |

## Optional Desktop & Chrome Extension Builds

### Standalone Desktop (Electron)

The desktop target bundles the web UI (`dist/`) and an embedded local Express server (`dist-desktop/server.cjs`) into a self-contained Electron application:

```bash
npm run build:desktop:linux    # Linux x64 (AppImage + tar.gz)
npm run build:desktop:win      # Windows x64 (NSIS installer + zip)
npm run build:desktop:mac      # macOS arm64 (DMG)
npm run build:desktop:mac:zip  # macOS arm64 (ZIP)
```

Artifacts are written to `release/desktop/`. Note that building a macOS `.dmg` requires running on macOS (`hdiutil`), while `build:desktop:mac:zip` produces the macOS arm64 `.zip` archive directly.

The desktop app also checks GitHub Releases (`hengsin/bwf_live_ranking`) in the background and shows a dismissible update banner when a newer version is available.

### Chrome Extension (Manifest V3)

The Chrome extension target runs the full BWF Live Rankings engine directly inside its Manifest V3 background service worker (no separate backend server required). Clicking the toolbar icon opens ShuttleRank in a full browser tab (or focuses the existing tab if already open):

```bash
npm run build:extension        # Unpacked extension -> dist-extension/
npm run build:extension:zip    # Packaged ZIP -> release/extension/shuttlerank-chrome-extension-<version>.zip
```

To test unpacked in Chrome, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist-extension/`.

### Android (Capacitor)

The Android target wraps the web UI with [Capacitor](https://capacitorjs.com/) and runs the full BWF Live Rankings engine directly on-device via `CapacitorHttp` (no external backend server required):

```bash
npm run build:android:sync          # Build dist/ and scaffold/sync android/ (for Android Studio)
npm run build:android:apk           # Debug APK -> release/android/shuttlerank-bwf-live-<version>-android-debug.apk
npm run build:android:apk:release   # Release APK -> release/android/shuttlerank-bwf-live-<version>-android-release.apk
npm run build:android:aab           # Play Store AAB -> release/android/shuttlerank-bwf-live-<version>-android.aab
```

Compiling `.apk`/`.aab` packages locally requires **JDK 21** (required by Capacitor 8) and the **Android SDK** (`ANDROID_HOME` set, or Android Studio installed). To test in an emulator or on a device without setting up a release keystore, use `npm run build:android:apk` (automatically signed with the Android debug certificate).

To sign `build:android:apk:release` / `build:android:aab`, create a keystore (`keytool -genkeypair -v -keystore shuttlerank-release.keystore -alias shuttlerank -keyalg RSA -keysize 2048 -validity 10000`) and either add a gitignored `android-signing.properties` file in the repo root (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) or export `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. To open and sign in Android Studio instead, run `npx cap open android`.

## Disclaimer

This is an independent, unofficial fan project and is not affiliated with, endorsed, or sponsored by the Badminton World Federation (BWF).

## License

This project is licensed under the **GNU General Public License v2.0**. See
[LICENSE](LICENSE) for the full text.

```text
Copyright (C) 2026 hengsin

This program is free software; you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation; version 2 of the License.
```
