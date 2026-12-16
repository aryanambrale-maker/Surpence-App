# Surpence — Digital Wallet & Google Play Balance Bridge

**Surpence** is a full-stack fintech wallet application built with **React, Tailwind CSS, Express.js, and PostgreSQL**. It converts Google Play Store balances into an in-app wallet currency (**1 INR = 1 Surpence**) featuring instant 0%-fee peer-to-peer (P2P) transfers, bank/UPI withdrawals with a configurable platform fee engine, 4-digit PIN security, PAN KYC verification tiers, and a role-separated Admin Command Center.

> **Disclaimer:** This repository is an architectural prototype and educational fintech build running in **local simulation mode** by default. Launching a real-money wallet publicly requires compliance with Google Play Developer Policies, RBI Prepaid Payment Instrument (PPI) regulations, Indian data localization norms, and live Google Play Billing / RazorpayX merchant credentials.

---

## Key Features

### Customer Wallet Portal (`role: "user"`)
* **Google Play Balance Conversion:** Simulates Google Play In-App Billing token verification and atomically credits `1 Surpence` per `1 INR`.
* **Instant P2P Transfers:** Send Surpence to other registered `@surpence` wallet IDs at 0% fee inside an atomic PostgreSQL transaction.
* **Bank & UPI Withdrawals:** Request UPI or IMPS bank payouts with live platform commission calculation (default 30% conversion/gateway fee) and automated balance locking.
* **4-Digit Security PIN:** Required for authorizing P2P transfers and bank withdrawals.
* **KYC Tier Limits:** Unverified accounts are capped at `1,000 SP` per withdrawal; submitting a PAN number for admin verification unlocks `25,000 SP` limits.
* **Full Transaction Ledger:** Unified history tracking Play Store deposits, P2P transfers, pending bank payouts, and UTR settlement references.

### Admin Operations Console (`role: "admin"`)
* **Strict Role Separation:** Protected by signed token authentication (`requireAuth` + `requireAdmin`) so regular users never see admin controls.
* **Payout Approval Queue:** Approve pending UPI/IMPS withdrawal requests (with RazorpayX integration support and UTR generation) or reject them to automatically refund Surpence back to the user's wallet.
* **KYC Verification Desk:** Review and approve/reject user PAN submissions.
* **Platform Revenue Analytics:** Real-time tracking of retained platform commission profit and net INR disbursed.

### Database & Security Architecture
* **Double-Spend Protection:** Uses PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) inside `BEGIN ... COMMIT` transactions for all withdrawals and P2P transfers.
* **Anti-Replay Token Checks:** Prevents duplicate redemption of the same Google Play `purchaseToken`.
* **Zero-Dependency Auth:** Password hashing, PIN verification, and token signing built using Node's native `crypto` module (HMAC-SHA256).

---

## Tech Stack

* **Frontend:** React, Vite, Tailwind CSS v4, Lucide React
* **Backend:** Node.js, Express.js, `pg` (node-postgres)
* **Database:** PostgreSQL
* **External Integrations (Production-Ready Hooks):** Google Play Developer API (`androidpublisher` v3), RazorpayX Composite Payouts API

---

## Project Structure

```text
surpence/
├── surpence-wallet/          # React + Vite + Tailwind CSS frontend
│   ├── src/
│   │   ├── App.jsx           # Role-separated User Wallet & Admin Console
│   │   └── index.css         # Tailwind CSS v4 import
│   ├── postcss.config.js
│   └── package.json
│
├── surpence-backend/         # Express.js + PostgreSQL API server
│   ├── server.js             # Auth, Wallet, P2P, KYC & Admin APIs + auto-schema
│   ├── .env                  # Database & API environment variables (not committed)
│   └── package.json
│
└── README.md
```

---

## API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Create a new user wallet with a 4-digit PIN |
| `POST` | `/api/auth/login` | Public | Authenticate user/admin and return signed token |
| `GET` | `/api/wallet/me` | User | Fetch wallet balance, deposits, payouts, and P2P history |
| `POST` | `/api/google-play/verify` | User | Verify Play purchase token & credit Surpence (1:1 INR) |
| `POST` | `/api/wallet/transfer` | User | Atomic P2P Surpence transfer (PIN required) |
| `POST` | `/api/wallet/kyc` | User | Submit PAN number for KYC verification |
| `POST` | `/api/wallet/withdraw` | User | Lock balance, calculate fee, and queue Bank/UPI payout |
| `GET` | `/api/admin/dashboard` | Admin | Fetch revenue stats, pending payouts, and KYC queue |
| `POST` | `/api/admin/approve-payout` | Admin | Disburse payout via RazorpayX or reject & refund |
| `POST` | `/api/admin/approve-kyc` | Admin | Approve or reject pending user PAN KYC |

---

## Local Setup & Installation

### Prerequisites
* [Node.js](https://nodejs.org/) (v18+ recommended)
* [PostgreSQL](https://www.postgresql.org/) running locally

### 1. Create the PostgreSQL Database
Open your terminal or `psql` shell and create the database:
```sql
CREATE DATABASE surpence;
```

### 2. Setup & Run the Backend (`surpence-backend`)
```bash
cd surpence-backend
npm install
```

Create a `.env` file inside `surpence-backend/`:
```env
PORT=4000
DATABASE_URL=postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/surpence
ADMIN_SECRET_KEY=surpence_jwt_secret_2026
MOCK_EXTERNAL_APIS=true
```

Start the Express server (this automatically initializes all PostgreSQL tables and seeds demo accounts):
```bash
node server.js
```

### 3. Setup & Run the Frontend (`surpence-wallet`)
Open a second terminal window:
```bash
cd surpence-wallet
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Demo Accounts (Seeded Automatically)

| Role | Email | Password | Wallet PIN |
| :--- | :--- | :--- | :--- |
| **Customer 1** | `rahul@surpence.app` | `user123` | `1234` |
| **Customer 2** | `aarav@surpence.app` | `user123` | `1234` |
| **Master Admin** | `admin@surpence.app` | `admin123` | `1234` |

---

## Roadmap for Production Deployment
- [ ] Package `surpence-wallet` into a native Android `.aab` using **Capacitor** for live Google Play Billing v8+ integration.
- [ ] Connect live **RazorpayX** payout credentials and server IP allowlisting.
- [ ] Migrate local PostgreSQL to a managed **India-region** cloud PostgreSQL instance (e.g., Mumbai region) to comply with RBI data localization directives.
- [ ] Add automated OTP verification and refresh token rotation.
