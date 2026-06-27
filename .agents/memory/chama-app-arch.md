---
name: Chama App Architecture
description: Full-stack chama/ROSCA management app — Express API + React Vite frontend, DB schema, auth, and payments
---

## Stack
- API: Express 5 on port 8080 (`artifacts/api-server`)
- Frontend: React + Vite on port 23341 (`artifacts/chama-app`)
- DB: PostgreSQL + Drizzle ORM (`lib/db`)
- Auth: JWT stored in localStorage under key `chama_token`
- Payments: Paystack (env: `PAYSTACK_SECRET_KEY`)

## DB Schema Tables
All in `lib/db/src/schema/`: users, chamas, members, invitations, cycles, contributions, disbursements, notifications, chama_settings, activity_logs

## API Routes mounted at /api
- `/auth` — register, login, me, logout, change-password
- `/users` — profile CRUD
- `/chamas` — chama CRUD + summary
- `/chamas/:chamaId/members` — member management
- `/chamas/:chamaId/invitations` — invite management
- `/chamas/:chamaId/cycles` — cycle management
- `/chamas/:chamaId/contributions` — contribution list + Paystack initiate
- `/chamas/:chamaId/disbursements` — disbursement CRUD
- `/contributions/verify/:reference` — Paystack verification
- `/invitations/:token/accept` — accept invitation
- `/notifications` — notification management
- `/chamas/:chamaId/reports` — financial reports
- `/chamas/:chamaId/settings` — chama settings
- `/admin` — admin-only platform stats

## Frontend Pages
login, register, dashboard, chama-detail, chama-new, members, contributions, cycles, invitations, reports, chama-settings, notifications, profile, admin

**Why:** This is the core product; knowing the layout saves exploration time.
**How to apply:** When adding new features, follow existing file conventions in each layer.
