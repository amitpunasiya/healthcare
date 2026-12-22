# VITLOJAS – PHASE 8.16: SECURITY REMEDIATION REPORT

**Date:** 2026-12-21  
**Scope:** Forensic assessment of all `42` remaining production npm advisories (`35 HIGH`, `7 MODERATE`) reported at the end of Phase 8.15 across `13` active workspaces, safe non-breaking patching, hard runtime reachability verification, and complete regression verification.  
**Policy Enforced:** Zero major breaking upgrades (`prisma v7/v8`, `zod v4`, `bullmq v6`), zero destructive downgrades (`expo@52.0.49`), zero business logic/API changes, zero Git/MongoDB/Docker volume mutations.  
**Phase 8.13 Physical Android Device State:** Preserved **PAUSED** (**`5 PASS / 0 FAIL / 8 PENDING`**; `:8081` & `:5000` verified live).

---

## 1. Summary Counts (`PASS`, `FAIL`, `BLOCKED`, `PENDING`)

| Verification Category | Executed | PASS | FAIL | BLOCKED *(External Prod)* | PENDING *(Physical Device)* | Notes |
|---|---:|---:|---:|---:|---:|---|
| **1. Builds, TypeScript & Metro Exports** (`shared-messaging`, `gateway`, `8` services `prisma generate && tsc`, `backend tsc`, `frontend`, `admin`, `mobile tsc`, Android `.hbc` `3.8MB`, iOS `.hbc` `3.8MB`) | 16 | **16** | **0** | 0 | 0 | Re-run cleanly after `mobile` `semver` patch |
| **2. Automated Regression & Security Suites** (`infra` node `11/11`, `mobile` pricing `4/4`, `infra/migrations` `96/96` + `8/8` Prisma schemas, `optionalConfig` × 2, `gateway test:security` `5/5`, `shared-messaging`, `8/8` microservices, `gateway` unit + `test:e2e` + `test:e2e:m4` + `test:e2e:remaining`) | 21 | **21** | **0** | 0 | 0 | All `21/21` test files exited `0` |
| **3. Lockfile, Compose, DB & Queue Health** (`mobile` `npm ls`, `dev`/`prod` Compose valid, `reconcile` `33/33 [MATCH]` & `₹0.00`, `18/18` RMQ queues = `0`, `5/5` Docker volumes) | 5 | **5** | **0** | 0 | 0 | `users` (`28`) ↔ `directory_user_refs` (`28`), `6/6` counters aligned |
| **4. Vulnerability Assessment & Safe Patching** (`42 -> 41` total; `0 CRITICAL`; hard runtime reachability proofs) | 13 workspaces | **13 audited** *(+1 safe patch)* | **0** | 0 | 0 | `41` unpatchable without breaking major/downgrade — all verified non-exploitable/mitigated |
| **5. Phase 8.13 Android Physical-Device Checklist** | 13 (+2 live) | **5** *(+2 live)* | **0** | 0 | **8** | Preserved paused as instructed |
| **6. External Production Provisioning** | 0 | 0 | 0 | **5** | 0 | VPS, TLS/VPN, live BlackSMS/Razorpay/S3/Stores pending external setup |

---

## 2. Phase 8.16 Remediation Executed

### 2.1 Safe Non-Breaking Patch Applied (`mobile` `-1` Moderate: `42 -> 41` Total)
- **Target:** `mobile` `semver` (`node_modules/semver` `7.8.5 -> 7.8.6` and nested Babel packages `6.3.1 -> 6.3.2` in `@babel/core` and `@babel/helper-compilation-targets`).
- **Command Executed:** `npm --prefix mobile update semver`
- **Impact:** Eliminated both `node-semver` ReDoS advisories (`1253088` range `<7.8.6`, `1253089` range `<6.3.2`) from `mobile` while preserving `expo@58.0.22`, `react-native@0.88.1`, `react@19.3.0`, Metro bundle hashes (`index-fc8393f1...hbc` / `index-bdf7dac1...hbc`), and `npm --prefix mobile ls --depth=0` (`exit=0`).
- **Mobile Production Audit Reduction:** `mobile` improved from `5` moderate → **`4` moderate, `0` high, `0` critical**.
- **Platform Total (`13` active workspaces, `--omit=dev`):** Reduced from `42` → **`41` (`0` CRITICAL, `35` HIGH, `6` MODERATE)** (`69 -> 41` cumulative from Phase 8.14 baseline).

### 2.2 Investigated & Intentionally Rejected Upgrades / Downgrades
1. **`expo@58.0.22 -> 52.0.49` / `glob@15` (`npm audit` suggestion):** Rejected — destructive major downgrade that would break Expo SDK 58 + React Native `0.88.1`. Even `expo@58.1.4` (`@expo/fingerprint@0.22.0`) still specifies `"minimatch": "^10.2.6"`, so bumping 133 `expo` packages inside the running `:8081` workspace would not eliminate `@expo/fingerprint` / `minimatch` without breaking SDK 58.
2. **`prisma@6.19.3 -> 7.x / 8.x`, `deepmerge-ts@8.0.0`, `effect@4.x`:** Rejected — `@prisma/config@6.19.3` pins `"deepmerge-ts": "7.1.5"` and `"effect": "3.21.0"` exactly; Prisma 7/8 is a breaking major rewrite (`prisma.config.ts`).
3. **`zod@3.25.76 -> 4.6.7`:** Rejected — Zod v4 breaks Zod v3 schema and error/type APIs (`ZodTypeAny`, `z.record(enum, ...)`).
4. **`bullmq@5.81.6 -> 6.9.0`:** Rejected — `bullmq@5.81.6` is the latest v5 release and pins `"semver": "7.8.5"` exactly; v6 is a breaking major bump.

---

## 3. Hard Runtime Reachability Evidence Established

1. **Android Exported Plain JS Bundle Scan (`index-3d8546a8aaaeaf2d15c8d478d064308a.js`, `2,796,323` bytes, `1133 modules`):**
   - `expo export --no-bytecode --platform android` followed by content verification confirmed **`0` occurrences** of `@expo/fingerprint`, `minimatch`, `semver`, `cross-spawn`, `shell-quote`, `node-forge`, `babel-preset-expo`, `expo/bin/cli`, and `glob` (`braceExpandMax`). Only patched `axios@1.22.0` (`4` hits) is bundled for HTTP transport.
2. **Prisma Runtime Verification (`@prisma/client@6.19.3`):**
   - Inspected `node_modules/@prisma/client/runtime/library.js`, `binary.js`, and `client.d.ts`: **zero** `require()`/`import` calls to `@prisma/config`, `deepmerge-ts`, or `effect` (`1` hit in `library.js`/`binary.js` is solely a serialized Prisma monorepo `package.json` metadata string). Verified `services/*/package.json` already keep `prisma` strictly in `devDependencies`.
3. **BullMQ Exact `semver` Call Inspection (`bullmq/dist/cjs/utils/index.js:220-221`):**
   - Confirmed `bullmq` ONLY calls `semver.valid(semver.coerce(currentVersion))` and `semver.lt(version, minimumVersion)` to check Redis's internal `redis_version` against minimum `5.0.0`; `semver.Range` (subject of ReDoS `1253088`) is never called on external/user input.
4. **Zod API Input Bounds Inspection:**
   - `gateway/src/app.ts` does not expose `validateBody` on public routes (retained on `httpProxy.ts` for gateway validation tests); `identity-service` (`express.json({ limit: '1mb' })`) only validates bounded scalars; `catalog-pricing-service` (`express.json({ limit: '1mb' })`) validates service/coupon DTOs behind `ADMIN` RBAC (`requireRoles('ADMIN')`).
