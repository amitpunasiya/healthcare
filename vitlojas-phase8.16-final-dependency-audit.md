# VITLOJAS – PHASE 8.16: FINAL DEPENDENCY AUDIT REPORT

**Date:** 2026-12-21  
**Audit Command:** `npm --prefix <workspace> audit --omit=dev --json` across all `13` active workspaces after final remediation (`mobile` `semver` patch).  
**Final Platform Totals (`--omit=dev`):** **`0 CRITICAL`, `35 HIGH`, `6 MODERATE` (`41` total entries across `13` workspaces — down from `69` in Phase 8.14)**.

---

## 1. Per-Workspace Final Scorecard (`--omit=dev`)

| # | Workspace | Critical | High | Moderate | Total | Actionability Status |
|---|---|---:|---:|---:|---:|---|
| 1 | `packages/shared-messaging` | 0 | 0 | 0 | **0** | Clean (`0` advisories) |
| 2 | `frontend` *(Customer & Provider Website)* | 0 | 0 | 0 | **0** | Clean (`0` production advisories) |
| 3 | `admin` *(Admin Panel)* | 0 | 0 | 0 | **0** | Clean (`0` production advisories) |
| 4 | `gateway` *(API Gateway)* | 0 | 1 | 0 | **1** | Accepted / Mitigated (`zod@3.25.76` v3 LTS) |
| 5 | `services/identity-service` | 0 | 5 | 0 | **5** | Accepted / Mitigated (`4` Prisma CLI + `1` `zod@3.25.76`) |
| 6 | `services/catalog-pricing-service` | 0 | 5 | 0 | **5** | Accepted / Mitigated (`4` Prisma CLI + `1` `zod@3.25.76`) |
| 7 | `services/directory-service` | 0 | 4 | 0 | **4** | Accepted / Unreachable runtime (`4` Prisma CLI) |
| 8 | `services/booking-dispatch-service` | 0 | 4 | 0 | **4** | Accepted / Unreachable runtime (`4` Prisma CLI) |
| 9 | `services/payment-ledger-service` | 0 | 4 | 0 | **4** | Accepted / Unreachable runtime (`4` Prisma CLI) |
| 10 | `services/media-document-service` | 0 | 4 | 0 | **4** | Accepted / Unreachable runtime (`4` Prisma CLI) |
| 11 | `services/compliance-support-service` | 0 | 4 | 0 | **4** | Accepted / Unreachable runtime (`4` Prisma CLI) |
| 12 | `services/notification-realtime-service` | 0 | 4 | 2 | **6** | Accepted / Unreachable runtime (`4` Prisma CLI + `2` BullMQ `semver`) |
| 13 | `mobile` *(Expo SDK 58 / React Native 0.88)* | 0 | 0 | 4 | **4** | Accepted / Unreachable in app runtime (`expo` CLI tooling only) |
| — | **TOTAL (`13` Workspaces)** | **0** | **35** | **6** | **41** | **Zero externally exploitable runtime vulnerabilities remaining** |

*(Legacy `backend` holds `20` pre-cutover advisories and remains on read-only rollback standby until cutover retirement.)*

---

## 2. Complete Inventory of All `41` Remaining Advisories (`35 HIGH`, `6 MODERATE`)

### Group A — Prisma `6.19.3` CLI Toolchain (`32` HIGH entries = `4` advisories × `8` microservices)
*Affected Services (`8`):* `identity-service`, `directory-service`, `catalog-pricing-service`, `booking-dispatch-service`, `payment-ledger-service`, `media-document-service`, `notification-realtime-service`, `compliance-support-service`.

- **Exact Dependency Path:** `devDependencies.prisma@6.19.3` *(linked via `@prisma/client` `peerDependencies: { "prisma": "*" }`)* → `@prisma/config@6.19.3` → `deepmerge-ts@7.1.5` (exact pin) & `effect@3.21.0` (exact pin).
- **Advisories Covered (`4` per service):**
  1. `prisma` (`high`, `6.13.0-dev.1 - 7.10.0` via `@prisma/config`)
  2. `@prisma/config` (`high`, `>=6.13.0-dev.1` via `deepmerge-ts` & `effect`)
  3. `deepmerge-ts` (`high`, `<8.0.0`, stack exhaustion when merging recursive object graphs — GHSA `1145093`)
  4. `effect` (`high`, `<=3.22.0`, ReDoS in `Schema.TemplateLiteral` regex — GHSA `1248071`)
- **Runtime Exposure:** **None in application HTTP/SQL runtime.** Inspected `@prisma/client@6.19.3` `runtime/library.js`, `runtime/binary.js`, and `client.d.ts`: zero `import`/`require` references to `@prisma/config`, `deepmerge-ts`, or `effect`. Only Prisma CLI (`prisma generate` / `prisma migrate`) loads local `prisma.config` files controlled by the repo/container.
- **Why Not Upgraded & Mitigation:** Resolving requires major upgrade to Prisma v7/v8 (`prisma.config.ts` breaking schema datasource changes). All `8` service builds (`prisma generate && tsc`) and `8/8` Prisma schema validations pass on pinned `6.19.3` LTS; review Prisma v7 upgrade post-cutover.

---

### Group B — `zod@3.25.76` Input Validation (`3` HIGH entries across `3` workspaces)
*Affected Workspaces (`3`):* `gateway`, `identity-service`, `catalog-pricing-service`.

- **Exact Dependency Path:** Direct `dependencies.zod@3.25.76` (all `3` actively use Zod v3).
- **Advisory:** `zod` (`high`, `<4.6.6`, memory exhaustion while validating oversized constrained collections — `1243066`; npm recommends semver-major `zod@4.6.7`).
- **Runtime Exposure:** **Low / Mitigated.**
  - `gateway`: `validateBody` (`httpProxy.ts`) is only invoked by gateway test suites (`gateway/src/app.ts` streams requests through rate limiters to microservices).
  - `identity-service`: `app.use(express.json({ limit: '1mb' }))` (`app.ts:24`) caps body payloads; `validators.ts` schemas accept only flat bounded strings/UUIDs (max `120–500` chars), zero array/collection validators.
  - `catalog-pricing-service`: `app.use(express.json({ limit: '1mb' }))` (`app.ts:23`) caps payloads; `serviceController.ts` & `couponController.ts` routes accepting bodies are strictly guarded behind Gateway `requireRoles('ADMIN')` (`gateway/src/app.ts:144-149`), blocking anonymous/non-admin callers `403`.
- **Why Not Upgraded & Mitigation:** Upgrading to `zod@4.6.7` introduces breaking v4 API changes (`z.record`, `ZodTypeAny`, `.issues`). Maintain Express `1mb` payload bounds and ADMIN RBAC; schedule Zod v4 migration post-launch.

---

### Group C — `bullmq@5.81.6` → `semver@7.8.5` (`2` MODERATE entries in `1` service)
*Affected Workspace (`1`):* `services/notification-realtime-service`.

- **Exact Dependency Path:** Direct `dependencies.bullmq@5.81.6` (latest v5.x line) → pinned `"semver": "7.8.5"`.
- **Advisories (`2`):** `bullmq` (`moderate`, via `semver`) & `semver` (`moderate`, `7.0.0 - 7.8.5` ReDoS in range parsing — `1253088`).
- **Runtime Exposure:** **Unreachable.** Inspected `bullmq/dist/cjs/utils/index.js:220-221`: BullMQ executes ONLY `semver.valid(semver.coerce(currentVersion))` + `semver.lt(version, minimumVersion)` against the internal Redis server version string (`>= 5.0.0`); `semver.Range` is never fed external user data.
- **Why Not Upgraded & Mitigation:** `bullmq@5.81.6` exact-pins `semver@7.8.5`; fixing via `bullmq@6.9.0` is an unnecessary major upgrade under release freeze.

---

### Group D — Expo SDK 58 CLI & Fingerprinting Tooling (`4` MODERATE entries in `1` workspace)
*Affected Workspace (`1`):* `mobile` (`expo@58.0.22`, React Native `0.88.1`, React `19.3.0`).

- **Exact Dependency Path:**
  - `dependencies.expo@58.0.22` → `@expo/fingerprint@0.21.8` → `{ glob@13.0.7, minimatch@10.2.6 }`
  - `dependencies.expo@58.0.22` → `@expo/cli@58.1.18` / `@expo/config@58.0.10` / `@expo/config-plugins@58.0.11` → `glob@13.0.7` → `minimatch@10.2.6`
- **Advisories (`4`):**
  1. `expo` (`moderate`, via `@expo/fingerprint`; broken audit suggestion to downgrade to `expo@52.0.49`)
  2. `@expo/fingerprint` (`moderate`, via `minimatch`)
  3. `minimatch` (`moderate`, `7.0.0 - 11.0.7` ReDoS/globparts amplification — `1244623`, `1251034`)
  4. `glob` (`moderate`, `<=14.0.5` ignore/AbortSignal handling — `1250818`, `1251594`)
- **Runtime Exposure:** **None in mobile app runtime.** Verified by exporting Android plain JS (`expo export --no-bytecode`: `index-3d8546a8aaaeaf2d15c8d478d064308a.js`, `2,796,323` bytes): `0` matches for `@expo/fingerprint`, `minimatch`, `glob` (`braceExpandMax`), or `expo/bin/cli`.
- **Why Not Upgraded & Mitigation:** Expo SDK 58 (`@expo/fingerprint@0.21.8` and `@expo/fingerprint@0.22.0` in `58.1.4`) requires `glob@^13.0.0` and `minimatch@^10.2.2`/`^10.2.6`; fixing `minimatch@11` / `glob@15` breaks Expo SDK 58, and downgrading to `expo@52` breaks RN `0.88.1` + React `19.3.0`. Build/dev Metro CLI runs strictly on trusted developer/CI machines with repo configs.

---

## 3. Final Post-Remediation Verification Summary (`PASS / FAIL / BLOCKED / PENDING`)

- **Builds & TypeScript (`16/16 PASS`, `0 FAIL`):** `packages/shared-messaging`, `gateway`, all `8` microservices (`prisma generate && tsc`), `backend` `tsc`, `frontend` build, `admin` build, `mobile` `tsc`, **Android Hermes bundle (`3.8MB`, `1117 modules`)**, **iOS Hermes bundle (`3.8MB`, `1136 modules`)**.
- **Automated Suites (`21/21 PASS`, `0 FAIL`):** `infra` node tests (`11/11`), `mobile` lab pricing (`4/4`), `infra/migrations` (`96/96` + `8/8` Prisma schemas), `optionalConfig` × 2 (`5/5` & `9/9`), `gateway test:security` (`5/5`), `packages/shared-messaging`, all `8/8` microservices, `gateway` unit (`test`), `test:e2e`, `test:e2e:m4`, `test:e2e:remaining`.
- **Infrastructure, Compose & Parity (`5/5 PASS`, `0 FAIL`):** `mobile` `npm ls --depth=0` (`exit=0`), `dev` & `prod` Docker Compose config (`COMPOSE_BOTH_EXIT=0`), `reconcile` (**`33/33 [MATCH]`, `6/6` counters aligned, `₹0.00` variance, `28/28` user parity**), RabbitMQ (`18/18` queues at `0` messages), `5/5` Docker volumes intact.
- **Physical Device Testing (`5 PASS` / `0 FAIL` / `8 PENDING`):** Preserved paused (live `:8081` Metro & `:5000` backend verified `200 OK` / `packager-status:running`).
- **External Production Provisioning (`5 BLOCKED`):** VPS/region, TLS/VPN, live third-party/cloud credentials, final delta cutover, native EAS store builds.
