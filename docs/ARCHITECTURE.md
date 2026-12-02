# WORKBASE architecture

WORKBASE is an independent portfolio demonstration for agency operations. Synthetic workspaces are private to each visitor and expire after 48 hours. Payments are simulated; no financial provider is connected.

## Structure and data flow

```
app/                 Next.js routes and HTTP boundary
components/          Accessible, responsive application views
lib/                 Authorization, validation, business services and SQL adapter
db/schema.sql        Idempotent schema bootstrap for a dedicated database
tests/               Integration and financial correctness tests
docs/                Architecture, verification and application screenshots
```

Browser -> same-origin route handler -> session identity -> role checks -> scoped service -> PostgreSQL transaction. Workspace identity comes exclusively from a hashed server session, never from request payloads. Every relational reference includes workspace_id in its foreign key to reject cross-workspace associations. Neon is the planned deployment provider; local development uses embedded PostgreSQL through PGlite. Missing production database configuration fails closed.

Owner: clients, project planning, team roles and financial records. Manager: client/project/task management and reporting. Member: project visibility and updates to their own assigned tasks; no billing access. Demo entry creates a private seeded sandbox; switching a role is explicitly a demo feature limited to that same sandbox.

Invoice amounts use integer rupiah. Tax uses basis points and BigInt intermediate calculations, rounded half up. Totals are calculated on the server, bounded to the database integer range and committed together with line items. Paid/void invoices are immutable, and status changes are transactionally checked.

Implementation order: persistence and domain tests; connected UI workflows; browser/mobile QA; dedicated free database and deployment; screenshots and portfolio integration. No dependency or credential is copied from RESERVA.

## Revision: PostgreSQL date handling and draft invoices

PostgreSQL DATE values remain date-only strings in the pg adapter. Task status and milestone completion changes now send only the changed field and update only that field, so unrelated dates do not need to be resubmitted. Full edits still require strict date validation. Invoice draft edits acquire the same row lock as status transitions, recalculate totals on the server, and replace line items in the same transaction. Owner-only writes and workspace-scoped reads are preserved. The demo perspective switch intentionally allows visitors to explore roles within their own synthetic workspace, not to serve as real authentication.

A reported hydration warning showed an extra `jd-enabled` HTML attribute; the code does not set it. Test with browser extensions disabled before changing the root layout. Do not suppress all hydration warnings.
