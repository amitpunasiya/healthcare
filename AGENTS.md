# Vitlojas Engineering & AI Agent Instructions

Always read this file and [README.md](./README.md) before modifying code in `d:\Healthcare`.

---

## 1. Non-Negotiable Rules (Locked Stack & Isolation)

### A. Tech Stack & Database Lock
Never introduce a different database, ORM, frontend framework, styling library, state manager, or messaging system without explicit user approval.

- **Database & ORM:** **PostgreSQL 16** + **Prisma 6** (`@prisma/client`, `pg`).
  - **NEVER** reintroduce MongoDB / Mongoose, MySQL, SQLite, Supabase, Drizzle, TypeORM, or cross-database SQL joins.
  - Keep database-per-service isolation strict (`db_identity`, `db_directory`, `db_catalog`, `db_booking`, `db_payment`, `db_media`, `db_notification`, `db_compliance`).
- **Cache, Locks & Event Bus:** **Redis 7** + **RabbitMQ 3.13** via `@vitlojas/shared-messaging` (`packages/shared-messaging`).
  - All cross-service writes must use the transactional Outbox (`writeOutboxEvent` + `OutboxRelay`), idempotent Redis consumer deduplication, and `vitlojas.events` / `vitlojas.retry` / `vitlojas.dlx`.
- **Backend & Gateway:** **Node.js 20+**, **TypeScript 5**, **Express 4**, **Zod**, **Socket.IO 4**, **jsonwebtoken**.
- **Web Apps (`frontend/` & `admin/`):** **React 18**, **TypeScript 5**, **Vite 6**, **React Router 7**, **Axios**, **Lucide React**, **Leaflet**.
  - Styling uses the existing custom CSS design-token architecture (`styles/tokens.css`, `theme/tokens.ts`, `styles/components.css`, `styles/pages.css`). **Do NOT add Tailwind CSS, MUI, Chakra UI, Redux, or Next.js.**
- **Mobile (`mobile/`):** **Expo SDK 58**, **React Native 0.88**, **React 19**, **React Navigation 7**, **Axios**, `socket.io-client`.
  - Verify Expo SDK 58 behavior against `https://docs.expo.dev/versions/v58.0.0/` (do not assume older SDK 57 APIs).
- **Integrations:** **BlackSMS** (OTP/DLT SMS), **Razorpay** (payments/webhooks), **Firebase FCM**, **Amazon SES**, **PostgreSQL `db_media` (`file_data`) / S3 (`@aws-sdk/client-s3`)**.

### B. Zero-Regression Logic Isolation
New implementations must **never break or silently alter unrelated features**:
- Before editing shared code (`gateway/`, `packages/shared-messaging/`, `frontend/src/context/AuthContext.tsx`, `frontend/src/api/client.ts`, `frontend/src/styles/*`, `BookingWizardPage.tsx`, `ProviderDashboard.tsx`), trace every caller across Customer, Provider, Lab, Lab Employee, Clinic, and Admin portals.
- Preserve existing API response shapes, status codes, field names, pricing rules, role permissions, category slugs (`Physiotherapy`, `Occupational Therapy`, `Elder Care`, `Laboratory Test`), and ascending `Laboratory Test` `basePrice` sorting.
- UI tasks stay UI-only unless logic changes are explicitly requested and approved. Never remove, hide, or mock real features/errors.
- When consuming ordered entity state transitions from RabbitMQ (such as registration before admin verification in `q.directory.events`), enforce `prefetch: 1` and guard against stale event replays regressing newer state.

---

## 2. Mandatory Pre-Implementation & Safety Checks

Complete these checks **before** writing code and **before** declaring work done:

1. **Routes & Gateway Proxy (`gateway/src/app.ts`)**:
   - Check route matching order, `authenticate` / `optionalAuthenticate`, `requireRoles(...)`, rate limiters, and internal blocked paths (`/api/v1/*/internal`).
   - Remember multipart file uploads (`/api/v1/documents/upload`, `/api/v1/reports/upload`) and Razorpay webhook routes stream raw bodies through the gateway before Express JSON body-parsing.
   - Ensure every new frontend/admin/mobile API call hits an explicit route in both `gateway/src/app.ts` and the target service router, plus `infra/nginx/*.conf` if adding new top-level web/proxy paths.
2. **Database & Migration Safety**:
   - Never run destructive resets (`prisma migrate reset`, `DROP`, `docker system prune --volumes`, or deleting `backups/`).
   - Never store secrets, credentials, `.env*` files, or `.pem`/`.key` certificates in tracked files or Git commits.
   - Never touch production VPS (`docker-compose.prod.yml`) data or push to `main` without explicit approval.
3. **CSS & UI Safety**:
   - Use tokens from `styles/tokens.css` / `theme/tokens.ts`. Never introduce self-referential `:root` CSS variable cycles (e.g., `--radius-full: var(--radius-full)` wipes the token to invalid/0px).
   - Verify WCAG AA contrast (`>= 4.5:1`), keyboard focus states, password toggle uniqueness (hide browser-native `::-ms-reveal` / `::-ms-clear`), clean modal z-index layering, mobile back navigation, and zero horizontal overflow (`360px`–`1920px`).
4. **Post-Edit Verification Gate**:
   - Run TypeScript & Vite production builds for every touched package (`tsc`, `npm --prefix frontend run build`, `npm --prefix admin run build`, `npm --prefix packages/shared-messaging run build`).
   - Run all relevant unit/integration tests (`frontend/tests/*.test.ts` via `esbuild`, `packages/shared-messaging`, `services/<service>`, `gateway`).
   - When modifying Dockerized backend services or web assets, rebuild/restart the affected containers (`docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --no-deps --build <service>`), check container health, RabbitMQ queue consumers/DLQs, and live HTTP responses.
   - Report only exact commands, commit hashes, and outputs directly observed after the final edit; explicitly note anything not verified (e.g., unvisited mobile or live browser renders).

---

## 3. Better AI Usage & Model Selection Guide

Choose the right AI model tier and workflow for each task instead of running everything on one setting:

| Task Type | Recommended Model Tier | Why & How to Use Effectively |
| :--- | :--- | :--- |
| **Architecture, Prisma Migrations, Outbox / RabbitMQ Bugs, Auth / RBAC, Payments, Complex State Machines** | **High-Reasoning / Thinking Model** (e.g. Pro / Thinking / Opus / o-series) | Best at multi-file tracing, race conditions, security boundaries, and catching subtle side effects across gateway + microservices. Start with read-only root-cause diagnosis before editing. |
| **Scoped UI Components, CSS Token Fixes, CRUD Forms, Unit Tests, Documentation** | **Fast Balanced Model** (e.g. Flash / Standard / Sonnet) | Faster iteration with low latency once architecture, routes, props, and design tokens are already clear. Provide exact target files and constraints. |
| **Quick Lookups, Log Summaries, Small Boilerplate Verification** | **Lightweight Model** (e.g. Flash Lite / Haiku) | Lowest cost and latency for read-only log scans or single-line checks—avoid using it for multi-file refactors or schema/security work. |

### Best Practices When Working With AI in This Repo
- **Research before editing:** Ask the agent to read the exact gateway route, service controller, Prisma schema, and caller UI before writing a line of code.
- **Work in phases on big tasks:** Separate *Diagnosis / Plan* -> *Implementation* -> *Verification* (`build`, `test`, live container & endpoint check). Use `/plan` or `/grill-me` before cross-service changes, and `/boost` for hard multi-layer bugs.
- **One concern per prompt/commit:** Keep UI changes separate from backend/infra fixes, commit verified steps cleanly on feature branches (`ui-revamp`, etc.), and keep `main` and production stable.
- **Use specialized tools/subagents intentionally:** Delegate read-only broad codebase sweeps to a **research** subagent, and delegate visual/console/network verification of localhost pages to a **browser** subagent when available. Compact long sessions (`/compact`) before context drift causes missed constraints.
