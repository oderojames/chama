# Chama Management Platform

A multi-tenant digital ROSCA (merry-go-round) savings group management app for East Africa — members pool contributions in recurring cycles, one member receives the pot each round, and every transaction is tracked.

## Run & Operate

- Workflows: **API Server** (port 8080) and **Chama Management** (port 23341) — start from the Replit workflow panel
- `pnpm --filter @workspace/api-server run typecheck` — typecheck backend
- `pnpm --filter @workspace/chama-app run typecheck` — typecheck frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required env: `PAYSTACK_SECRET_KEY` — for live payment processing (optional in dev)
- Optional env: `JWT_SECRET` — defaults to a dev-only hardcoded value

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 · port 8080 · JWT auth (bcryptjs + jsonwebtoken)
- Frontend: React + Vite + Tailwind v4 · shadcn/ui · wouter · react-query
- DB: PostgreSQL + Drizzle ORM
- Payments: Paystack (initiate → redirect → verify)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/db/src/schema/` — DB schema (source of truth): users, chamas, members, invitations, cycles, contributions, disbursements, notifications, chama_settings, activity_logs
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API contract)
- `lib/api-client-react/src/generated/` — generated hooks (do not edit)
- `artifacts/api-server/src/routes/` — all Express route handlers
- `artifacts/api-server/src/middlewares/auth.ts` — JWT middleware
- `artifacts/chama-app/src/pages/` — all React page components
- `artifacts/chama-app/src/components/` — shared UI components + layout

## Architecture decisions

- JWT stored in `localStorage` under key `chama_token` — passed via `Authorization: Bearer` header (not cookies)
- Express 5 route params are typed `string | string[]` — always cast with `String(req.params.x)` before `parseInt`
- Workflow commands must prefix `PORT=XXXX` because artifact.toml env is production-only
- All chama-scoped routes use `mergeParams: true` routers so `:chamaId` is accessible in nested routers
- Paystack: initiate returns `authorizationUrl` → browser redirect → verify on return

## Product

- Register/login with JWT auth
- Create and manage savings groups (chamas)
- Invite members via email token links
- Track contribution cycles with Paystack payment integration
- View financial reports and member standings
- Admin dashboard with platform-wide statistics
- Notification inbox with read/unread tracking

## Gotchas

- Always run `pnpm run typecheck:libs` before leaf package typechecks if you changed any `lib/*` schema
- `pnpm run dev` at workspace root is intentionally absent — use workflows or `pnpm --filter` instead
- Paystack payments need `PAYSTACK_SECRET_KEY` set; without it the initiate endpoint returns a 400 with a clear message
- Port 8080 must be free before starting the API Server workflow

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
