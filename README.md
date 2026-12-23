# NED Road Monitoring — Web dashboard

React + **[Leaflet](https://leafletjs.com/)** + **[OpenStreetMap](https://www.openstreetmap.org/)** tiles. No Google API key. Parses export files **entirely in the browser** (good for Vercel static hosting).

## Local dev

```bash
cd dashboard
npm install
npm run dev
```

Open http://localhost:5173 — upload a `.jsonl` or `.csv` from the Android app.

## Deploy (GitHub Pages — automated)

Pushes to `main` run `.github/workflows/deploy-dashboard.yml` and publish the dashboard to **GitHub Pages** (free). Enable once in the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Live URL: `https://<your-github-user>.github.io/<repo-name>/`

## Deploy on Vercel (Hobby)

This app is a **static Vite build** (no server, no secrets). Fits the Vercel Hobby plan.

### Option A — Dashboard as project root

1. Push the repo to GitHub.
2. [Vercel](https://vercel.com) → **Add New Project** → import the repo.
3. Set **Root Directory** to `dashboard` (or `NEDRoadMonitoring/dashboard` if the repo root is `NED Road Monitoring`).
4. Framework: **Vite** (auto-detected). Build: `npm run build`, output: `dist`.
5. Deploy. No environment variables required.

`vercel.json` in this folder sets build output and SPA rewrites.

### Option B — CLI

```bash
cd dashboard
npm i -g vercel
vercel
```

Follow prompts; use `dashboard` as the directory when asked.

## Data

Upload exports from the mobile app (**History → View JSONL** / share file). Format: one row per `timeMs` with GPS and sensor arrays (see main project README).

## Build

```bash
npm run build
```

Static files in `dist/`.

## Map tiles

Default: OpenStreetMap standard tiles. Respect [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) for production traffic; for heavy use, point `SessionMap.tsx` at your own tile server or a provider such as OpenTopoMap.