# AMAX Scheduled API Batch Dispatcher

A private, dark-mode campaign operations dashboard built with Next.js App Router, Tailwind CSS, PostgreSQL, and Prisma. It pre-generates deterministic Linear or Front-Loaded schedules, dispatches provider orders sequentially, and polls every outstanding order until it reaches a terminal state.

## Features

- Shared-password authentication with signed, HTTP-only sessions.
- Server-only provider API keys; frontend responses contain masked keys only.
- Provider, service-alias, and category-label management with balance tests.
- Exact live schedule previews with quantity jitter and constrained timestamp jitter.
- Linear and Front-Loaded 60/25/15 distribution with automatic tiny-campaign compression.
- Multi-service bundle previews and transactional bundle creation.
- Per-batch custom-text allocation and newline-separated provider comments.
- Persistent 30-second worker with PostgreSQL target/service collision locks.
- Campaign pause/resume/cancel controls, automatic progress refresh, and paginated raw batch logs.

## Requirements

- Node.js 22 or newer.
- PostgreSQL 14 or newer.
- A provider implementing the standard SMM-style `add`, `status`, and `balance` POST actions.

## Local setup

```bash
npm install
cp .env.example .env
```

Set these values in `.env`:

```dotenv
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/amax?schema=public"
APP_PASSWORD="your-shared-team-password"
SESSION_SECRET="a-random-secret-with-at-least-32-characters"
```

Generate a strong session secret with `openssl rand -base64 48`, then initialize and run:

```bash
npx prisma db push
npm run dev
```

Open `http://localhost:3000`. The dispatcher starts through `src/instrumentation.ts` in the Node.js runtime. First add a provider and service aliases, then launch a campaign.

## Scheduling rules

- Hour/day campaigns use a five-minute minimum gap; minute campaigns use a one-minute minimum gap. Jitter is constrained so it never violates spacing or timeline boundaries.
- Every generated batch respects the service minimum and maximum, and integer reconciliation guarantees the exact campaign total.
- Front-Loaded schedules allocate 60% to the first 25% of the timeline, 25% to the next 35%, and 15% to the final 40% when all phase quotas are viable. Undersized phases merge automatically.
- Custom-text campaigns require exactly one non-empty line per unit. Lines remain in their original order and are persisted on the batches that use them.
- Previews are signed and expire after 30 minutes. Creation uses the same seed and start time, so confirmation cannot silently generate a different schedule.

## Dispatcher behavior

The worker polls outstanding provider orders before considering new submissions. Each service has a **Max concurrent orders** limit (default `1`). With the default, a pending batch cannot be submitted until previous orders are `Completed`; raising the limit lets due batches keep dispatching on schedule while earlier orders are still processing (useful for services with a 0–6h start time). The in-flight count is scoped to every campaign with the same target URL and service, so duplicate campaigns cannot exceed the limit or create overlapping provider orders. Each tick submits at most one batch per campaign (about every 30 seconds).

Provider statuses are normalised as `Completed`, `In progress` (including `Processing` / `in_progress` / `in-progress`), `Pending`, `Partial`, and `Canceled`. The batch log shows this normalised status and the raw provider status string (for example `Provider says: Processing`) so a long wait on a slow-start service can be distinguished from a failure. Choose an instant-start service when the campaign timeline must be met exactly; with a slow-start service the schedule controls submission times, while actual delivery begins whenever the panel processes each order.

The dispatcher starts through `src/instrumentation.ts` and runs every 30 seconds (plus an initial tick ~1.5 seconds after boot). Every startup and tick writes a heartbeat to stdout (`[amax-dispatcher] ... tick(interval) polled=… dispatched=… errors=…`), which Railway surfaces in the deploy logs. Operators can also force an immediate tick from the Campaigns page with **Run Dispatcher Now**, which calls the session-protected `POST /api/dispatcher/tick` endpoint and displays the polled/dispatched counts plus any provider errors in the UI.

Batch #1 of a new campaign is scheduled for the creation time (`now`) rather than the first interval delay, so the very next worker tick submits it. Provider requests use the standard PerfectPanel `/api/v2` form-encoded parameters (`key`, `action`, `service`, `link`, `quantity`, optional `comments`); HTTP failures, API `error` messages, and non-JSON responses are stored on `ScheduledBatch.rawResponse` (including `httpStatus`) and summarised in `lastError`.

### Refills

Services marked **Supports Refill** expose a Refill button on completed batches in the batch log. `POST /api/batches/[id]/refill` calls the provider with `action=refill` (`order=<externalOrderId>`, returning a `refill` ID) or `action=refill_status` (`refill=<externalRefillId>`) when a refill already exists. The returned ID is stored on `ScheduledBatch.externalRefillId` and the latest provider status on `ScheduledBatch.refillStatus`.

Pause blocks new submissions but continues status polling. Cancel marks pending local batches canceled; it cannot cancel an order already accepted by the provider. `completed_units` increases only after a provider reports `Completed`.

A failed submission moves the batch and campaign to `failed` / `error` and stops subsequent batches. Network timeouts are not blindly retried because the provider might have accepted the order despite the missing response. Inspect the provider dashboard and raw log before creating a replacement campaign. Transient status-poll failures retain the outstanding order and retry on later ticks.

## Railway deployment

1. Push the repository to your Git provider and create a Railway project from it.
2. Add a Railway PostgreSQL database and connect its `DATABASE_URL` to the web service.
3. Set `APP_PASSWORD` and a unique `SESSION_SECRET` in the web service variables.
4. Deploy. `postinstall` runs `prisma generate`, the build runs `next build`, and `npm start` runs `npx prisma db push && next start`.
5. Use one long-lived web-service replica. Do not deploy this worker architecture as serverless functions. `railway.json` uses `/login` as the unauthenticated health-check endpoint.

Batches are persisted in PostgreSQL, so process restarts resume polling and scheduling from durable state. Keep the Railway service running continuously; a stopped service cannot dispatch orders.

## Verification

```bash
npm test
npm run lint
npm run typecheck
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/amax" npx prisma validate
npm run build
```

Tests cover exact totals, service bounds, timeline spacing, phase allocation, tiny-total compression, custom-line slicing, provider payloads/redaction, and session/password primitives. Live provider delivery and a Railway deployment require your own credentials and are not performed by the local test suite.
