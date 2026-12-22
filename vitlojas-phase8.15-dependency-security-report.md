# VITLOJAS – PHASE 8.15: DEPENDENCY SECURITY REPORT

**Date:** 2026-12-20  
**Scope:** All `13` active workspaces (`gateway`, `packages/shared-messaging`, `8` microservices, `frontend`, `admin`, `mobile`)  
**Policy Enforced:** Targeted, non-breaking dependency security remediation — **zero** `npm audit fix --force`, **zero** forced major upgrades (`zod v4`, `prisma v7/v8`, `bullmq v6`, or destructive `expo@52` downgrade), **100%** `package-lock.json` consistency preserved.  
**Phase 8.13 Android Physical Testing State:** Preserved **PAUSED** (`5 PASS / 0 FAIL / 8 PENDING`; Expo Go `:8081` & backend `:5000` verified live).

---

## 1. Executive Summary (`npm audit --omit=dev` Before vs. After)

| Workspace | Before Phase 8.15 (`crit / high / mod = total`) | After Phase 8.15 (`crit / high / mod = total`) | Verified Actions Taken |
|---|---:|---:|---|
| `packages/shared-messaging` | `0 / 0 / 0 = 0` | **`0 / 0 / 0 = 0`** | Clean baseline preserved (`amqplib@0.10.9` pinned) |
| `frontend` *(Customer & Provider Web)* | `1 / 10 / 0 = 11` | **`0 / 0 / 0 = 0`** | Uninstalled unused `firebase` (eliminated `websocket-driver` critical, `@grpc/grpc-js`, `re2js`, `@firebase/firestore`); updated `axios` `1.20.0 -> 1.22.0` (`follow-redirects`), `react-router-dom` `7.18.4 -> 7.18.8`, `engine.io-client` `6.6.7 -> 6.6.9` (`ws` -> `8.23.4`) |
| `admin` *(Admin Panel)* | `0 / 3 / 0 = 3` | **`0 / 0 / 0 = 0`** | Updated `axios` `1.20.0 -> 1.22.0` (`follow-redirects`), `react-router-dom` `7.18.4 -> 7.18.8` |
| `mobile` *(Expo SDK 58 / RN 0.88)* | `2 / 3 / 7 = 12` | **`0 / 0 / 5 = 5`** | Updated `cross-spawn` `7.0.6 -> 7.1.2` (Critical fixed), `shell-quote` `1.10.0 -> 1.12.0` (Critical fixed), `axios` -> `1.22.0`, `follow-redirects` -> `1.16.3`, `engine.io-client` -> `6.6.9`, `ws` (`7.5.16` & `8.23.4`), `terser` -> `5.51.4`, `node-forge` `1.4.2 -> 1.4.5`, `glob` `13.0.6 -> 13.0.7`; preserved `expo@58.0.22` |
| `gateway` | `0 / 1 / 0 = 1` | **`0 / 1 / 0 = 1`** | `zod@3.25.76` actively used for request validation (`httpProxy.ts`); avoided major v4 breaking change |
| `services/identity-service` | `0 / 5 / 0 = 5` | **`0 / 5 / 0 = 5`** | `zod@3.25.76` actively used (`validators.ts`) + `4` Prisma `6.19.3` CLI toolchain advisories |
| `services/catalog-pricing-service` | `0 / 5 / 0 = 5` | **`0 / 5 / 0 = 5`** | `zod@3.25.76` actively used (`serviceController.ts`, `couponController.ts`) + `4` Prisma `6.19.3` CLI toolchain |
| `services/directory-service` | `0 / 5 / 0 = 5` | **`0 / 4 / 0 = 4`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain only |
| `services/booking-dispatch-service` | `0 / 5 / 0 = 5` | **`0 / 4 / 0 = 4`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain only |
| `services/payment-ledger-service` | `0 / 5 / 0 = 5` | **`0 / 4 / 0 = 4`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain only |
| `services/media-document-service` | `0 / 5 / 0 = 5` | **`0 / 4 / 0 = 4`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain only |
| `services/compliance-support-service` | `0 / 5 / 0 = 5` | **`0 / 4 / 0 = 4`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain only |
| `services/notification-realtime-service` | `0 / 5 / 2 = 7` | **`0 / 4 / 2 = 6`** | Uninstalled unused `zod` (`-1 high`); `4` Prisma `6.19.3` CLI toolchain + `2 moderate` (`bullmq@5.81.6` -> `semver@7.8.5`) |
| **ALL `13` ACTIVE WORKSPACES TOTAL** | **`3 / 57 / 9 = 69`** | **`0 / 35 / 7 = 42`** | **`-27` production advisories (`100%` of CRITICAL eliminated, `100%` of Web/Admin prod eliminated, `100%` of Mobile CRITICAL & HIGH eliminated)** |

*(Legacy `backend` holds `20` pre-cutover advisories — e.g. `mongoose`, `mongodb`, `proxy-addr`, `multer`, `cross-spawn`, `websocket-driver` — and remains untouched on rollback standby per freeze policy.)*

---

## 2. Detailed Root-Cause Chains & Runtime Exposure Analysis

### 2.1 Critical Advisories Resolved (`3 -> 0`)
1. **`websocket-driver` (Critical — `frontend`):** Transitive child of `firebase@12.19.0 -> @firebase/database -> faye-websocket -> websocket-driver@0.7.5`. `frontend` never uses Firebase Web Auth/Database (`frontend/src/config/firebase.ts` was an unimported legacy scaffold). Uninstalling `firebase` and removing `config/firebase.ts` eliminated the critical advisory and `5` accompanying high advisories (`@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `re2js`, `firebase`) completely.
2. **`cross-spawn` (Critical — `mobile`):** Transitive child of `@expo/image-utils -> @expo/spawn-async -> cross-spawn@7.0.6` and `@react-native/debugger-shell -> cross-spawn@7.0.6` (build/dev Windows CLI tooling only, never bundled in Android/iOS runtime). Safely updated in-range (`^7.0.6`) to **`cross-spawn@7.1.2`**.
3. **`shell-quote` (Critical — `mobile`):** Transitive child of `react-devtools-core@6.1.5 -> shell-quote@1.10.0` (dev debugger tooling only). Safely updated in-range (`^1.6.1`) to **`shell-quote@1.12.0`**.

### 2.2 Remaining Advisories & Technical Justification (`0 Critical, 35 High, 7 Moderate`)

1. **Prisma CLI/Config Toolchain across all `8` Microservices (`32` High entries = `4` × `8` services: `prisma`, `@prisma/config`, `deepmerge-ts`, `effect`):**
   - **Chain:** `@prisma/client@6.19.3` references `prisma@6.19.3 -> @prisma/config@6.19.3 -> { deepmerge-ts@7.1.5, effect@3.21.0 }`.
   - **Runtime Exposure:** **None in request handling.** `@prisma/config` / `deepmerge-ts` / `effect` are used strictly for Prisma CLI schema/config loading (`prisma generate` / `prisma migrate`), not inside generated database runtime queries (`@prisma/client`). Upgrading to Prisma v7/v8 introduces breaking datasource/driver config changes across all 8 databases (`prisma.config.ts`). Retained pinned **`6.19.3` LTS** per freeze rules.
2. **`zod@3.25.76` in `gateway`, `identity-service`, and `catalog-pricing-service` (`3` High entries):**
   - **Chain:** Direct dependency used for request validation.
   - **Runtime Exposure:** **Low / Mitigated.** Advisory targets unbounded memory consumption on oversized arrays/collections (`zod < 4.6.6`). Express JSON body parser payload limits (`express.json()`) constrain incoming request sizes before Zod runs. Upgrading to `zod@4.6.7` is a breaking major upgrade and avoided cleanly.
3. **`bullmq@5.81.6` -> `semver@7.8.5` in `notification-realtime-service` (`2` Moderate entries):**
   - **Chain:** `bullmq@5.81.6` pins `"semver": "7.8.5"` inside its `v5` release line.
   - **Runtime Exposure:** **Negligible.** BullMQ parses only the internal Redis server version string (`Redis`), never user-controlled inputs. Major bump to `bullmq@6.9.0` avoided cleanly.
4. **`mobile` Expo SDK 58 CLI / Bundler Advisories (`5` Moderate entries: `@expo/fingerprint`, `expo`, `glob@13.0.7`, `minimatch@10.2.6`, `semver@6.3.1/6.3.2`):**
   - **Chain:** `@expo/fingerprint@0.21.8` / `@expo/cli` / `@babel/core` build-time packages bundled inside **`expo@58.0.22`**.
   - **Important Warning Found & Avoided:** `npm audit` recommends *"fixing"* `minimatch` / `@expo/fingerprint` by **downgrading `expo@58.0.22` to `expo@52.0.49`** (`isSemVerMajor: true`) and `glob@13` to incompatible `glob@15`. Running `npm audit fix --force` would have broken Expo SDK 58 + React Native `0.88.1` + React `19.3.0`. Zero of these 5 moderate tooling packages ship inside the compiled Android/iOS JS/Hermes runtime bundles (verified by clean `expo export` builds for both Android & iOS!).
5. **Dev-Only Vite Advisories (`frontend` & `admin` with `--include=dev`):**
   - Both `frontend` and `admin` report `0` production advisories (`--omit=dev`). Including `devDependencies`, `3` local dev-tooling advisories exist on `vite@6.4.3` / `semver` / `source-map-js` (local developer bundler only, never served in production `dist/` bundles).

---

## 3. Verification Counts & Lockfile Consistency

- **`package-lock.json` Integrity (`npm ls --depth=0`):** **`9/9` updated workspaces exited `0`** (`frontend`, `admin`, `mobile`, `directory-service`, `booking-dispatch-service`, `payment-ledger-service`, `media-document-service`, `notification-realtime-service`, `compliance-support-service`).
- **Automated Test Suites After Final Edits:** **`21 / 21` PASS**, **`0` FAIL** (`gateway` `test`, `test:security`, `test:e2e`, `test:e2e:m4`, `test:e2e:remaining`, `shared-messaging`, all `8` microservices + `optionalConfig` × 2, `infra/migrations` `96/96`, `infra` node tests `11/11`, `mobile` pricing `4/4`).
- **Builds & Metro Bundles After Final Edits:** **`16 / 16` PASS**, **`0` FAIL** (`shared-messaging`, `gateway`, all `8` microservices `prisma generate && tsc`, `backend tsc`, `frontend tsc -b && vite build`, `admin tsc -b && vite build`, `mobile tsc --noEmit`, plus **Android Hermes `1133 modules` `3.8MB`** & **iOS Hermes `1136 modules` `3.8MB`** `expo export` bundles).
- **Compose, Reconciliation & RabbitMQ:** **`2/2` Compose configs PASS**, **`33/33` `[MATCH]`**, **`6/6` counters aligned**, **`₹0.00` variance**, **`18/18` RabbitMQ queues = `0` messages**, **`5/5` Docker volumes intact**.
- **Phase 8.13 Android Physical-Device Testing:** Preserved **PAUSED** (**`5 PASS`, `0 FAIL`, `8 PENDING`**; `:8081` & `:5000` live).
- **External Production Blockers:** **`5 BLOCKED`** (VPS/region provisioning, TLS/VPN allowlist, live gateway/SMS/S3 credentials, final delta cutover, native EAS store builds).
