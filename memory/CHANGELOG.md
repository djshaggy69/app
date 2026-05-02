# Changelog

## 2026-05-02 — Session 4 (Forked)

### Completed
- **Live Roulette Wired Up**: Imported `RouletteGame` into `index.tsx`. Added AppScreen type `"roulette"`, screen render block, and lobby card with custom SVG `RouletteWheelIcon` (8 alternating red/black/green sectors with gold border).
- **Three Card Poker Wired Up**: Imported `PokerGame` into `index.tsx`. Added AppScreen type `"poker"`, screen render block, and lobby card with `PokerTableIcon` (green felt oval + ♠ icon).
- **Token Bug Fixed**: Both `RouletteGame.tsx` and `PokerGame.tsx` were using wrong AsyncStorage key `"casino_token"`. Fixed by passing `token` as a prop from `index.tsx` (same pattern as BlackjackGame).
- **Wallet Propagation**: Added `setWallet` prop to both games so wallet state stays in sync with parent after bets/wins.
- **testIDs Added**: Added `testID` props to SPIN, New Round (Roulette) and Place Bets, Deal Cards, PLAY, FOLD (Poker) buttons.
- **Full E2E Tests Passed**: 100% backend + 100% frontend tests (Iteration 15). All 5 games accessible and fully playable.

## 2026-05-02 — Session 3 (Forked)

### Completed
- **index.tsx Refactoring**: Extracted `FullScreenFishingGame` → `FishingGame.tsx` and `FullScreenSlotGame` → `SlotsGame.tsx`. File reduced from 2100 to 1473 lines (627 lines removed including dead code).
- **Fish Swimming Animations**: Added `Animated.loop` `swimX`/`swimY` to each `FishTarget` in `FishingGame.tsx`. Speed-based duration, direction-based amplitude, spring hit-scale pulse on tap.
- **Cannon Projectile Animation**: Added `ProjectileBullet` component — golden glowing animated bullet that travels from crosshair to fish position on tap. Uses arena `onLayout` to compute pixel coordinates. Auto-removed after 480ms.
- **Shadow Deprecation Warnings**: Replaced all `shadow*`/`textShadow*` style props with `boxShadow`/`textShadow` equivalents across `index.tsx` and `BlackjackGame.tsx`. Source code 100% clean. Remaining warnings are from 3rd-party library internals.
- **Admin UI Compliance Settings**: Added US State restricted-state editor to Admin Dashboard. Tappable chips (red = restricted), Save button calls `PUT /api/admin/eligibility/config`. Only visible to admin role.
- **Test Coverage**: 12/12 backend tests + 100% frontend Playwright tests passed.

## Earlier Sessions

### Session 2
- Implemented full Live Multiplayer Blackjack: backend (8 endpoints: join, bet, hit, stand, double, new-round, tables) + frontend (`BlackjackGame.tsx`)
- All Blackjack backend tests passed (100%)

### Session 1
- Built complete social casino MVP:
  - Custom email + Google OAuth auth
  - Dual wallet (GC/SC) with ledger
  - Daily bonus system
  - Stripe GC package purchases (test mode)
  - SC redemption workflow with compliance checks
  - Admin dashboard (redemption review)
  - Gold Mine Royale: 5x3 slot machine with free spins, auto-spin, turbo mode
  - Fishing Royale Live: multiplayer 4-seat arena with fish targeting, jackpot meter, live leaderboard
  - Shared architecture: `src/types.ts`, `src/constants.ts`, `src/api.ts`, `src/components/SharedComponents.tsx`
