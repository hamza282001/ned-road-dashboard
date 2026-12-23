# Deploy dashboard to Vercel (Hobby)

GitHub owner: **hamza282001**

## Recommended: deploy from the dashboard-only repo (public)

If import of the full monorepo fails (“Preparing Git Repository… unexpected error”), use this repo instead (no **Root Directory** setting):

**https://github.com/hamza282001/ned-road-dashboard**

[Import on Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhamza282001%2Fned-road-dashboard&project-name=ned-road-dashboard)

Full app + Android code stays in: **https://github.com/hamza282001/ned-road-monitoring**

## Monorepo import (optional)

Repo: **https://github.com/hamza282001/ned-road-monitoring** — set **Root Directory** = `dashboard`.

## Important (fixes “Deployment Blocked”)

Vercel Hobby **private repos** only auto-deploy when:

1. You are logged into Vercel with the **same GitHub account** that owns the repo (`hamza282001`).
2. Git commit **author** matches that GitHub user (not a second account like `stemtalentsearchdev-dot`).

If you already imported the project on another Vercel account (`stemtalentsearch…`), **delete that project** or ignore it. Create a **new** project while logged in as **hamza282001**.

## One-click import (hamza282001)

1. Log out of Vercel or switch to **hamza282001** (Vercel → Account → linked GitHub = hamza282001).
2. Open: [Import on Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhamza282001%2Fned-road-monitoring&project-name=ned-road-dashboard&root-directory=dashboard)
3. **Root Directory** = `dashboard`
4. No environment variables → **Deploy**

After deploy, the site shows **demo GPS/sensor data** on the map; upload a real JSONL export to replace it.

## CLI (hamza282001)

```bash
cd dashboard
vercel login   # choose hamza282001
vercel --prod
```

## Optional: public repo

If you still hit Hobby collaboration errors on a private repo, make the repo **public** on GitHub (Settings → Danger zone → Change visibility), then redeploy.