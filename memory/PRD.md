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
- Added location eligibility controls with safe default restricted states: CT, ID, MI, MT, NV, WA.
- Added payout-method collection during redemption submission for bank transfer and debit card paths, storing masked payout summaries for admin review.
- Expanded admin redemption workflow to compliance review → payout pending → mark paid, with denial/refund support from pending or payout states.
- Fixed Google login redirect/callback handling: web now redirects in-place to Emergent Auth, callback accepts hash or query `session_id`, duplicate Google session tokens upsert safely, and failed callbacks clear `session_id` from the URL.
- Added native/deep-link Google callback handling via Expo WebBrowser/Linking and clearer email/password error messages to avoid confusing Google passwords with app passwords.
- Fixed daily bonus UX/API: added explicit `ready` and `claimed_today` fields, visible ready/claimed states, disabled claimed button accessibility state, and next unlock messaging.
- Replaced the placeholder 3-box slot with Flat-Mountain Royale: 5 reels, 3 rows, 10 paylines, weighted symbols, WILD substitution, jackpot meter, winning line summaries, and highlighted winning cells.
- Added Flat-Mountain Royale bonus/free-spin rounds: 3+ CROWN scatters award 5 or 8 free spins, free spins consume without wager deduction, and free-spin wins pay with a 2x multiplier.
- Added richer win/bonus celebration overlay with animated scale/fade, confetti accents, bonus/free-spin banner, and FREE SPIN button mode.
- Rebuilt the slot as a dedicated full-screen `Gold Mine Royale` play mode inspired by user reference: promo banner, jackpot ribbon, gold mine title coin, ornate 5x3 icon reel cabinet, giant spin controls, balance/play level deck, full-screen back control, and no tab/header clutter during gameplay.
- Added stable full-screen slot test IDs for wallet, reel grid, reel symbols, and message plate to support deterministic UI testing.
- Fixed full-screen slot controls: Auto Spin now repeats/toggles off, Fast Forward speeds spin settling, Info opens a pay/help panel, promo close hides the banner, and Back exits safely to lobby.
- Fixed mobile ergonomics: full-screen slot uses safe-area padding, promo close target is 46x46, bet input stays inside 390x844 viewport, and compacted cabinet/control layout avoids reel-border overlap.
- Added first new live multiplayer game: `Fishing Royale Live`, a full-screen arcade fish shooter with shared server room, moving fish targets, GC/SC cannon bets, hit/miss resolution, catch payouts, reef pot, live crew leaderboard, and wallet/transaction updates.
- Fixed Fishing live-room roster after testing: server now keeps joined/shooting users visible instead of truncating authoritative player state.
- Upgraded Fishing to match the user’s table-based reference: added `/api/game/fishing/tables`, multiple visible tables, 4 seats max per table, open/full status, quick join, selected-table join, seat cards, and table lobby before gameplay.
- Improved lobby reliability by moving `open-slots` to a high visible card so Gold Mine Royale opens reliably after returning from Fishing.
- Upgraded Fishing graphics to match newer user references: layered underwater reef background, treasure chest jackpot, light rays, coral clusters, bubbles, shipwreck silhouette, crosshair, enhanced fish sprites with glow/tail/stripe/eye details, readable multipliers, and impact bursts.
- Hardened Fishing table hygiene: public lobby now only shows clean numeric Gold Reef Tables 1-99, excludes private/test/timestamp rooms, and cleans stale players after timeout.
- Built Live Blackjack game: full multiplayer implementation with 8 backend endpoints (tables, join, bet/deal, hit, stand, double, new-round, room state), 6-deck shoe, dealer draws to 17+, blackjack pays 3:2, push returns bet, wallet integration with transaction recording.
- Created modular frontend architecture: extracted types/api/constants to `/app/frontend/src/`, created BlackjackGame component in `/app/frontend/src/games/BlackjackGame.tsx` with table lobby, playing card visuals (suit/rank rendering), hand value display, GC/SC currency toggle, bet controls, hit/stand/double action buttons, dealer reveal, round results, and new round flow.
- Added Blackjack to casino lobby with green-themed card showing LIVE badge, joining 3 existing games (Slots, Fishing, Blackjack).

## Testing Summary
- Self-tested backend via curl/register/login/me/daily bonus/GC spin/SC spin/transactions.
- TypeScript passed with `npx tsc --noEmit`.
- Screenshot tool verified preview register, daily bonus, slot open, and spin flow.
- Testing agent verified backend + frontend flows with 100% success in `/app/test_reports/iteration_1.json`.
- Follow-up regression tests for admin/redemptions/payments: self-tested `17 passed` across `/app/backend/tests/test_admin_redemption_payments.py` and `/app/backend/tests/test_casino_api.py`.
- Eligibility/redemption payout testing: `23 passed` across admin/payment, casino, and eligibility suites; testing agent also verified mobile controls and saved `/app/test_reports/iteration_3.json`.
- Google auth fix testing: `26 passed` across regression suites, Google redirect verified to Emergent Auth, invalid callback cleanup verified, and testing report saved in `/app/test_reports/iteration_4.json`.
- Daily bonus + slot upgrade testing: `30 passed` across backend suites; testing agent verified bonus and upgraded slot in `/app/test_reports/iteration_5.json`; final preview confirmed daily ready/claimed states and 5x3 slot spin.
- Bonus/free-spin testing: testing agent verified backend + frontend in `/app/test_reports/iteration_6.json`; added `/app/backend/tests/test_slot_bonus_rounds.py`; local regression confirmed 13 focused casino/slot tests passed after cleanup.
- Full-screen reference-style slot testing: testing agent verified in `/app/test_reports/iteration_7.json`; follow-up self-test confirmed stable IDs and post-spin message/wallet updates.
- Slot controls regression: testing agent verified Auto/Fast/back/banner/info/safe layout in `/app/test_reports/iteration_9.json`; backend focused tests passed 5/5.
- Fishing Royale testing: initial iteration identified roster and entry issues in `/app/test_reports/iteration_10.json`; fixes retested successfully in `/app/test_reports/iteration_11.json` with 15/15 backend regression tests passing and mobile fish tap/back flow verified.
- Fishing table upgrade testing: testing agent verified table lobby and 4-seat behavior in `/app/test_reports/iteration_12.json`; follow-up self-test verified Quick Join, fish shooting, two-step back navigation, and slot card reliability after fishing.
- Fishing graphics/table regression: testing agent verified upgraded reef graphics, readable multipliers, clean table names, Quick Join, fish tap/catch celebration, and 10/10 backend fishing tests in `/app/test_reports/iteration_13.json`.

## Remaining Backlog
### P0
- Add webhook observability/admin payment audit detail screen.
- Decide whether to connect an external payout processor; current payout completion is manual admin mark-paid.

### P1
- Add richer slot themes, paytable display, sound settings, and win celebration animations.
- Add limits, cooling-off, and self-exclusion settings.
- Build next live multiplayer games: Roulette, then Three Card Poker.

### P2
- Add VIP tiers, missions, referrals, push notifications, and more game categories.
- Add fraud/risk checks and operator reporting exports.

## Next Tasks
1. Build Live Roulette game (multiplayer).
2. Build Three Card Poker game (multiplayer).
3. Add admin payment audit and player detail views.
4. Add editable eligibility UI for restricted states.