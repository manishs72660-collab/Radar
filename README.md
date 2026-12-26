<div align="center">

# 📡 Radar

### Uptime & performance monitoring for web apps and APIs

Tracks response times, detects cold starts on free-tier hosts, opens incidents on downtime, sends Telegram alerts, and updates the dashboard live.

[![CI](https://github.com/manishs72660-collab/Radar/actions/workflows/ci.yml/badge.svg)](https://github.com/manishs72660-collab/Radar/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![License](https://img.shields.io/badge/License-ISC-blue?style=for-the-badge)

[Features](#-features) · [Performance](#-performance) · [Quick Start](#-quick-start) · [Docker](#-run-with-docker) · [Testing](#-testing--ci) · [Architecture](#-architecture) · [Design Decisions](#-design-decisions)

</div>

---

## ✨ Features

| | Feature | Description |
|---|---|---|
| 🟢 | **Uptime monitoring** | HTTP/HTTPS checks with per-phase timing: DNS, TCP, TLS, TTFB, download |
| 🥶 | **Cold start detection** | Learns each site's normal TTFB and flags slow wake-ups after idle |
| 😴 | **Sleep schedule** | Keeps your app awake only during hours people use it, saving hours on hosts that bill by running time |
| 🚨 | **Incident tracking** | Opens an incident after 3 failed checks, resolves on recovery, sends a Telegram alert |
| 📈 | **Long-range history** | 90-day charts built from hourly rollups, not raw checks |
| 🌐 | **Public status page** | Shareable URL, no login needed |
| 🔴 | **Live dashboard** | Server-Sent Events fed by Redis Pub/Sub, with auto-reconnect and polling fallback |
| ⚙️ | **Multiple workers** | Run several workers without duplicate incidents or lost failure counts |
| 🛡️ | **Safety-gated cleanup** | Raw checks are deleted only after their rollup is built |

---

## ⚡ Performance

### Dashboard aggregation

About 28,800 checks across 20 monitors, 20 runs each, local Docker, identical output verified:

| Metric | Load all checks in Node | MongoDB aggregation | Change |
|:---|---:|---:|:---:|
| **p50** | 256 ms | 108 ms | 🟢 **-58%** |
| **p95** | 297 ms | 147 ms | 🟢 **-50%** |
| **Node CPU per request** | 405 ms | 70 ms | 🟢 **-83%** |

Results depend on hardware. Reproduce with:

```bash
cd backend
docker compose run --rm api node src/scripts/bench-dashboard.js
```

### API under load

An earlier optimization round, measured under k6 load (5 VUs, 60s, median of 3 runs):

| Metric | Baseline | After | Change |
|:---|---:|---:|:---:|
| **p50** | 639 ms | 192 ms | 🟢 **-70%** |
| **p95** | 920 ms | 481 ms | 🟢 **-48%** |
| **RPS** | 2.68 | 3.60 | 🟢 **+34%** |

**How the k6 numbers were achieved**

- 🗂️ Compound index `{ monitorId, checkedAt }` on the `checks` collection
- ♻️ 20-second stale-while-revalidate cache on the dashboard
- 🔁 Single-flight request coalescing to prevent cache stampede

> 📖 Full journey and methodology: [`BENCHMARKS.md`](BENCHMARKS.md)

---

## 🧰 Tech Stack

| Layer | Technologies |
|:---|:---|
| **Backend** | Node.js, Express 5, Mongoose 9, BullMQ 6, ioredis 6 |
| **Frontend** | React 18, Vite 5, Recharts |
| **Data** | MongoDB, Redis |
| **Real-time** | Server-Sent Events, Redis Pub/Sub |
| **Auth** | JWT (httpOnly cookie + Bearer), bcrypt |
| **Alerts** | Telegram Bot API |
| **Load testing** | k6 |
| **Testing** | Jest, Supertest, mongodb-memory-server |
| **DevOps** | Docker, Docker Compose, GitHub Actions |

---

## 🚀 Quick Start

### Requirements

- **Node.js** 20+
- **MongoDB** (local or Atlas free tier)
- **Redis** (local or Upstash free tier)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # then edit MONGO_URL, REDIS_URL, JWT_SECRET
npm run dev                 # http://localhost:5000
```

Optional, in a second terminal, start the worker:

```bash
cd backend
npm run worker
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env        # set VITE_API_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

### 3. Try it

Register a user in the browser, add a monitor, and checks start flowing. 🎉

---

## 🐳 Run with Docker

Runs the API, worker, MongoDB and Redis together. Needs Docker Desktop.

```bash
cd backend
cp .env.example .env        # set JWT_SECRET
docker compose up --build
```

API: `http://localhost:5000` (health check: `/health`)

| File | Database and queue |
|---|---|
| `docker-compose.yml` | Local MongoDB and Redis containers |
| `docker-compose.cloud.yml` | `MONGO_URL` and `REDIS_URL` from `.env` (Atlas, Upstash) |

For cloud services: `docker compose -f docker-compose.cloud.yml up --build`

### Run several workers

```bash
docker compose up -d --build --scale worker=3
docker compose logs -f worker
```

**Upgrading an existing database:** only one `OPEN` incident per monitor is allowed. Check for old duplicates first with `node src/scripts/fix-duplicate-incidents.js` (add `--apply` to fix).

> ⚠️ If a deployed Radar uses the same database and Redis, a second worker will share its queue. Use the local setup for development.

---

## 🧪 Testing & CI

```bash
cd backend
npm ci
npm test                    # unit + integration tests
npm run test:coverage       # with coverage report
```

40 tests cover rate limiting, rollups, sleep schedules, SSRF protection, scheduler sync, auth, monitor CRUD, access control, parallel incident handling, dashboard aggregation and live event delivery. No real MongoDB or Redis is needed; the first run downloads a MongoDB binary.

GitHub Actions runs on every push to `main` and on pull requests: backend tests, frontend build and Docker image build.

---

## 🔐 Environment Variables

**Minimum required** in `backend/.env`:

```env
MONGO_URL=mongodb+srv://...
REDIS_URL=redis://localhost:6379
JWT_SECRET=<32+ random characters>
```

**Optional:**

```env
TELEGRAM_BOT_TOKEN=    # for alerts
CLIENT_URL=            # CORS allowlist (comma-separated)
RATE_LIMIT_DISABLED=false
AUTO_CLEANUP=false
```

**Frontend** `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

> Full list in `backend/.env.example` and `frontend/.env.example`.

---

## 📜 Scripts

<details open>
<summary><b>Backend</b></summary>

| Command | What it does |
|:---|:---|
| `npm run dev` | API with nodemon |
| `npm run worker` | BullMQ worker |
| `npm start` | API + worker in one process (production) |
| `npm run seed` | Insert test data |
| `npm run seed:clean` | Remove test data |
| `npm run rollup` | Manually run hourly rollups |
| `npm run cleanup` | Dry-run cleanup (add `--apply` to delete) |
| `npm run backup` | Full backup to `backups/<timestamp>/` |
| `npm run restore` | Restore from backup |
| `npm run db:stats` | Database stats |
| `npm test` | Unit and integration tests |
| `npm run test:coverage` | Tests with coverage report |

</details>

<details open>
<summary><b>Frontend</b></summary>

| Command | What it does |
|:---|:---|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |

</details>

---

## 🌱 Seed Data

For local development and load testing, `npm run seed` inserts **3 fake monitors** (`SEED Portfolio`, `SEED Free-tier API`, `SEED Blog`) with **~12,000 historical checks** across 14 days. URLs use `example.com`, so no real HTTP requests are sent.

```bash
cd backend
npm run seed -- --days=14 --interval=5    # 14 days, every 5 minutes
npm run seed:clean                        # remove all SEED data
```

> ⚠️ Seeded monitors are created **paused**: the worker will not touch them and no alerts fire. Use a test account, not your main account.

---

## 🔥 Load Testing

1. Install k6: https://k6.io/docs/get-started/installation/
2. Seed test data and run the backend with `RATE_LIMIT_DISABLED=true`
3. Run a test:

```powershell
cd load-tests
$env:BASE_URL="http://localhost:5000"
$env:EMAIL="test@example.com"
$env:PASSWORD="test-password"
$env:VUS="5"
$env:DURATION="60s"

k6 run --out json=results/dashboard-run.json k6/dashboard.js
```

Scripts and methodology live in [`load-tests/`](load-tests/).

---

## 🏗️ Architecture

```mermaid
flowchart TD
    B["🖥️ Browser<br/>React + Vite"] -->|"REST, JWT"| A["⚙️ Express API :5000"]
    A -->|"SSE /api/events/stream"| B

    A --> M[("🍃 MongoDB<br/>User, Monitor, Check,<br/>Rollup, Incident, StatusPage")]
    A --> RD[("🔴 Redis<br/>BullMQ, Pub/Sub,<br/>rate limits")]

    RD -->|"check jobs"| W["🛠️ Workers (BullMQ)"]
    W -->|"publish radar:updates"| RD
    RD -->|"subscribe"| A
    W --> M
```

| Route | Purpose |
|:---|:---|
| `/api/auth` | Register, login, me |
| `/api/monitors` | CRUD, check now, stats, series, heatmap |
| `/api/dashboard` | Summary (cached), incidents |
| `/api/events/stream` | Live updates (SSE) |
| `/api/alerts` | Telegram settings |
| `/api/status-page` | Your status page |
| `/api/public` | Public status by slug |

**Worker pipeline**

```text
per-check:  schedule gate → HTTP → cold-start → save → incident → publish → alert
per-hour:   rollup aggregation → optional cleanup
```

> In production (`npm start`), API and worker run in **one process**. In development, run them separately (`npm run dev` + `npm run worker`).

---

## 🧠 Design Decisions

<details>
<summary><b>📊 Rollups store sums and counts, not averages</b></summary>

<br>

Averaging pre-computed averages is wrong when buckets have different sizes. Cards store `rtSum` and `total`; averages are computed at query time.

</details>

<details>
<summary><b>🧹 Cleanup never deletes a check whose rollup is missing</b></summary>

<br>

Dry-run and apply share the same per-hour traversal. A gate blocks deletion unless `raw_count <= rollup_total`.

</details>

<details>
<summary><b>⏰ Sleep schedule reads from the database, not the scheduler</b></summary>

<br>

BullMQ schedulers stay on a fixed interval; the worker re-checks per job. A schedule change takes effect immediately.

</details>

<details>
<summary><b>🛡️ SSRF defense is two-phase</b></summary>

<br>

URL validation at submission **plus** a custom lookup at connect time, so DNS rebinding between the two checks is blocked.

</details>

<details>
<summary><b>🔒 The database enforces one open incident</b></summary>

<br>

"Find, then create" leaves a gap in which two workers can both create an incident. A partial unique index closes it, failure counts use atomic `$inc`, and only the worker that opens or resolves an incident sends the alert.

</details>

<details>
<summary><b>📡 SSE instead of WebSockets</b></summary>

<br>

Updates flow one way, from server to browser, so SSE over plain HTTP is enough. The client reads the stream with `fetch` to send the `Authorization` header, reloads at most once every 10s for routine checks, reloads immediately on a status change, and polls if the stream drops.

</details>

<details>
<summary><b>⚡ Cache is in-memory, invalidated through Pub/Sub</b></summary>

<br>

20s TTL, stale-while-revalidate and single-flight. Each new check clears that user's cache in the API process, and a version number stops an in-flight computation from writing old data back.

</details>

<details>
<summary><b>🧮 Dashboard math runs inside MongoDB</b></summary>

<br>

An aggregation groups checks into 10-minute buckets per monitor, and only the last 40 checks of each monitor are fetched for the charts. Node no longer loads the full 24 hours.

</details>

---

## ⚠️ Known Limitations

- MongoDB Atlas M0 shows **±30% run-to-run variance**. Benchmarks use 3-run medians.
- Cache effectiveness depends on traffic shape: 5 shared VUs hit ~99%, single-user polling hits ~25%.
- Line coverage is about 44%; the worker and check engine are not tested yet.
- Failed Telegram alerts are not retried yet.
- Checks run from a single location.
- Every check publishes one extra Redis command, which counts towards hosted Redis quotas such as Upstash.

---

## 📄 License

Released under the [ISC License](https://opensource.org/licenses/ISC).

<div align="center">

⭐ If you find Radar useful, consider giving it a star!

</div>