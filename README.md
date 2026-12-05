# QuickEstate — Instant 5-Minute Indian Real Estate Marketplace

QuickEstate is a full-stack real estate marketplace connecting homebuyers, verified agents/brokers, builders, property owners, and site-visit transportation coordinators across **Bengaluru, Hyderabad, Pune, and Mumbai** (with zero-code city expansion from the Admin Portal).

## Key Architecture & Features

- **5-Minute Reservation Engine**: Transaction-safe unit locking (`SELECT ... FOR UPDATE` + partial unique index on active holds), configurable fixed or percentage reservation policies (`booking_policies`), server-side Razorpay signature & webhook verification, and mandatory seller inventory authorization before final confirmation.
- **3-Outcome Refund & Approval Workflow**:
  - **Approve Property**: Advances booking to `accepted`, accrues commission, connects buyer to builder/agent.
  - **Reject Property**: Captures reason, notifies seller/agent, initiates eligible refund.
  - **Cancel Booking**: Applies only explicitly disclosed cancellation terms and logs settlement timeline.
- **Role-Based Portals**:
  - **Public Discovery (`/`, `/explore`, `/properties/[slug]`, `/compare`)**: Advanced 17-filter search, Grid/List/Map-List split view, unit selector, RERA verification badges, privacy-protected addresses.
  - **Customer Dashboard (`/dashboard`)**: Saved homes, active & past bookings, site-visit calendar, transportation requests, payment receipts, refund tracking, notifications, and support tickets.
  - **Agent Portal (`/agent`)**: KYC/RERA document submission, property creation, 7-stage Lead CRM, reservation confirmations, visit scheduling, and commission ledger.
  - **Builder & Owner Portal (`/builder`)**: RBAC-protected unit pricing & availability control, bulk CSV property import (`/api/builder/import-csv`), reservation approvals, and commission statements.
  - **Super Admin Panel (`/admin`)**: Real PostgreSQL KPIs, verification queue, dynamic city/locality management, configurable booking policies, promotional campaigns, financial CSV export, and immutable `audit_logs`.
- **Mobile App (`/mobile`)**: React Native + Expo TypeScript app sharing the backend APIs with bottom navigation (`Home`, `Explore`, `Saved`, `Bookings`, `Profile`) and EAS build configuration for Android APK/AAB & iOS.

---

## 1. Installation Steps

```bash
git clone <repo-url>
cd ranarangam
npm install
cp .env.example .env.local
```

## 2. Environment Variables

Configure `.env.local` (see [`.env.example`](.env.example)):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (`postgresql://...`) or `pglite://.local-pgdata` for zero-setup local dev |
| `AUTH_SECRET` | Minimum 32-character secret for HMAC-SHA256 session tokens & OTP hashing |
| `ENABLE_SANDBOX_MODE` | Set `true` for beta sandbox testing (sandbox OTP / test payment simulation). **Set `false` in production** |
| `AUTO_SEED_DEMO` | Automatically seeds clearly labeled demo data on an empty database |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Razorpay Indian payment gateway credentials |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Maps Platform key (falls back to interactive coordinate map when unset) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 customer sign-in |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Transactional emails |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Firebase Cloud Messaging push alerts |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Business Cloud API |
| `UBER_CLIENT_ID` / `UBER_CLIENT_SECRET` / `RAPIDO_API_KEY` | Optional commercial cab dispatch APIs |

## 3. Database Setup & Migrations

### Option A: Zero-Config Embedded PostgreSQL (Local Dev)
By default, `DATABASE_URL=pglite://.local-pgdata` runs an embedded PostgreSQL engine automatically on first boot.

### Option B: Managed PostgreSQL / Docker Postgres
```bash
docker compose up -d postgres
# Set DATABASE_URL=postgresql://quickestate:quickestate_dev_password@localhost:5432/quickestate in .env.local
npm run db:migrate
npm run db:seed
```

The schema in [`db/migrations/001_init.sql`](db/migrations/001_init.sql) includes all 31 normalized tables (`users`, `customer_profiles`, `agents`, `builders`, `property_owners`, `organizations`, `properties`, `property_images`, `property_videos`, `property_amenities`, `property_inventory`, `cities`, `locations`, `booking_policies`, `bookings`, `booking_status_history`, `payments`, `refunds`, `appointments`, `transportation_requests`, `leads`, `commissions`, `subscriptions`, `notifications`, `reviews`, `complaints`, `verification_documents`, `audit_logs`, `saved_properties`, `otp_challenges`, `promotional_campaigns`).

## 4. Local Development

```bash
npm run dev
```
Open `http://localhost:3000`.

### Demo Accounts (When `AUTO_SEED_DEMO=true`)
Password for all demo accounts: `QuickEstate@2026` (or use the top-bar Demo Role switcher in sandbox mode):
- Customer: `aarav.sharma@demo.quickestate.in`
- Agent: `priya.nair@demo.quickestate.in`
- Builder: `prestige.demo@demo.quickestate.in`
- Owner: `meera.iyer@demo.quickestate.in`
- Super Admin: `admin@demo.quickestate.in`

## 5. Automated Testing

```bash
npm test
npm run typecheck
npm run build
```

## 6. Deployment Instructions (Vercel + Managed PostgreSQL)

1. Provision a Managed PostgreSQL database (Neon, Supabase, or AWS RDS) and set `DATABASE_URL`.
2. Run `npm run db:migrate` against production PostgreSQL.
3. Configure production environment variables in Vercel (`AUTH_SECRET`, `RAZORPAY_*`, `RESEND_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `ENABLE_SANDBOX_MODE=false`).
4. Deploy with `vercel --prod` (Next.js App Router + API routes).
5. Register `https://<your-domain>/api/webhooks/razorpay` in the Razorpay Dashboard for `payment.captured` and `order.paid` events.

## 7. Mobile App Build Instructions (Android APK/AAB & iOS)

```bash
cd mobile
npm install
npx expo start
# Set EXPO_PUBLIC_API_URL=https://<your-deployed-quickestate-domain>
npx eas build --platform android --profile preview     # Android APK
npx eas build --platform android --profile production  # Play Store AAB
npx eas build --platform ios --profile production      # iOS App Store IPA
```

## 8. Integration Readiness & Legal Notice

- External integrations without credentials are explicitly reported as **Not Yet Active** in `/admin` and never fabricate live payments, live cab tracking, SMS delivery, or verified compliance badges.
- Before accepting real customer funds in production, obtain qualified Indian legal review of your Booking Agreement, RERA disclosures, Refund Policy, and DPDP Act privacy notices.
