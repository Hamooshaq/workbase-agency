# WORKBASE — Agency operations demo

A Next.js/TypeScript portfolio application for managing agency clients, projects, milestones, tasks, team roles and simulated invoices. Each visitor receives a private, seeded demo workspace (up to 48 hours). No real payments or accounts are created.

## Run locally

Use Node.js 22+ and install the locked dependencies with `npm ci`. Copy `.env.example` to `.env.local` only if you do not already have a local environment file. Leave `DATABASE_URL` empty for embedded PGlite, or configure your dedicated PostgreSQL/Neon connection string in `.env.local` (never commit it). The API initializes `db/schema.sql` on first access. Do not use a database from another application.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Next.js. Enter as owner, project lead, or team member. The perspective selector deliberately allows role switching within a private synthetic sandbox; this is not real production authentication.

## Verification

```sh
npm run lint && npm run test && npm run build && npm run typecheck
```

Integration tests use temporary PGlite storage, not Neon. To verify the cloud database, run the application with a dedicated Neon `DATABASE_URL` and manually test task status changes, milestone toggles, project edits, draft invoice editing, role permissions, and persistence after refresh. An owner may edit draft invoice details, while managers can view financial records and members cannot access them. Invoice totals are recalculated by the server; sent, paid and void invoices cannot be edited. Payments are simulated.

## Deploy

Import the GitHub repository into Vercel as a Next.js app. Set `DATABASE_URL` in the project’s production environment variables, using only the dedicated WORKBASE database. Do not upload `.env.local`. Run a live smoke test after deploying. For the PostgreSQL driver's SSL warning, prefer a verified connection (`sslmode=verify-full`) and retest connectivity before deploying.

See [architecture](docs/ARCHITECTURE.md) for additional details. This is a portfolio demo, not a production-ready multi-user service; real authentication, abuse controls, operational monitoring and broader security testing would be needed for that use.
