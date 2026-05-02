import { Animated } from "react-native";

export type Wallet = { user_id: string; gold_coins: number; sweeps_coins: number; updated_at: string };
export type User = { user_id: string; email: string; name: string; picture?: string | null; provider: string; role: "player" | "admin"; created_at: string };
export type AuthPayload = { token: string; user: User; wallet: Wallet };
export type AppScreen = "lobby" | "slots" | "fishing" | "blackjack" | "store" | "redeem" | "activity" | "rules" | "admin";
export type Transaction = {
  transaction_id: string;
  type: string;
  currency: "gc" | "sc";
  amount: number;
  balance_after: number;
  note: string;
  created_at: string;
};
export type CoinPackage = { id: string; name: string; gold_coins: number; bonus_sweeps_coins: number; amount_usd: number; price_label: string };
export type Redemption = {
  redemption_id: string;
  user_id: string;
  email: string;
  amount_sc: number;
  status: "pending" | "approved" | "pending_compliance" | "payout_pending" | "paid" | "denied";
  legal_name: string;
  address: string;
  state?: string | null;
  phone: string;
  date_of_birth: string;
  payout_method?: string | null;
  payout_summary?: string | null;
  review_note?: string | null;
  paid_at?: string | null;
  created_at: string;
};
export type EligibilityConfig = { allowed_states: string[]; restricted_states: string[]; minimum_redemption_sc: number };
export type WinningLine = { line: number; pattern: number[]; symbol: string; matches: number; multiplier: number; win_amount: number };
export type SlotSpinResult = { reels: string[]; grid: string[][]; winning_lines: WinningLine[]; total_bet: number; line_count: number; jackpot_meter: number; spin_type: "paid" | "free"; bonus_triggered: boolean; free_spins_awarded: number; free_spins_remaining: number; bonus_multiplier: number; win_amount: number; is_win: boolean; is_jackpot: boolean; message: string; wallet: Wallet };
export type SlotBonusStatus = { free_spins_remaining: number; bonus_multiplier: number; currency?: "gc" | "sc" | null; total_bet?: number | null };
export type Celebration = { title: string; subtitle: string; type: "win" | "big" | "bonus" | "jackpot" } | null;
export type FishingFish = { fish_id: string; type: string; name: string; multiplier: number; difficulty: number; color: string; size: number; x: number; y: number; direction: number; speed: number };
export type FishingPlayer = { user_id: string; name: string; score: number; shots: number; hits: number; last_seen: string };
export type FishingTable = { room_id: string; name: string; status: "open" | "closed"; seats_taken: number; max_players: number; players: FishingPlayer[]; jackpot_meter: number; min_gc_shot: number; min_sc_shot: number };
export type FishingSeat = { seat: number; occupied: boolean; player?: FishingPlayer | null };
export type FishingRoom = { room_id: string; name: string; status: "open" | "closed"; fish: FishingFish[]; players: FishingPlayer[]; max_players: number; seat_map: FishingSeat[]; jackpot_meter: number; server_time: string; wallet: Wallet };
export type AdminSummary = {
  users: number;
  pending_redemptions: number;
  approved_redemptions: number;
  successful_purchases: number;
  purchase_revenue_usd: number;
  total_gold_coins: number;
  total_sweeps_coins: number;
};

// Blackjack types
export type BlackjackCard = { rank: string; suit: string; hidden?: boolean };
export type BlackjackPlayerInfo = {
  user_id: string;
  name: string;
  seat: number;
  bet_amount: number;
  currency: string;
  hand: BlackjackCard[];
  hand_value: number;
  status: "waiting" | "betting" | "playing" | "stood" | "busted" | "blackjack" | "won" | "lost" | "push";
  winnings: number;
  last_seen: string;
};
export type BlackjackTableSummary = {
  room_id: string;
  name: string;
  status: string;
  seats_taken: number;
  max_players: number;
  players: BlackjackPlayerInfo[];
  min_bet: number;
  max_bet: number;
};
export type BlackjackRoom = {
  room_id: string;
  name: string;
  status: string;
  players: BlackjackPlayerInfo[];
  dealer_hand: BlackjackCard[];
  dealer_value: number;
  current_player_seat: number;
  max_players: number;
  min_bet: number;
  max_bet: number;
  round_number: number;
  message: string;
  wallet: Wallet;
};
