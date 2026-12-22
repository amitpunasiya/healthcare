# VITLOJAS – PHASE 8.12: MOBILE APP RUNTIME ACCEPTANCE TESTING REPORT

**Date:** 2026-12-20  
**Target Codebase:** `D:\Healthcare\mobile` (Expo SDK `58.0.0`, React Native `0.88.1`, React `19.3.0`, Hermes)  
**Mode:** Local/Staging Runtime, Bundler & API Acceptance (Zero real SMS/payments/push/emails, zero MongoDB/Docker/Git mutations)

---

## 1. Executive PASS / FAIL / BLOCKED Tally

| Domain | Scope | PASS | FAIL | BLOCKED *(Physical Device / OS Simulator / Live Credentials)* | Evidence & Notes |
|---|---|---:|---:|---:|---|
| **1. Expo Environment & Config** | `package.json`, `app.json`, `eas.json`, `start-lan.ps1`, `.env.local` (`192.168.29.14`), SDK `58.0.0` | **PASS** (`5/5`) | `0` | `0` | Active Wi-Fi IP (`192.168.29.14`) matches `.env.local` & `FALLBACK_SERVER_IP`; `expo config --json` clean |
| **2. Expo Go LAN & Metro Runtime** | Live Expo CLI dev server (`:18081`), Android/iOS manifests, Android/iOS dev bundles + Hermes export | **PASS** (`6/6`) | `0` | `0` | `/status` `running`, Android/iOS manifests `200`, dev `.bundle` (`7.91 MB`), Hermes `.hbc` (`3.8MB` / `3.7MB`) |
| **3. Android Runtime & APIs** | Gateway `/api/health`, Auth, 5 KM `/labs`, ₹350 vs ₹351 cart & checkout, Provider online/settlements, Report signed-URL | **PASS** (`6/6`) | `0` | **`2`** *(No local Android SDK/emulator or physical device touch/GPS test)* | Verified via Gateway `:15000` + `mobile/tests/labThresholdPricing.test.ts` (`4/4`) |
| **4. iOS Compatibility** | `ios.bundleIdentifier`, `infoPlist` permissions (`MOB-002`), iOS Metro manifest & Hermes `.hbc` bundle (`1136 modules`), iOS UA APIs | **PASS** (`4/4`) | `0` | **`3`** *(No macOS/Xcode iOS Simulator on Windows, no EAS `.ipa`, no physical APNs device)* | Honest OS boundary documented below |
| **5. Cross-Platform & DB Parity** | `frontend` & `admin` Vite builds, `mobile` `tsc`, `infra/migrations run reconcile`, `5/5` Docker volumes | **PASS** (`5/5`) | `0` | `0` | `FE_BUILD=0`, `ADM_BUILD=0`, `MOB_TSC=0`, `₹0.00` variance (`33/33 [MATCH]`) |
| **TOTAL** | **`31` Acceptance Criteria (`26` runnable locally, `5` external/hardware gated)** | **`26`** | **`0`** | **`5`** | **0 FAIL, 0 Unresolved Bugs** |

---

## 2. Expo Environment & File Hygiene Audit

- **Identity & SDK Preserved:** `app.json` (`name: "Vitlojas"`, `slug: "carepulse-mobile"`, `bundleIdentifier: "com.carepulse.healthcare"`, `android.package: "com.carepulse.healthcare"`), Expo CLI `58.1.18`, `eas.json` (`development`, `staging`, `production` targeting `https://vitlojas.com/api/v1`).
- **Resolved Expo Plugins (`expo config --json`):** `expo-notifications` (`58.1.7`), `expo-location` (`58.0.20`), `expo-image-picker` (`58.0.10`), `expo-asset` (`58.0.19`), `expo-status-bar` (`58.0.4`). *(Expo CLI notes minor patch update `58.0.22 -> ~58.1.4` available; untouched under freeze.)*
- **Network Discovery:** Active Wi-Fi IPv4 verified via `ipconfig` as `192.168.29.14`, matching `mobile/.env.local` and `mobile/src/api/client.ts:9`.
- **Duplicate / Obsolete Files Preserved (Zero Deleted):**
  1. `mobile/src/screens/common/ProfileScreen.tsx`: Legacy shared customer/provider profile component retained alongside dedicated `CustomerProfileScreen.tsx`, `ProviderProfileScreen.tsx`, `LabOwnerProfileScreen.tsx`, and `EmployeeProfileScreen.tsx`.
  2. `mobile/src/api/active_tunnel.json`: Empty localtunnel descriptor (`{"url":"","updatedAt":0}`) used safely as optional LAN failover.

---

## 3. Live Metro & API Runtime Verification Results

- **Live Expo Go Metro Server (`phase812_expo_dev_probe.mjs`):**
  - `http://192.168.29.14:18081/status` -> `packager-status:running`
  - Android Expo Go Manifest (`expo-platform: android`) -> `HTTP 200`, `app=Vitlojas`, `sdk=exposdk:58.0.0`
  - iOS Expo Go Manifest (`expo-platform: ios`) -> `HTTP 200`, `bundleId=com.carepulse.healthcare`
  - Android Dev Bundle (`platform=android&dev=true`) -> `HTTP 200` (`7.91 MB`)
  - iOS Dev Bundle (`platform=ios&dev=true`) -> `HTTP 200` (`7.91 MB`)
- **Post-Fix Production Hermes Export (`npx expo export --platform android --platform ios`):**
  - Android: `1133` modules -> `3.8MB` `.hbc` (`exit 0`)
  - iOS: `1136` modules -> `3.7MB` `.hbc` (`exit 0`)
- **Live Mobile API Contracts (`phase812_mobile_api_runtime.mjs` vs Gateway `:15000` & 8 Services):**
  - `/api/health` (`200` for `testServerConnection`), Android/iOS `/auth/me` & `/providers`, 5 KM `/labs?testIds=...`, `/cart/add` (`₹350` charged -> `₹351` FREE) & checkout (`201`), Provider availability toggle, `/settlements/my-earnings`, `/notifications`, and Lab report upload (`201`) -> Customer `/reports/:id/signed-url` (`200`, zero `localhost:5000`).

---

## 4. Untestable Physical-Device / Simulator Scope (`BLOCKED`)

Honest separation per Phase 8.12 rules:
1. **Android Emulator / Physical Device Runtime (`BLOCKED`):** Local Android SDK (`%LOCALAPPDATA%\Android\Sdk`, `C:\Android\Sdk`, `D:\Android`) and `adb`/emulator are not installed on this Windows machine. Live device Expo Go UI gestures, keyboard height transitions on hardware keyboards, and real GPS hardware lock require a physical Android device on Wi-Fi `192.168.29.14` (`start-lan.ps1`).
2. **iOS Simulator / Physical iPhone & EAS Native Builds (`BLOCKED`):** Windows cannot execute macOS Xcode / iOS Simulator natively; EAS cloud builds (`.aab` / `.ipa`), physical-device `FCM` / `APNs` push delivery, and Apple App Store / Play Store reviews remain pending Google Play & Apple Developer accounts.
3. **Companion Report:** [vitlojas-phase8.12-mobile-bug-regression-report.md](file:///d:/Healthcare/vitlojas-phase8.12-mobile-bug-regression-report.md)
