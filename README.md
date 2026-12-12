# AWS Route 53 Clone

A Route 53 console experience built with Next.js, FastAPI, and SQLite. It manages mock hosted zones and DNS records; it does not configure real DNS infrastructure.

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

Open `http://localhost:3000`. The landing page reports whether the API and SQLite connection are available.

The SQLite file is created at `backend/data/route53.db` by the migration command. The optional seed command adds a sample hosted zone and DNS records only when the database has no zones; it never overwrites existing data. Set `DATABASE_URL` to change the database location. Use `SESSION_HTTPS_ONLY=true` when serving the app over HTTPS.

## Architecture

- `frontend/` contains the Next.js App Router application and a centralized API client.
- `backend/app/api/` contains HTTP routes; `core/` owns environment configuration, auth checks, and domain errors; `db/` owns SQLAlchemy engine and session setup.
- SQLAlchemy models and repositories are in `models/` and `repositories/`; Pydantic request/response schemas are in `schemas/`; business rules are in `services/`.
- Alembic migrations live in `backend/migrations/`. SQLite enforces foreign keys, and deleting a zone cascades to its records.

## Current API

- `GET /api/healthz` checks that FastAPI can execute a query through the configured SQLite connection.
- `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/session` manage a signed, HTTP-only session cookie. Default mock credentials are `demo` / `demo`; override them with `DEMO_USERNAME` and `DEMO_PASSWORD`.
- Authenticated `/api/hosted-zones` routes provide list/search/pagination and CRUD.
- Authenticated `/api/hosted-zones/{zone_id}/records` routes provide list/search/pagination and CRUD for A, AAAA, CNAME, TXT, MX, NS, SOA, PTR, SRV, and CAA. SOA and apex NS sets are zone-managed and can be updated by importing a BIND zone file.
- Authenticated `POST /api/hosted-zones/{zone_id}/records/bulk` validates and creates multiple record sets in one transaction for the Route 53 quick-create workflow.
- Authenticated `POST /api/hosted-zones/{zone_id}/records/import-bind` imports supported records from a BIND zone file, skipping zone metadata and unsupported record types.
- Authenticated `GET /api/hosted-zones/{zone_id}/export?format=json|bind` downloads a hosted zone and its records as JSON or a BIND zone file.
- Authenticated bulk-delete endpoints remove up to 1,000 selected zones or records atomically.
- `GET /docs` exposes interactive OpenAPI documentation during local development.

## Assignment bonus features

- The dashboard displays live hosted-zone and record totals.
- Hosted-zone details support BIND import plus JSON and BIND export.
- Hosted-zone and DNS-record tables support selecting and deleting multiple items.
- The console has a saved dark-mode toggle and keyboard shortcuts (`/` search, `G` then `Z` hosted zones, `?` help).
- A sample hosted zone with all supported record types is added only when the database has no zones. This gives a fresh local or demo deployment working data without overwriting existing records.

## Database schema

- `hosted_zones`: UUID primary key, normalized domain name, public/private zone type, optional description, and creation/update timestamps. Zone name and type are unique together.
- `dns_records`: UUID primary key, hosted-zone foreign key, normalized record name, type, TTL, JSON resource values, routing-policy metadata, system-generated flag, and timestamps. TTL and routing fields have database constraints; deleting the parent zone cascades after user-created records have been removed.
- JSON values hold type-specific fields (for example, MX priority/exchange, SRV priority/weight/port/target, and SOA primary/responsible names plus serial/timers). Newly created zones receive simulated zone-managed NS and SOA sets; they are protected from direct edits/deletes. The API validates field structure, addresses, targets, TTL, zone boundaries, apex rules, CNAME rules, and duplicate sets.

## Backend tests

From `backend/`, install `requirements-dev.txt` and run `.venv/Scripts/python -m pytest -q`.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the free Render Blueprint and manual deployment steps, including the SQLite data limitations of free hosting.
