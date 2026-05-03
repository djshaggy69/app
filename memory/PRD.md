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
- **App URL**: https://stripe-gaming-hub.preview.emergentagent.com

## Key File Structure
```
/app
├── backend/server.py  — All FastAPI endpoints + game logic
├── frontend/app/index.tsx  — Main UI, lobby, auth, wallet, admin
└── frontend/src/games/
    ├── SlotsGame.tsx     — Gold Mine Royale (5x3 slots)
    ├── FishingGame.tsx   — Fishing Royale Live (multiplayer arcade)
    ├── BlackjackGame.tsx — Live Multiplayer Blackjack
    ├── RouletteGame.tsx  — Live Roulette (American wheel, SVG)
    └── PokerGame.tsx     — Three Card Poker (Pair Plus)
```

## Games Implemented
1. **Gold Mine Royale** — 5x3 slots with free spins, auto-spin, turbo mode
2. **Fishing Royale Live** — multiplayer 4-seat arena, layered reef backdrop with caustics/bubbles, upgraded reef/shark/crab art + fish variants, smooth swim motion, cannon projectiles
3. **Live Blackjack** — multiplayer tables, hit/stand/double, dealer AI
4. **Live Roulette** — American wheel (0+00), shared table, all inside+outside bet types, SVG wheel animation
5. **Three Card Poker** — Pair Plus side bet, play/fold vs dealer, dealer qualification rule

## API Endpoints (Key)
- Auth: POST /api/auth/login, POST /api/auth/register, GET /api/auth/me
- Wallet: GET /api/wallet, GET /api/transactions, POST /api/wallet/daily-bonus
- Store: GET /api/store/packages, POST /api/store/purchase
- Redeem: POST /api/redemptions/submit
- Blackjack: GET /api/game/blackjack/tables, POST /api/game/blackjack/join, /bet, /hit, /stand, /double, /new-round
- Roulette: GET /api/game/roulette/tables, POST /api/game/roulette/join, /bet, /spin, /new-round
- Poker: GET /api/game/poker/tables, POST /api/game/poker/join, /bet, /deal, /action, /new-round
- Admin: GET /api/admin/redemptions, PUT /api/admin/eligibility/config

## Recent Updates
- Fishing Royale: injected custom reef/shark/crab sprites + fish variants, reef overlay kept under gradient
- Crab Boss: higher spawn frequency + armor (requires two hits)
- Payments: Stripe return now restores session token + cached user/wallet to prevent login loop
- Audio: replaced background music and slots SFX with provided casino pack; added reel spin loop + jackpot sound
- Roulette: wheel + ball animation now lands on backend winning slot, added 3D table styling
- Fishing: smoothed swim motion and reduced hit pop to prevent jumpy clicks
- Fishing: upgraded to continuous back-and-forth swim across the lane
- Roulette: spin alignment fixed to lock ball on winning pocket consistently
- Poker: converted Three Card Poker to Five Card Stud (5-card deal + auto-resolve)
- Blackjack: bet panel now appears reliably with auto-join fallback
