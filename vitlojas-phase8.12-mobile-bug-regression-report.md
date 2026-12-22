# VITLOJAS – PHASE 8.12: MOBILE BUG TRIAGE, FIXES & REGRESSION REPORT

**Date:** 2026-12-20  
**Unresolved Mobile Bugs:** `0` (`3` discovered mobile defects fixed & re-verified)

---

## 1. Confirmed Mobile Defects Fixed & Verified

| ID | Severity | File | Defect Found | Fix Applied | Post-Fix Verification |
|---|---|---|---|---|---|
| **MOB-001** | `HIGH` | [BookingDetailScreen.tsx](file:///d:/Healthcare/mobile/src/screens/customer/BookingDetailScreen.tsx) | Inline report Download button hardcoded ``http://localhost:5000/api/v1/reports/${rep._id}/download`` without Bearer auth—failing on physical Android/iOS devices (`localhost` refers to phone) and against Gateway (`401`). | Replaced with authenticated `api.get('/reports/' + reportId + '/signed-url', { params: { inline: false } })` + `Linking.openURL(signedUrl)` matching `MyLabReportsScreen.tsx`. | `phase812_mobile_api_runtime.mjs` + `tsc --noEmit` + `expo export` **PASS** |
| **MOB-002** | `HIGH` | [app.json](file:///d:/Healthcare/mobile/app.json) | Used `expo-location` & `expo-image-picker` at runtime yet omitted their plugins & iOS `infoPlist` usage strings (`NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`). | Added `expo-location` and `expo-image-picker` plugins plus required `ios.infoPlist` descriptions cleanly without duplicating Android location permissions in resolved manifest. | `expo config --json` + `expo export` (Android `1133`, iOS `1136` `.hbc`) **PASS** |
| **MOB-003** | `LOW` | [RootNavigator.tsx](file:///d:/Healthcare/mobile/src/navigation/RootNavigator.tsx) | `LabStackNavigator` (`LAB` owner personal bookings) registered `BookService` & `Cart` without `MyLabReports`. | Registered `MyLabReports` screen in `LabStackNavigator`. | `tsc -p mobile/tsconfig.json --noEmit` (`0` errors) + `expo export` **PASS** |

---

## 2. Final Post-Fix Cross-Platform Verification Matrix

| Check | Result | Output Highlights |
|---|---|---|
| `tsc -p mobile/tsconfig.json --noEmit` | **PASS (`0`)** | Zero TypeScript errors across Android & iOS code |
| `mobile/tests/labThresholdPricing.test.ts` | **PASS (`4/4`)** | `₹300` (charged), exact `₹350` (charged), `₹351` (FREE), global `₹30` fee |
| Live Expo Go LAN Dev Server (`:18081`) | **PASS** | `/status` running, Android & iOS manifests `200`, Android & iOS `.bundle` `7.91 MB` |
| Production Hermes Export (`expo export`) | **PASS (`exit 0`)** | Android `1133` modules (`3.8MB .hbc`), iOS `1136` modules (`3.7MB .hbc`) |
| Mobile Gateway API Contract Suite (`phase812_mobile_api_runtime.mjs`) | **PASS (`exit 0`)** | `/api/health`, Auth, 5 KM `/labs`, `₹350`/`₹351` cart, Provider toggle/settlements, `/reports/:id/signed-url` |
| `frontend` & `admin` Vite Production Builds | **PASS (`FE=0`, `ADM=0`)** | `1678` web modules (`8.13s`), `1591` admin modules (`6.64s`) |
| Staging Database Reconciliation & Volumes | **PASS (`RECON_EXIT=0`)** | `33/33 [MATCH]`, `6/6` counters, `₹0.00` variance, `5/5` Docker volumes |
