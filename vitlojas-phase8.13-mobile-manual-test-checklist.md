# VITLOJAS – PHYSICAL ANDROID DEVICE MANUAL TEST CHECKLIST (EXPO GO)

**Expo URL:** `exp://192.168.29.14:8081` | **Backend API:** `http://192.168.29.14:5000/api/v1` | **Progress:** `5 PASS` / `0 FAIL` / `8 PENDING`

---

| # | Test Area | Steps to Perform on Android Phone | Expected Pass Criteria | Result (`PASS/FAIL/PENDING`) |
|---:|---|---|---|---|
| 1 | **App Launch & Navigation** | Scan QR (`exp://192.168.29.14:8081`) in Expo Go; wait for bundle load. | Vitlojas branding, Login screen renders without red-box error; backend connectivity resolves cleanly. | `[x] PASS` *(User-Confirmed)* |
| 2 | **Customer Login & Home Dashboard** | Log in with staging Customer phone + OTP; inspect Customer Home & tabs. | Home services cards (Physiotherapy, OT, Elder Care, Blood Tests) load cleanly. | `[x] PASS` *(User-Confirmed)* |
| 3 | **Customer Physiotherapy Booking Request** | Select Physiotherapy and submit a booking request on Android. | Request submits and confirmation/searching state loads cleanly. | `[x] PASS` *(User-Confirmed)* |
| 4 | **Lab Test Cart & `₹350` / `₹351` Pricing** | Check Cart & BookServiceScreen at `<= ₹350` vs `₹351+` subtotal. | Subtotal `<= ₹350` charges visiting fee; subtotal `> ₹350` (`₹351+`) waives fee (`FREE`). | `[x] PASS` *(User-Confirmed)* |
| 5 | **Lab Search, Details & Available Tests** | Search Labs, inspect lab profile/details & test catalogue items. | Lab list, distance/details, and test catalogue display accurately. | `[x] PASS` *(User-Confirmed)* |
| 6 | **Customer Profile & Settings** | Tap Profile avatar/tab → Customer Profile Menu → Profile, Policies, & Settings. | Profile menu rows, Customer-only Policies, Logout modal, & No "Change Password" in Settings. | `[ ] PENDING` |
| 7 | **Provider Login & Dashboard** | Log in with staging Provider phone + OTP; view Home Dashboard. | All 4 KPI summary cards (`Today's Bookings`, `Today's Earnings`, `Pending Bookings`, `Due Payment`) open detailed sheets. | `[ ] PENDING` |
| 8 | **Provider Online/Offline Availability** | Toggle ONLINE / OFFLINE switch on `ProviderDashboardScreen`. | Switch persists across pull-to-refresh & displays feedback cleanly. | `[ ] PENDING` |
| 9 | **Booking Acceptance & Rejection** | View Pending booking request as Provider → Accept (and test Reject on a separate request). | Request accepted/rejected; Customer contact unlocks only after Accept. | `[ ] PENDING` |
| 10 | **Booking Start OTP & Completion** | Provider enters 4-digit Start OTP from Customer, starts visit (`IN_PROGRESS`), and completes visit. | OTP verified; no second OTP on completion; earnings/cash due update accurately. | `[ ] PENDING` |
| 11 | **GPS & Location Permissions** | Trigger **"Use Current Location"** in `BookServiceScreen` & active tracking. | Android prompts foreground location permission & resolves coordinates cleanly. | `[ ] PENDING` |
| 12 | **Camera & Image-Picker Permissions** | Open Profile Photo upload or KYC Document upload (`DocumentUploader` / `ProfilePhotoUploader`). | Android prompts Camera / Gallery permissions cleanly and shows preview thumbnail. | `[ ] PENDING` |
| 13 | **Network Failure, Recovery & App Reload** | Toggle phone Wi-Fi off (verify error message), re-enable Wi-Fi, then shake / tap **Reload** in Expo Go. | Clean offline error banner; session persists in AsyncStorage and recovers after Reload. | `[ ] PENDING` |

---

### Bug Reporting Template (If Any Screen Fails on Device)
If any check above fails on your Android phone, share:
1. **Checklist # & Role** (e.g. `#9 Booking Acceptance`)
2. **Steps to Reproduce** + screenshot / error text
3. **Metro / Backend Error Line**
