# Vitlojas — Modern Healthcare Marketplace Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18+-61dafb.svg)](https://reactjs.org/)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-black.svg)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020.svg)](https://expo.dev/)
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)]()

Vitlojas is a full-stack on-demand home healthcare marketplace ecosystem connecting verified patients and families with certified healthcare professionals (physiotherapists, occupational therapists, elder care nurses, caregivers, and diagnostic labs) across India.

---

## 🏗️ Architecture Overview

The Vitlojas monorepo is organized into dedicated applications:

| Directory | Purpose | Stack |
| :--- | :--- | :--- |
| **`backend/`** | Core REST API, WebSockets & Background Tasks | Express, TypeScript, MongoDB Atlas (Mongoose), Socket.io, Firebase Auth, Razorpay |
| **`frontend/`** | Customer & Healthcare Provider Web Application | React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons |
| **`admin/`** | System Command Center & Operations Dashboard | React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons |
| **`mobile/`** | Cross-Platform Native Mobile Application | React Native 0.88, Expo SDK 58, React Navigation, Axios |

---

## 🚀 Quick Start & Local Setup

### Prerequisites
* **Node.js** >= 20.x
* **npm** >= 10.x
* **MongoDB** (Local instance or MongoDB Atlas cluster)
* **Expo Go** app on Android/iOS (for mobile testing)

---

### 1. Backend Service

```bash
cd backend
cp .env.example .env
# Configure your local MongoDB connection and JWT secret in .env
npm install
npm run dev
```
The API server starts on `http://localhost:5000/api/v1`.

### 2. Customer & Provider Web App

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Available at `http://localhost:5173`.

### 3. Admin Command Center

```bash
cd admin
cp .env.example .env
npm install
npm run dev
```
Available at `http://localhost:5174`.

### 4. Mobile Application (Expo SDK 58)

```bash
cd mobile
cp .env.example .env.local
# Set your PC's active LAN IPv4 in .env.local (e.g. EXPO_PUBLIC_SERVER_IP=192.168.1.x)
npm install
npx expo start --lan --port 8081
```
Scan the terminal QR code using **Expo Go** on your physical device.

---

## 🔒 Security & Environment Architecture

* **Zero Hardcoded Credentials:** All credentials (database connection strings, API keys, private keys, tokens) are isolated in local `.env` and `.env.local` files, strictly excluded from version control via `.gitignore`.
* **Template Configuration:** Safe `.env.example` templates are maintained in every service directory.
* **Role-Based Access Control (RBAC):** Strict separation between `CUSTOMER`, `PROVIDER`, and system `ADMIN` roles.
* **OTP Phone Authentication:** Customer and Provider logins operate strictly via verified mobile phone OTP.

---

## 📄 License & Proprietary Rights

Copyright © 2026 Vitlojas Healthcare Marketplace. All Rights Reserved.

