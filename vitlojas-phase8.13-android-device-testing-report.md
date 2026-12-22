# VITLOJAS – PHASE 8.13: PHYSICAL ANDROID DEVICE ACCEPTANCE TESTING REPORT

**Date:** 2026-12-20  
**Expo Go Connection URL:** `exp://192.168.29.14:8081`  
**Detected Active Wi-Fi LAN IPv4:** `192.168.29.14` (`Wi-Fi`: `sindhu 3`, `Subnet 255.255.255.0`)  
**Backend API Target:** `http://192.168.29.14:5000/api/v1` (`200 OK` local check)  
**Mode:** Physical Android Device Manual Acceptance In Progress (`5` User-Confirmed PASS / `8` Remaining PENDING — Zero Unverified Claims)

---

## 1. Automated Server & LAN Verification (`PASS`) vs. Manual Device Results (`5 PASS / 8 PENDING`)

| Category | Checks | PASS | FAIL | PENDING *(Awaiting Physical Phone Execution)* | Evidence / Notes |
|---|---|---:|---:|---:|---|
| **1. Dynamic LAN IP & Network** | Active Wi-Fi IPv4 detected (`192.168.29.14`), synced with `mobile/.env.local` | **PASS (`2/2`)** | `0` | `0` | Automated: Matches `ipconfig` Wireless LAN adapter Wi-Fi |
| **2. Live Expo Go Server** | Metro daemon live on `:8081`, `/status` (`packager-status:running`), Android manifest (`200`, `Vitlojas`), Android JS bundle (`200`, `8,296,228` bytes) | **PASS (`4/4`)** | `0` | `0` | Automated: Probed live via `http://192.168.29.14:8081/` |
| **3. Local Backend API Readiness** | `:5000` listening, `http://192.168.29.14:5000/api/health` (`200 OK`) | **PASS (`2/2`)** | `0` | `0` | Automated: JSON `{ status: "ok" }` |
| **4. Physical Android Device Manual Tests (`5/13` Done)** | **PASS (`5`):** Launch/Nav/Backend (`1`), Customer Login/Dashboard (`2`), Customer Physio Booking Request (`3`), Lab Cart & ₹350/₹351 (`4`), Lab Search/Details/Tests (`5`) • **PENDING (`8`):** Customer Profile/Settings (`6`), Provider Login/Dashboard (`7`), Provider Availability (`8`), Accept/Reject (`9`), Start OTP/Completion (`10`), GPS/Location (`11`), Camera/Image-Picker (`12`), Network Recovery/Reload (`13`) | **`5`** | `0` | **`8`** | **User-Confirmed Physical Android Expo Go Results** (see progress doc below) |
| **TOTAL** | **`21` Phase 8.13 Items (`8` Automated + `13` Physical Device)** | **`13`** | **`0`** | **`8`** | **Physical Device Breakdown: `5 PASS`, `0 FAIL`, `8 PENDING`** |

> [!WARNING]
> **Windows Firewall Notice (`Public` Wi-Fi Profile Detected):** `Get-NetConnectionProfile` reports `sindhu 3 (Wi-Fi)` is currently set to **`Public`**. If Expo Go on your phone hangs on *"Opening project..."* or shows *"Network Unreachable"*, switch Windows Wi-Fi `sindhu 3` to **`Private`** in *Settings → Network & Internet → Wi-Fi → sindhu 3 → Network profile type → Private* (or allow inbound TCP ports `8081` and `5000` for `node.exe`).

---

## 2. Expo Go QR Code & Quick Connect Instructions

```
█▀▀▀▀▀▀▀█▀████▀▀███▀▀▀▀▀▀▀█
█ █▀▀▀█ ██ ▀█▀▄ ▀██ █▀▀▀█ █
█ █   █ █  ▀▄ ▀▀▄ █ █   █ █
█ ▀▀▀▀▀ █ █▀█ ▄ ▄ █ ▀▀▀▀▀ █
█▀███▀█▀▀ ▀  ▀ ▀▀█▀▀▀▀▀██▀█
█▀ ▀█▄▀▀█▄ ▀▀█▄▄██ █ ▀▀▀▄██
█▄▄ ▀█ ▀ ▄ ▄█▄▀▀▄▄██▄ ▄ ▄██
█▄█▀ █▀▀ ▀ █▀ ▀ █▄ ▄█ ▀▀▄██
█▀▀▄█▄▄▀▀█ █▄▀ █▀▀▀▀ ▀▄▀▀▀█
█▀▀▀▀▀▀▀█ ▀ ██▄▄█ █▀█ ▄▄███
█ █▀▀▀█ █▀▄ ▀▄▀ █ ▀▀▀ █▀█ █
█ █   █ ██▄▀▀ ▀▀▀█  ▄▄▄█▀▄█
█ ▀▀▀▀▀ █▀▀▀▄▀ █  █▄▀ ▀▀ ▀█
▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀
```

- **Expo Go Direct URL:** `exp://192.168.29.14:8081`
- **Same Wi-Fi Requirement:** Connect your Android phone to **`sindhu 3`**.
- **Steps:** Open **Expo Go** (SDK 58 compatible) → tap **Scan QR code** (or **Enter URL manually** -> `exp://192.168.29.14:8081`) → verify the login screen bottom connection status shows `Connected`.

---

## 3. Companion Checklist & Progress Tracker

- [vitlojas-phase8.13-android-manual-testing-progress.md](file:///d:/Healthcare/vitlojas-phase8.13-android-manual-testing-progress.md)
- [vitlojas-phase8.13-mobile-manual-test-checklist.md](file:///d:/Healthcare/vitlojas-phase8.13-mobile-manual-test-checklist.md)
