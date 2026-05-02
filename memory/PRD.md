# Flat-Mountain Casino PRD

## Problem Statement
User has a casino starter and approved building the recommended next step: a mobile-first luxury dark Vegas social casino MVP using Gold Coins and Sweeps Coins, focused first on Slots, with custom email/password login and Google login.

## Architecture
- Frontend: Expo SDK 54, React Native, expo-router entry at `/app/frontend/app/index.tsx`.
- Backend: FastAPI under `/api`, MongoDB via Motor, source at `/app/backend/server.py`.
- Database collections: `users`, `user_sessions`, `wallets`, `transactions`, `daily_claims`, `game_sessions`.
- Auth: custom email/password JWT sessions plus Emergent-managed Google OAuth session exchange through backend.

## User Personas
- Player: signs in, claims daily bonus, plays slots using GC/SC, views activity and rules.
- Operator/Admin future persona: monitors users, wallet ledger, purchases, redemptions, and compliance flags.

## Core Requirements
- Account creation/login with secure password hashing.
- Google login button and backend session exchange endpoint.
- Server-side Gold Coins and Sweeps Coins wallet.
- Daily bonus claim tracked once per UTC day.
- Backend-authoritative slots spin with balance validation and transaction ledger.
- Mobile luxury dark Vegas UI with wallet header, lobby, slots, store, activity, and responsible play screens.

## Implemented — 2026-05-02
- Built custom registration/login/logout, session persistence, `/auth/me`, and Google session exchange endpoint.
- Built wallet, daily bonus, transaction history, store package listing, and server-powered slots spin endpoints.
- Replaced Expo starter with mobile casino UI: onboarding auth, lobby, GC/SC wallet pills, daily bonus card, slots screen, store, activity, rules, bottom tabs.
- Added automated backend test file `/app/backend/tests/test_casino_api.py` and auth testing notes `/app/auth_testing.md`.
- Saved test credentials in `/app/memory/test_credentials.md`.
- Added admin role for `flatmountaincasino@gmail.com`, admin dashboard metrics, and manual redemption approve/deny review.
- Connected Stripe test checkout for GC packages using backend-defined package prices and `payment_transactions` records.
- Added Sweeps Coin redemption workflow with 10 SC minimum, compliance fields, offsite age-verification confirmation, SC hold, approval, denial/refund, and request history.
- Fixed regression issues from testing: safe pending payment-status fallback and readable validation errors.

## Testing Summary
- Self-tested backend via curl/register/login/me/daily bonus/GC spin/SC spin/transactions.
- TypeScript passed with `npx tsc --noEmit`.
- Screenshot tool verified preview register, daily bonus, slot open, and spin flow.
- Testing agent verified backend + frontend flows with 100% success in `/app/test_reports/iteration_1.json`.
- Follow-up regression tests for admin/redemptions/payments: self-tested `17 passed` across `/app/backend/tests/test_admin_redemption_payments.py` and `/app/backend/tests/test_casino_api.py`.

## Remaining Backlog
### P0
- Add location/eligibility controls for Sweeps Coins.
- Add webhook observability/admin payment audit detail screen.

### P1
- Add richer slot themes, paytable display, sound settings, and win celebration animations.
- Add limits, cooling-off, and self-exclusion settings.

### P2
- Add VIP tiers, missions, referrals, push notifications, and more game categories.
- Add fraud/risk checks and operator reporting exports.

## Next Tasks
1. Add location restrictions and eligibility rules for redemption.
2. Add admin payment audit and player detail views.
3. Add redemption payout method collection after compliance/legal review.