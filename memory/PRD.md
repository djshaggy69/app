# Flat-Mountain Casino — PRD

## Original Problem Statement
Build a mobile-first social casino app. Features: dual-currency (Gold Coins GC + Sweeps Coins SC), custom/Google auth, wallet ledger, daily bonuses, Stripe checkout, Sweeps redemption workflow with compliance checks, high-quality full-screen games starting with slots, then fishing, blackjack, roulette, and poker.

## User Personas
- **Casino Player**: Plays GC/SC games for fun, earns free coins via daily bonuses, redeems SC for prizes
- **Casino Admin** (`flatmountaincasino@gmail.com`, Google OAuth only): Manages redemptions, configures compliance restricted states

## Core Requirements
- Dual-currency (GC = fun play, SC = sweeps eligible)
- Google OAuth + email/password authentication
- Wallet ledger with transaction history
- Daily login bonus
- Stripe coin package purchases
- SC redemption with compliance workflow (age/state checks)
- Admin dashboard with redemption review
- Multiple live multiplayer games

## Architecture
- **Frontend**: Expo React Native (expo-router), file-based routing in `/app`
- **Backend**: FastAPI + Motor (async MongoDB)
- **Database**: MongoDB (`test_database`)
- **Auth**: Custom JWT (email/password) + Emergent-managed Google OAuth
- **Payments**: Stripe test mode
- **App URL**: https://sweeps-social.preview.emergentagent.com

## Key File Structure
```
/app
├── backend
│   ├── .env (MONGO_URL, DB_NAME, JWT_SECRET, STRIPE_KEY, FIRST_ADMIN_EMAIL)
│   ├── server.py (all FastAPI endpoints)
│   └── tests/
└── frontend
    ├── .env (EXPO_PUBLIC_BACKEND_URL, etc.)
    ├── app/index.tsx (main lobby, auth, store, redeem, activity, rules, admin)
    └── src
        ├── types.ts
        ├── constants.ts
        ├── api.ts
        ├── components/SharedComponents.tsx
        └── games/
            ├── BlackjackGame.tsx
            ├── FishingGame.tsx (with swimming animations + cannon projectiles)
            └── SlotsGame.tsx
```

## Key DB Collections
- `users`, `wallets`, `transactions`, `redemptions`
- `fishing_rooms`, `blackjack_rooms`
- `slot_bonus_rounds`, `daily_claims`, `payment_transactions`
- `user_sessions`, `app_config`

## Key API Endpoints
- Auth: POST /api/auth/login, /register, /google-oauth
- Wallet: GET /api/wallet, /transactions, /wallet/daily-bonus/status, POST /wallet/daily-bonus
- Store: GET /api/store/packages, POST /api/payments/checkout
- Redeem: POST /api/redemptions, GET /api/redemptions
- Games:
  - Slots: GET /api/game/slots/spin, /game/slots/bonus
  - Fishing: GET /api/game/fishing/tables, /game/fishing/room/{id}, POST /game/fishing/join, /game/fishing/shoot
  - Blackjack: GET /api/game/blackjack/tables, POST /game/blackjack/join, /bet, /hit, /stand, /double, /new-round
- Admin: GET /api/admin/summary, /admin/redemptions, PUT /admin/eligibility/config

## Test Credentials
See `/app/memory/test_credentials.md`

---

## CHANGELOG
See `/app/memory/CHANGELOG.md`

## ROADMAP
See `/app/memory/ROADMAP.md`
