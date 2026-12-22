# VITLOJAS – PHASE 8.15: CODE HYGIENE REPORT

**Date:** 2026-12-20  
**Scope:** Unused components, dead configuration, dependency hygiene (`dependencies` vs `devDependencies`), import integrity, and Prisma/Expo/Metro toolchain safety across all `13` active workspaces.  
**Phase 8.13 Android Physical Testing State:** Preserved **PAUSED** (`5 PASS / 0 FAIL / 8 PENDING`).

---

## 1. Dead Code & Unused Component Audit (`frontend`, `admin`, `mobile`)

### 1.1 `frontend/src` Dead File Cleanup (`5 -> 0` Unreferenced Files)
Full cross-repository search confirmed **zero imports** in `frontend/` (as well as `admin/` and tests) for all `5` files identified in Phase 8.14:

| Removed File | Original Purpose | Why Safe to Remove |
|---|---|---|
| `frontend/src/config/firebase.ts` | Legacy Google/GitHub OAuth + Firebase Analytics initializer | VITLOJAS uses OTP authentication & backend notifications; sole consumer of unused `firebase@12.19.0` SDK |
| `frontend/src/components/LocationMap.tsx` | Old generic Leaflet pin picker | Superseded by [ProviderDestinationMap.tsx](file:///d:/Healthcare/frontend/src/components/ProviderDestinationMap.tsx) (which actively uses `leaflet`) |
| `frontend/src/components/ProviderAnalyticsChart.tsx` | Legacy provider analytics bar chart | Unimported legacy component replaced in current dashboards |
| `frontend/src/components/ProviderCard.tsx` | Legacy web provider card | Mobile owns its own `ProviderCard`; web uses active booking components |
| `frontend/src/components/ProviderProfileModal.tsx` | Legacy web provider profile modal | Mobile owns its own `ProviderProfileModal`; zero web imports |

Also cleaned unused `VITE_FIREBASE_*` keys from [vite-env.d.ts](file:///d:/Healthcare/frontend/src/vite-env.d.ts) while preserving `.env.example` / `.env.production.example` deployment documentation unchanged.

### 1.2 Static Hygiene Verification After Cleanup
- **Relative Import Scan (`300` remaining files):** `frontend/src` (`82`), `admin/src` (`25`), `mobile/src` (`63`), `gateway/src` (`7`), `packages/shared-messaging/src` (`5`), `services` (`99`), `infra` (`19`) → **`0` broken relative imports**.
- **Unreferenced Source Files (`frontend`, `admin`, `mobile`):**
  - `frontend/src`: **`0`** (`82` files checked)
  - `admin/src`: **`0`** (`25` files checked)
  - `mobile/src`: **`0`** true dead roots (`RootNavigator.tsx` is rendered directly by [App.tsx](file:///d:/Healthcare/mobile/App.tsx)).

---

## 2. Dependency Hygiene & Toolchain Safety Audit

### 2.1 Unused Production Dependencies Removed (`7` Package Cleanups)
Verified via codebase AST/string usage scan across `src/`, `tests/`, `prisma/`, config files, and Dockerfiles:
1. **`frontend` (`-1` unused prod package, `1` dev placement fix):**
   - Removed `"firebase": "^12.19.0"` from `dependencies` (`-84` transitive packages).
   - Moved `"@types/leaflet": "^1.9.22"` from `dependencies` → **`devDependencies`** (keeps `leaflet` in runtime `dependencies` for `ProviderDestinationMap.tsx` and keeps `tsc -b` intact).
2. **`6` Microservices (`zod` removed cleanly):**
   - Confirmed `0` imports of `zod` in: `directory-service`, `booking-dispatch-service`, `payment-ledger-service`, `media-document-service`, `notification-realtime-service`, and `compliance-support-service`. Uninstalled `zod` from all `6`.
   - Verified `zod` IS actively imported and **retained** in `gateway`, `identity-service`, and `catalog-pricing-service`.

### 2.2 Critical Dependencies Explicitly Protected (`Do NOT Remove`)
- **`mobile` `react-native-screens` (`~4.30.1`):** Flagged by naive text search because `mobile/src/` does not import it directly by name, **but required at runtime by `@react-navigation/native-stack`**. Explicitly **preserved**.
- **`mobile` `@expo/ngrok` (`^4.1.3`) & `typescript` (`~6.0.3`):** Retained in `devDependencies` for `expo start --tunnel` and TypeScript checking.
- **`frontend` `leaflet` (`^1.9.4`) & `@types/leaflet` (`^1.9.22`):** Actively used by `frontend/src/components/ProviderDestinationMap.tsx`. Preserved (`@types/leaflet` placed cleanly in `devDependencies`).
- **`services/*` `prisma@6.19.3` & `@prisma/client@6.19.3`:** Verified schema generation & TypeScript builds pass cleanly across all `8` microservices (`prisma generate && tsc`, exit `0`).
- **`mobile` `expo@58.0.22` & `react-native@0.88.1` Metro Toolchain:** Verified full Metro JavaScript/Hermes bundle export succeeds for both **Android (`1133 modules`, `3.8MB`)** and **iOS (`1136 modules`, `3.8MB`)**, and live Expo Go `:8081` remains `packager-status:running`.

---

## 3. Post-Cleanup Full Verification Counts

| Verification Gate | Executed | PASS | FAIL | BLOCKED | PENDING | Evidence |
|---|---:|---:|---:|---:|---:|---|
| **TypeScript Compiles & Production Builds** (`shared-messaging`, `gateway`, `8` services `prisma generate && tsc`, `backend tsc`, `frontend build`, `admin build`, `mobile tsc`, Android Metro `.hbc`, iOS Metro `.hbc`) | 16 | **16** | **0** | 0 | 0 | All compiles, Vite builds (`12.06s` / `8.02s`), & Expo exports (`1133`/`1136` modules) exited `0` |
| **Automated Test Suites** (`gateway` unit/security/3 E2E, `shared-messaging`, `8` services + 2 optional-config, `infra/migrations` `96/96`, `infra` node tests `11/11`, `mobile` pricing `4/4`) | 21 | **21** | **0** | 0 | 0 | All `100%` passing after final edits |
| **Dependency, Hygiene & Infra Verification** (`npm audit --omit=dev` across `13` workspaces, `9/9` `npm ls` lockfile consistency, `300`-file import integrity, `0` dead web/admin/mobile roots, `dev`/`prod` Compose valid, `33/33` DB `[MATCH]` & `₹0.00`, `18/18` RMQ queues = `0`, `5/5` Docker volumes) | 9 | **9** | **0** | 0 | 0 | `69 -> 42` prod audit advisories (`0` critical anywhere) |
| **Phase 8.13 Android Physical-Device Testing** | 13 (+2 live) | **5** *(+2)* | **0** | 0 | **8** | Preserved paused; `:8081` & `:5000` live verified |
| **External Production Provisioning** | 0 | 0 | 0 | **5** | 0 | External VPS, TLS, live API keys/stores pending purchase |
