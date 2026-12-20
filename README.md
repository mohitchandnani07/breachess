# CYBERSHIELD — AI-Powered Cybersecurity & Digital Privacy Protection Platform

A full-stack, production-quality cybersecurity SaaS web application and installable **Progressive Web App (PWA)** built with **React, Vite, TypeScript, Tailwind CSS, Recharts, Node.js, Express, TypeScript, and MongoDB/Mongoose**.

> **Zero Fake Results Guarantee**
> - Missing third-party API keys never return fabricated "SAFE" verdicts.
> - Email breach checks return `CHECK UNAVAILABLE` when `HIBP_API_KEY` is absent or fails.
> - Missing scan categories in the Security Score earn `0` confirmed points until assessed.
> - Passwords entered into the Analyzer, Generator, or Local Audit **never leave your browser**.
> - Uploaded files for SHA-256 / VirusTotal lookup are hashed in memory only, never saved to disk, never exposed, and never executed.
> - All outbound URL/website/SSL checks run behind strict **SSRF protection** (private IP blocking, DNS resolution validation, manual redirect re-validation).

---

## Tech Stack

- **Frontend (`/client`)**: React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router v7, Recharts, Lucide Icons, `jsQR` (local QR decoding), Web App Manifest + Service Worker (PWA).
- **Backend (`/server`)**: Node.js, Express 4, TypeScript, Zod validation, Helmet, CORS, `express-rate-limit`, `bcryptjs`, JWT (`HttpOnly` cookies + Bearer), `multer` (memoryStorage), `pdfkit` (PDF generation), `nodemailer` (SMTP).
- **Database**: **MongoDB with Mongoose** (`MONGODB_URI`). For instant zero-setup local development when `MONGODB_URI` is not set, the server automatically logs a notice and uses a persistent local JSON store (`server/data/cybershield-db.json`). In production, configure `MONGODB_URI` (e.g., MongoDB Atlas).

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `.env.example` to `server/.env` and customize as needed:
```bash
cp .env.example server/.env
```
Minimum recommended for local testing:
- Leave `MONGODB_URI` empty for local JSON persistence **or** paste your MongoDB Atlas connection string.
- Set `JWT_SECRET` to a strong random string (required in production).
- Optionally set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` to auto-seed an initial administrator account on first start.

For the frontend (`client/.env` — optional when using Vite dev proxy):
```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Run Both Frontend & Backend
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

### 4. Production Build
```bash
npm run build
npm run start
```

---

## Module Overview

1. **Authentication & Account Lifecycle**: Register, login, logout, forgot/reset password, email verification, change password, profile/theme/privacy settings, personal data export (JSON), permanent account deletion, optional Google OAuth 2.0.
2. **Main Dashboard**: Real user metrics, 14-day scan trend chart, verdict distribution chart, module breakdown bar chart, active alerts, recent scans, personalized recommendations.
3. **Email Data Breach Checker**: Multi-email check (up to 10) via Have I Been Pwned API v3 (`SAFE` / `BREACH DETECTED` / `CHECK UNAVAILABLE`).
4. **Password Security Lab (100% Local)**:
   - Strength analyzer (entropy, common passwords, dictionary words, leet normalization, repeats, sequences, keyboard walks, crack-time estimate with explicit assumptions).
   - Smart generator (CSPRNG random passwords & memorable passphrases, batch generation, exclude similar chars).
   - Multi-password local reuse & pattern audit (only metadata summary score can optionally be sent to the dashboard).
5. **Phishing Email Detector**: Rule-based detection (urgency, fake login, sensitive data requests, impersonation, embedded URLs) + optional Google Gemini / OpenAI explanation.
6. **Malicious URL Scanner**: Format validation, lexical/structural heuristics, SSRF-guarded redirect tracing, optional VirusTotal v3 reputation.
7. **Website Security Scanner**: Authorized passive inspection — HTTPS, HSTS/CSP/X-Frame-Options/X-Content-Type-Options/Referrer-Policy/Permissions-Policy, cookie flags (`Secure`, `HttpOnly`, `SameSite`), TLS summary.
8. **SSL Certificate Checker**: Validity, trust errors, expiry countdown, issuer, protocol, SAN domain matching, SHA-256 fingerprint.
9. **DNS Security Checker**: `A`, `AAAA`, `MX`, `NS`, `TXT`, `SPF`, `DMARC`, and optional `DKIM` selector inspection.
10. **IP Reputation Checker**: IPv4/IPv6 validation, range classification, reverse DNS, AbuseIPDB v2 or VirusTotal v3 threat intelligence.
11. **File Security Scanner**: In-memory SHA-256 checksum, risky extension warning, optional VirusTotal hash lookup. Max 10 MB.
12. **QR Code Safety Scanner**: Client-side image decoding (`jsQR`), URL safety warnings, copy safely without auto-opening.
13. **Personal Cybersecurity Score (0–100)**: Transparent formula covering 5 weighted categories with honest coverage percentage.
14. **2FA Guide**: Passkeys, hardware keys, authenticator apps, backup codes, and platform setup instructions.
15. **Cybersecurity Awareness Quiz**: 6 topics, 3 difficulties, optional timer, instant explanations, persisted attempts, printable certificate result view.
16. **Cybersecurity News**: Live trusted RSS feeds (CISA Advisories, The Hacker News, BleepingComputer) + optional NewsAPI.org, category filtering, 15-minute cache.
17. **PDF Report Generator**: Branded server-generated PDF download (`pdfkit`) with zero passwords or secret keys.
18. **Scan History & Notifications**: Filtering by scan type & date, detail modal, delete/clear history, read/unread notification inbox.
19. **Admin Dashboard**: Strictly server-side RBAC (`requireAuth` + `requireAdmin`) with user management, role toggling, scan analytics, audit logs, and live API health status.

---

## API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server, DB driver & integration status |
| `GET` | `/api/auth/config` | Public | Feature flags (`googleOAuthEnabled`, `smtpEnabled`) |
| `POST` | `/api/auth/register` | Public | Create account (bcrypt hash + HttpOnly cookie) |
| `POST` | `/api/auth/login` | Public | Sign in |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | User | Get current authenticated profile |
| `POST` | `/api/auth/verify-email` | Public | Verify email with SHA-256 hashed token |
| `POST` | `/api/auth/resend-verification` | User | Re-send verification email (requires SMTP) |
| `POST` | `/api/auth/forgot-password` | Public | Request 1-hour password reset token |
| `POST` | `/api/auth/reset-password` | Public | Reset password with token |
| `POST` | `/api/auth/change-password` | User | Change local password |
| `PATCH` | `/api/auth/profile` | User | Update name & preferences |
| `POST` | `/api/auth/password-audit-summary` | User | Save metadata-only password audit score |
| `POST` | `/api/auth/recommendations` | User | Toggle completed security recommendation |
| `GET` | `/api/auth/export-data` | User | Download personal data as JSON |
| `DELETE` | `/api/auth/account` | User | Permanently delete account & records |
| `GET` | `/api/auth/google` | Public | Initiate Google OAuth 2.0 (if configured) |
| `GET` | `/api/dashboard` | User | Aggregated real metrics, charts & score |
| `POST` | `/api/scans/breach` | User | Email breach check (HIBP v3) |
| `POST` | `/api/scans/phishing` | User | Phishing analysis (rules + optional AI) |
| `POST` | `/api/scans/url` | User | URL heuristics, SSRF-safe redirects & VT |
| `POST` | `/api/scans/website` | User | Passive website header/cookie/TLS scan |
| `POST` | `/api/scans/ssl` | User | TLS certificate inspection |
| `POST` | `/api/scans/dns` | User | DNS, SPF, DMARC & optional DKIM check |
| `POST` | `/api/scans/ip` | User | IP validation & AbuseIPDB/VT lookup |
| `POST` | `/api/scans/file` | User | Multipart upload -> in-memory SHA-256 & VT |
| `POST` | `/api/scans/qr/record` | User | Save locally decoded QR scan metadata |
| `GET` | `/api/scans/score` | User | Security score breakdown & methodology |
| `GET` | `/api/scans/history` | User | Filterable scan history (`type`, `from`, `to`) |
| `DELETE` | `/api/scans/history/:id` | User | Delete single scan entry |
| `DELETE` | `/api/scans/history` | User | Clear all user scan history |
| `GET` | `/api/scans/report/pdf` | User | Download branded PDF security report |
| `GET` | `/api/news` | Public | Live cybersecurity RSS/NewsAPI feed |
| `GET` / `POST` | `/api/quiz/attempts` | User | List/save awareness quiz attempts |
| `GET` / `PATCH` / `DELETE` | `/api/notifications/*` | User | Notification inbox management |
| `GET` / `PATCH` / `DELETE` | `/api/admin/*` | Admin | Platform analytics, API health & user mgmt |

---

## Third-Party API Configuration Guide

All keys live exclusively in `server/.env` (never in frontend code):

1. **Have I Been Pwned (`HIBP_API_KEY`)**: Subscribe at https://haveibeenpwned.com/API/Key
2. **VirusTotal (`VIRUSTOTAL_API_KEY`)**: Free tier key at https://www.virustotal.com/gui/my-apikey (powers URL reputation, file SHA-256 lookup, and fallback IP intel).
3. **AbuseIPDB (`ABUSEIPDB_API_KEY`)**: Free tier key at https://www.abuseipdb.com/api (primary IP reputation engine).
4. **AI Phishing Explanations (`GEMINI_API_KEY` or `OPENAI_API_KEY`)**: Optional enhancement on top of the local rule engine.
5. **NewsAPI (`NEWS_API_KEY`)**: Optional supplement to the built-in public RSS feeds (CISA, The Hacker News, BleepingComputer).
6. **Google OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`)**: Create OAuth credentials in Google Cloud Console with redirect URI `{BACKEND_URL}/api/auth/google/callback`.
7. **SMTP Email (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`)**: Used for real email verification and password reset links (e.g., Resend, Brevo, Gmail App Password, or Mailgun).

---

## Deployment Guide

### Database (MongoDB Atlas)
1. Create a free M0 cluster at https://www.mongodb.com/atlas.
2. Create a database user and allowlist your backend host IP (or `0.0.0.0/0` with strong credentials).
3. Copy the connection string into `MONGODB_URI`.

### Backend (Render / Railway / Fly.io / VPS)
1. Deploy the `/server` directory (build command: `npm install && npm run build`, start command: `npm start`).
2. Set environment variables:
   - `NODE_ENV=production`
   - `JWT_SECRET=<64-char random hex>`
   - `MONGODB_URI=<atlas connection string>`
   - `CLIENT_URL=https://your-frontend.vercel.app`
   - `CORS_ORIGINS=https://your-frontend.vercel.app`
   - `TRUST_PROXY=1`
   - Optional API keys (`HIBP_API_KEY`, `VIRUSTOTAL_API_KEY`, `ABUSEIPDB_API_KEY`, etc.).

### Frontend (Vercel)
1. Import the repo into Vercel and set the **Root Directory** to `client`.
2. Build command: `npm run build` · Output directory: `dist`.
3. Add environment variable: `VITE_API_URL=https://your-backend-host/api`.
4. `client/vercel.json` handles SPA client-side routing rewrites automatically.

---

## License & Disclaimer
Built for educational, portfolio, and defensive security awareness purposes. Automated security checks assist risk awareness and cannot guarantee detection of every threat. Only scan websites you own or have explicit authorization to test.
