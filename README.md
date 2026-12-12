# AWS Route 53 Clone

A Route 53 console-inspired DNS management application built with Next.js, TypeScript, FastAPI, SQLAlchemy, and SQLite. It provides persistent hosted-zone and DNS-record workflows for the assignment; it does not configure real public DNS or AWS infrastructure.

## Demo

- **Live application:** [https://route53-clone-web-hsa8.onrender.com/](https://route53-clone-web-hsa8.onrender.com/)
- **Source repository:** [https://github.com/asijayetin/aws53-clone](https://github.com/asijayetin/aws53-clone)
- **Reviewer sign-in:** Select **Sign in with demo account** on the login page, or enter username `demo` and password `demo`.

The demo account is for exploring the assignment application. No personal AWS account or credentials are required.

## Features

- Mock sign-in, sign-out, and persistent HTTP-only session.
- Dashboard statistics from the backend, hosted-zone overview, and create-zone shortcut.
- Hosted-zone create, view, edit, delete, search, and pagination.
- DNS record create, view, edit, delete, search, and pagination for A, AAAA, CNAME, TXT, MX, NS, PTR, SRV, CAA, and managed SOA records.
- Public and private zones, automatic zone NS/SOA sets, and protection for system-managed records.
- Simple, weighted, latency, and failover routing configuration for DNS record sets.
- BIND zone-file import; hosted-zone JSON and BIND export; bulk record and zone operations.
- AWS Console-inspired responsive UI, light/dark appearance, notifications, and keyboard shortcuts.
- Health checks, Traffic Policies, Resolver, and Profiles are clearly identified as simulated or placeholder assignment sections; they do not provision AWS services.

## Local setup

Requirements: Node.js and Python 3.11 or newer.

From the project root in PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Copy the generated random value into `SESSION_SECRET` in `backend/.env`.

Start the backend in one terminal:

```powershell
Set-Location backend
.venv/Scripts/alembic upgrade head
.venv/Scripts/python -m app.seed_demo
.venv/Scripts/python -m uvicorn app.main:app --reload
```

Start the frontend in another terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Sign in with `demo` / `demo`, or use the one-click demo sign-in button. The landing page reports whether the API and SQLite connection are available.

The SQLite file is created at `backend/data/route53.db` by the migration command. The optional seed command adds a sample hosted zone and DNS records only when the database has no zones; it never overwrites existing data. Set `DATABASE_URL` to change the database location. Use `SESSION_HTTPS_ONLY=true` when serving the app over HTTPS.

## Architecture

- `frontend/` is the Next.js App Router and TypeScript client. Reusable console components live in `frontend/src/components/`; API requests are centralized in `frontend/src/lib/api/`.
- `backend/app/api/` contains FastAPI route handlers. `core/` provides settings, authentication, and errors; `db/` provides SQLAlchemy engine and session management.
- SQLAlchemy models and repositories are in `backend/app/models/` and `backend/app/repositories/`; Pydantic request/response schemas are in `backend/app/schemas/`; application rules are in `backend/app/services/`.
- Alembic migrations live in `backend/migrations/`. SQLite foreign keys are enabled; each hosted zone owns its DNS records, and zone deletion follows the application’s managed-record rules.
- The frontend talks to FastAPI through the configured API base URL. FastAPI validates requests, applies hosted-zone and record rules, and persists data in SQLite.

## Database schema

- `hosted_zones`: UUID primary key, normalized domain name, public/private zone type, optional description, and created/updated timestamps. Zone name and type are unique together.
- `dns_records`: UUID primary key, foreign key to its hosted zone, normalized record name, record type, TTL, JSON resource values, routing-policy metadata, system-generated flag, and timestamps.
- Record values are stored in structured JSON to represent type-specific fields such as MX priority/exchange, SRV priority/weight/port/target, and SOA names and timers. Validation enforces record structure, address/target format, TTL, zone boundaries, apex and CNAME rules, and duplicate constraints.
- New zones receive simulated, zone-managed NS and SOA record sets. These system records are protected from direct edits and deletion.
- The SQLite database defaults to `backend/data/route53.db`; `DATABASE_URL` can point to a different SQLite location.

## API overview

Management endpoints require the signed HTTP-only session cookie. Interactive OpenAPI docs are available at `/docs` when FastAPI is running locally.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/healthz` | Check API and SQLite connectivity |
| `POST` | `/api/auth/login` | Sign in to the mock account |
| `POST` | `/api/auth/logout` | End the session |
| `GET` | `/api/auth/session` | Read current session status |
| `GET`, `POST` | `/api/hosted-zones` | Search/list zones or create a zone |
| `GET`, `PATCH`, `DELETE` | `/api/hosted-zones/{zone_id}` | Read, edit, or delete a zone |
| `POST` | `/api/hosted-zones/bulk-delete` | Delete selected zones atomically |
| `GET` | `/api/hosted-zones/{zone_id}/export?format=json\|bind` | Export a zone and its records |
| `GET`, `POST` | `/api/hosted-zones/{zone_id}/records` | Search/list records or create a record |
| `GET`, `PATCH`, `DELETE` | `/api/hosted-zones/{zone_id}/records/{record_id}` | Read, edit, or delete a record |
| `POST` | `/api/hosted-zones/{zone_id}/records/bulk` | Create multiple records in one transaction |
| `POST` | `/api/hosted-zones/{zone_id}/records/bulk-delete` | Delete selected records atomically |
| `POST` | `/api/hosted-zones/{zone_id}/records/import-bind` | Import supported records from a BIND zone file |

## Assignment bonus features

- The dashboard displays live hosted-zone and record totals.
- Hosted-zone details support BIND import plus JSON and BIND export.
- Hosted-zone and DNS-record tables support selecting and deleting multiple items.
- The console has a saved dark-mode toggle and keyboard shortcuts (`/` search, `G` then `Z` hosted zones, `?` help).
- A sample hosted zone with all supported record types is added only when the database has no zones. This gives a fresh local or demo deployment working data without overwriting existing records.

## Backend tests

From `backend/`, install `requirements-dev.txt` and run `.venv/Scripts/python -m pytest -q`.

## Deployment

The deployed demo uses Render. See [DEPLOYMENT.md](DEPLOYMENT.md) for setup, build/start commands, environment variables, and SQLite storage limitations on free hosting. Local and hosted instances use separate databases.
