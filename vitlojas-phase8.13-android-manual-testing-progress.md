# VITLOJAS – PHASE 8.13: PHYSICAL ANDROID MANUAL TESTING PROGRESS

**Date:** 2026-12-20  
**Target Device Runtime:** Physical Android Phone via Expo Go (`exp://192.168.29.14:8081`)  
**Summary Counts:** **`5` User-Confirmed PASS** | **`0` FAIL** | **`8` PENDING** *(out of `13` manual device tests; `0` code/DB/Docker/Git changes made)*

---

## 1. User-Confirmed PASS (`5 / 13`)

| # | Test Scenario | Status | Verification Source |
|---:|---|---|---|
| 1 | App launch, navigation and backend connection | **PASS** | User-confirmed on physical Android phone |
| 2 | Customer login and home dashboard | **PASS** | User-confirmed on physical Android phone |
| 3 | Customer Physiotherapy booking request submission | **PASS** | User-confirmed on physical Android phone |
| 4 | Lab test cart and `₹350` / `₹351` pricing behavior | **PASS** | User-confirmed on physical Android phone |
| 5 | Lab search, lab details and available tests | **PASS** | User-confirmed on physical Android phone |

---

## 2. Remaining Manual Tests (`8 / 13` PENDING)

| # | Test Scenario | Status | Notes |
|---:|---|---|---|
| 6 | Customer profile and settings | **PENDING** | Verify Rapido-style profile menu, Customer profile, Policies, & Settings (no Change Password) |
| 7 | Provider login and dashboard | **PENDING** | Verify Provider OTP login & all `4` KPI summary cards |
| 8 | Provider online/offline availability | **PENDING** | Verify `ONLINE` / `OFFLINE` toggle persistence & feedback |
| 9 | Booking acceptance and rejection | **PENDING** | Verify Provider accepts/rejects request & customer contact privacy |
| 10 | Booking start OTP and completion | **PENDING** | Verify 4-digit Start OTP, `IN_PROGRESS` transition, completion & earnings/cash due |
| 11 | GPS and location permissions | **PENDING** | Verify Android foreground location prompt & "Use Current Location" resolution |
| 12 | Camera and image-picker permissions | **PENDING** | Verify Camera/Gallery permission prompts & photo/KYC preview upload |
| 13 | Network failure, recovery and app reload | **PENDING** | Verify offline banner when Wi-Fi toggled off, session recovery & Expo Go Reload |
