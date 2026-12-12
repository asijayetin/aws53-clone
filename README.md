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
```

Start the backend in one terminal:

```powershell
Set-Location backend
.venv/Scripts/python -m uvicorn app.main:app --reload
```

Start the frontend in another terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open `http://localhost:3000`. The landing page reports whether the API and SQLite connection are available.

The SQLite file is created at `backend/data/route53.db` when the API health endpoint is first called. Set `DATABASE_URL` to change its location.

## Architecture

- `frontend/` contains the Next.js App Router application and a centralized API client.
- `backend/app/api/` contains HTTP routes; `core/` owns environment configuration; `db/` owns SQLAlchemy engine and session setup.
- Hosted-zone and DNS-record models, schemas, repositories, and services will be added in their implementation phases.

## Current API

- `GET /api/healthz` checks that FastAPI can execute a query through the configured SQLite connection.
- `GET /docs` exposes interactive OpenAPI documentation during local development.

## Database schema and API overview

The planned schema has `hosted_zones` and `dns_records`, with a one-to-many relationship and cascading record deletion when a zone is removed. CRUD endpoints and final schema details will be documented as those phases are implemented.
