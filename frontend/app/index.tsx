import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import BlackjackGame from "../src/games/BlackjackGame";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type Wallet = { user_id: string; gold_coins: number; sweeps_coins: number; updated_at: string };
type User = { user_id: string; email: string; name: string; picture?: string | null; provider: string; role: "player" | "admin"; created_at: string };
type AuthPayload = { token: string; user: User; wallet: Wallet };
type AppScreen = "lobby" | "slots" | "fishing" | "blackjack" | "store" | "redeem" | "activity" | "rules" | "admin";
type Transaction = {
  transaction_id: string;
  type: string;
  currency: "gc" | "sc";
  amount: number;
  balance_after: number;
  note: string;
  created_at: string;
};
type CoinPackage = { id: string; name: string; gold_coins: number; bonus_sweeps_coins: number; amount_usd: number; price_label: string };
type Redemption = {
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
type EligibilityConfig = { allowed_states: string[]; restricted_states: string[]; minimum_redemption_sc: number };
type WinningLine = { line: number; pattern: number[]; symbol: string; matches: number; multiplier: number; win_amount: number };
type SlotSpinResult = { reels: string[]; grid: string[][]; winning_lines: WinningLine[]; total_bet: number; line_count: number; jackpot_meter: number; spin_type: "paid" | "free"; bonus_triggered: boolean; free_spins_awarded: number; free_spins_remaining: number; bonus_multiplier: number; win_amount: number; is_win: boolean; is_jackpot: boolean; message: string; wallet: Wallet };
type SlotBonusStatus = { free_spins_remaining: number; bonus_multiplier: number; currency?: "gc" | "sc" | null; total_bet?: number | null };
type Celebration = { title: string; subtitle: string; type: "win" | "big" | "bonus" | "jackpot" } | null;
type FishingFish = { fish_id: string; type: string; name: string; multiplier: number; difficulty: number; color: string; size: number; x: number; y: number; direction: number; speed: number };
type FishingPlayer = { user_id: string; name: string; score: number; shots: number; hits: number; last_seen: string };
type FishingTable = { room_id: string; name: string; status: "open" | "closed"; seats_taken: number; max_players: number; players: FishingPlayer[]; jackpot_meter: number; min_gc_shot: number; min_sc_shot: number };
type FishingSeat = { seat: number; occupied: boolean; player?: FishingPlayer | null };
type FishingRoom = { room_id: string; name: string; status: "open" | "closed"; fish: FishingFish[]; players: FishingPlayer[]; max_players: number; seat_map: FishingSeat[]; jackpot_meter: number; server_time: string; wallet: Wallet };
type AdminSummary = {
  users: number;
  pending_redemptions: number;
  approved_redemptions: number;
  successful_purchases: number;
  purchase_revenue_usd: number;
  total_gold_coins: number;
  total_sweeps_coins: number;
};

const extra = Constants.expoConfig?.extra as { EXPO_PUBLIC_BACKEND_URL?: string } | undefined;
const BACKEND_URL = extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || "";
const API_URL = `${BACKEND_URL}/api`;
const TOKEN_KEY = "flat_mountain_session_token";
const SLOT_POOL = ["SEVEN", "WILD", "CROWN", "DIAMOND", "BAR", "BELL", "CHERRY", "HORSESHOE"];
const INITIAL_GRID = [
  ["CROWN", "BAR", "DIAMOND", "BELL", "CHERRY"],
  ["SEVEN", "WILD", "CROWN", "DIAMOND", "BAR"],
  ["HORSESHOE", "CHERRY", "BELL", "BAR", "SEVEN"],
];
WebBrowser.maybeCompleteAuthSession();

function randomSlotGrid() {
  return Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => SLOT_POOL[Math.floor(Math.random() * SLOT_POOL.length)]));
}

function extractGoogleSessionIdFromUrl(url: string) {
  const match = url.match(/(?:[?#&]|^)session_id=([^&#]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function getGoogleSessionId() {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  return extractGoogleSessionIdFromUrl(window.location.href);
}

function clearGoogleSessionFromUrl() {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.hash = "";
  url.searchParams.delete("session_id");
  window.history.replaceState({}, "", url.pathname + url.search);
}

function getCheckoutSessionId() {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search || "");
  return params.get("session_id");
}

function getOriginUrl() {
  if (Platform.OS === "web" && typeof window !== "undefined") return window.location.origin;
  return Linking.createURL("/").replace(/\/$/, "");
}

function readableApiError(data: any) {
  const detail = data?.detail;
  if (!detail) return "Request failed";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => item?.msg || item?.message || JSON.stringify(item))
      .join(" • ");
  }
  return detail?.msg || detail?.message || JSON.stringify(detail);
}

export default function Index() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<AppScreen>("lobby");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("Royal Player");
  const [email, setEmail] = useState("player@example.com");
  const [password, setPassword] = useState("Password123!");
  const [ageConfirmed, setAgeConfirmed] = useState(true);
  const [message, setMessage] = useState("Welcome to Flat-Mountain Casino.");
  const [busy, setBusy] = useState(false);
  const [currency, setCurrency] = useState<"gc" | "sc">("gc");
  const [bet, setBet] = useState("100");
  const [slotGrid, setSlotGrid] = useState(INITIAL_GRID);
  const [winningLines, setWinningLines] = useState<WinningLine[]>([]);
  const [jackpotMeter, setJackpotMeter] = useState(250000);
  const [freeSpinsRemaining, setFreeSpinsRemaining] = useState(0);
  const [bonusMultiplier, setBonusMultiplier] = useState(1);
  const [bonusCurrency, setBonusCurrency] = useState<"gc" | "sc" | null>(null);
  const [celebration, setCelebration] = useState<Celebration>(null);
  const [spinning, setSpinning] = useState(false);
  const [autoSpin, setAutoSpin] = useState(false);
  const [turboMode, setTurboMode] = useState(false);
  const [fishingRoom, setFishingRoom] = useState<FishingRoom | null>(null);
  const [fishingTables, setFishingTables] = useState<FishingTable[]>([]);
  const [fishingBet, setFishingBet] = useState("25");
  const [fishingBusy, setFishingBusy] = useState(false);
  const [fishingMessage, setFishingMessage] = useState("Join the live reef and fire at high-value fish.");
  const [fishingHit, setFishingHit] = useState<{ fishId: string; hit: boolean } | null>(null);
  const [dailyReady, setDailyReady] = useState(true);
  const [dailyNext, setDailyNext] = useState<string | null>(null);
  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [eligibilityConfig, setEligibilityConfig] = useState<EligibilityConfig | null>(null);
  const [adminSummary, setAdminSummary] = useState<AdminSummary | null>(null);
  const [adminRedemptions, setAdminRedemptions] = useState<Redemption[]>([]);
  const [redeemAmount, setRedeemAmount] = useState("10");
  const [legalName, setLegalName] = useState("Royal Player");
  const [address, setAddress] = useState("123 Casino Way, Las Vegas, NV");
  const [stateCode, setStateCode] = useState("CA");
  const [phone, setPhone] = useState("5551234567");
  const [dob, setDob] = useState("1990-01-01");
  const [payoutMethod, setPayoutMethod] = useState<"bank_transfer" | "debit_card">("bank_transfer");
  const [bankHolder, setBankHolder] = useState("Royal Player");
  const [bankName, setBankName] = useState("Flat Mountain Bank");
  const [routingNumber, setRoutingNumber] = useState("021000021");
  const [bankLast4, setBankLast4] = useState("1234");
  const [cardholderName, setCardholderName] = useState("Royal Player");
  const [cardLast4, setCardLast4] = useState("4242");
  const [cardExpMonth, setCardExpMonth] = useState("12");
  const [cardExpYear, setCardExpYear] = useState("2028");
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(true);
  const [stateConfirmed, setStateConfirmed] = useState(true);
  const [offsiteAgeConfirmed, setOffsiteAgeConfirmed] = useState(true);
  const pulse = useRef(new Animated.Value(1)).current;
  const celebrateScale = useRef(new Animated.Value(0.6)).current;
  const celebrateOpacity = useRef(new Animated.Value(0)).current;
  const googleProcessingRef = useRef(false);

  const currentBalance = currency === "gc" ? wallet?.gold_coins ?? 0 : wallet?.sweeps_coins ?? 0;

  const apiFetch = async (path: string, options: RequestInit = {}, authToken = token) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
      credentials: "include",
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw new Error(readableApiError(data));
    return data;
  };

  const applyAuth = async (payload: AuthPayload) => {
    setToken(payload.token);
    setUser(payload.user);
    setWallet(payload.wallet);
    await AsyncStorage.setItem(TOKEN_KEY, payload.token);
  };

  const loadTransactions = async (authToken = token) => {
    if (!authToken) return;
    try {
      const data = await apiFetch("/transactions", {}, authToken);
      setTransactions(data);
    } catch {
      setTransactions([]);
    }
  };

  const loadPackages = async () => {
    try {
      const data = await apiFetch("/store/packages", {}, token);
      setPackages(data.packages || []);
    } catch {
      setPackages([]);
    }
  };

  const loadEligibility = async () => {
    try {
      const data = await apiFetch("/eligibility/config", {}, token);
      setEligibilityConfig(data);
    } catch {
      setEligibilityConfig(null);
    }
  };

  const loadDailyBonusStatus = async (authToken = token) => {
    if (!authToken) return;
    try {
      const data = await apiFetch("/wallet/daily-bonus/status", {}, authToken);
      setDailyReady(Boolean(data.ready));
      setDailyNext(data.next_claim_at || null);
      setMessage(data.message);
    } catch {
      setDailyReady(true);
    }
  };

  const loadSlotBonusStatus = async (authToken = token) => {
    if (!authToken) return;
    try {
      const data: SlotBonusStatus = await apiFetch("/game/slots/bonus", {}, authToken);
      setFreeSpinsRemaining(data.free_spins_remaining || 0);
      setBonusMultiplier(data.bonus_multiplier || 1);
      setBonusCurrency(data.currency || null);
    } catch {
      setFreeSpinsRemaining(0);
      setBonusMultiplier(1);
      setBonusCurrency(null);
    }
  };

  const loadFishingTables = async (authToken = token) => {
    if (!authToken) return;
    try {
      const data = await apiFetch("/game/fishing/tables", {}, authToken);
      setFishingTables(data.tables || []);
      setWallet(data.wallet);
    } catch (error) {
      setFishingMessage(error instanceof Error ? error.message : "Fishing tables failed to load.");
    }
  };

  const joinFishingRoom = async (roomId?: string, authToken = token) => {
    if (!authToken) return;
    try {
      const data: FishingRoom = await apiFetch("/game/fishing/join", {
        method: "POST",
        body: JSON.stringify({ room_id: roomId }),
      }, authToken);
      setFishingRoom(data);
      setWallet(data.wallet);
      setFishingMessage(`Joined ${data.name}. Tap fish to fire.`);
    } catch (error) {
      setFishingMessage(error instanceof Error ? error.message : "Fishing room failed to load.");
    }
  };

  const refreshFishingRoom = async () => {
    if (!token || !fishingRoom?.room_id) return;
    try {
      const data: FishingRoom = await apiFetch(`/game/fishing/room/${fishingRoom.room_id}`);
      setFishingRoom(data);
      setWallet(data.wallet);
    } catch {}
  };

  const loadRedemptions = async () => {
    if (!token) return;
    try {
      const data = await apiFetch("/redemptions");
      setRedemptions(data);
    } catch {
      setRedemptions([]);
    }
  };

  const loadAdmin = async () => {
    if (!token || user?.role !== "admin") return;
    try {
      const [summary, redemptionList] = await Promise.all([
        apiFetch("/admin/summary"),
        apiFetch("/admin/redemptions"),
      ]);
      setAdminSummary(summary);
      setAdminRedemptions(redemptionList);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Admin data failed to load.");
    }
  };

  const confirmPayment = async (sessionId: string, authToken = token) => {
    if (!authToken) return;
    setMessage("Checking Stripe payment status...");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const data = await apiFetch(`/payments/status/${sessionId}`, {}, authToken);
        setWallet(data.wallet);
        if (data.payment_status === "paid") {
          setMessage("Payment successful. Coins added to your wallet.");
          await loadTransactions(authToken);
          if (typeof window !== "undefined") window.history.replaceState({}, "", window.location.pathname);
          return;
        }
        setMessage("Payment is still processing...");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Payment status check failed.");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  };

  const processGoogleSession = async (sessionId: string) => {
    if (googleProcessingRef.current) return;
    googleProcessingRef.current = true;
    setLoading(true);
    try {
      const payload = await apiFetch("/auth/google/session", {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId }),
      }, null);
      await applyAuth(payload);
      setLegalName(payload.user.name);
      setBankHolder(payload.user.name);
      setCardholderName(payload.user.name);
      setMessage("Google sign-in complete. Welcome to the casino floor.");
      await loadTransactions(payload.token);
      await loadPackages();
      await loadEligibility();
      await loadDailyBonusStatus(payload.token);
      await loadSlotBonusStatus(payload.token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Google sign-in failed.");
    } finally {
      clearGoogleSessionFromUrl();
      googleProcessingRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    const boot = async () => {
      const sessionId = getGoogleSessionId();
      if (sessionId) {
        await processGoogleSession(sessionId);
        return;
      }

      const savedToken = await AsyncStorage.getItem(TOKEN_KEY);
      if (!savedToken) {
        setLoading(false);
        return;
      }
      try {
        const data = await apiFetch("/auth/me", {}, savedToken);
        setToken(savedToken);
        setUser(data.user);
        setWallet(data.wallet);
        await loadTransactions(savedToken);
        await loadPackages();
        await loadEligibility();
        await loadDailyBonusStatus(savedToken);
        await loadSlotBonusStatus(savedToken);
        const checkoutSessionId = getCheckoutSessionId();
        if (checkoutSessionId) await confirmPayment(checkoutSessionId, savedToken);
      } catch {
        await AsyncStorage.removeItem(TOKEN_KEY);
      } finally {
        setLoading(false);
      }
    };
    boot();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const handleDeepLink = ({ url }: { url: string }) => {
      const sessionId = extractGoogleSessionIdFromUrl(url);
      if (sessionId) processGoogleSession(sessionId);
    };
    Linking.getInitialURL().then((url) => {
      if (!url) return;
      const sessionId = extractGoogleSessionIdFromUrl(url);
      if (sessionId) processGoogleSession(sessionId);
    });
    const subscription = Linking.addEventListener("url", handleDeepLink);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (token) {
      loadPackages();
      loadEligibility();
    }
  }, [token]);

  useEffect(() => {
    if (screen === "redeem") loadRedemptions();
    if (screen === "admin") loadAdmin();
  }, [screen, token, user?.role]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.04, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, [pulse]);

  const showCelebration = (next: Celebration) => {
    if (!next) return;
    setCelebration(next);
    celebrateScale.setValue(0.6);
    celebrateOpacity.setValue(0);
    Animated.sequence([
      Animated.parallel([
        Animated.spring(celebrateScale, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }),
        Animated.timing(celebrateOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]),
      Animated.delay(1450),
      Animated.timing(celebrateOpacity, { toValue: 0, duration: 320, useNativeDriver: true }),
    ]).start(() => setCelebration(null));
  };

  const authSubmit = async () => {
    Keyboard.dismiss();
    setBusy(true);
    try {
      const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";
      const payload = authMode === "login" ? { email, password } : { name, email, password, age_confirmed: ageConfirmed };
      const data = await apiFetch(endpoint, { method: "POST", body: JSON.stringify(payload) }, null);
      await applyAuth(data);
      setLegalName(data.user.name);
      setBankHolder(data.user.name);
      setCardholderName(data.user.name);
      await loadTransactions(data.token);
      await loadPackages();
      await loadEligibility();
      await loadDailyBonusStatus(data.token);
      await loadSlotBonusStatus(data.token);
      setMessage(authMode === "login" ? "Welcome back to the casino floor." : "Account created with starter coins.");
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "Authentication failed.";
      if (rawMessage.includes("already registered")) {
        setMessage("That email is already registered. Switch to Login or use Continue with Google.");
      } else if (rawMessage.includes("Invalid email or password")) {
        setMessage("Invalid app email/password. If this is your Google account, use Continue with Google instead.");
      } else {
        setMessage(rawMessage);
      }
    } finally {
      setBusy(false);
    }
  };

  const googleLogin = async () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : Linking.createURL("/");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = authUrl;
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type === "success") {
      const sessionId = extractGoogleSessionIdFromUrl(result.url);
      if (sessionId) await processGoogleSession(sessionId);
    }
  };

  const logout = async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {}
    await AsyncStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setWallet(null);
    setTransactions([]);
    setScreen("lobby");
  };

  const claimDaily = async () => {
    setBusy(true);
    try {
      const data = await apiFetch("/wallet/daily-bonus", { method: "POST" });
      setWallet(data.wallet);
      setMessage(data.message);
      setDailyReady(false);
      setDailyNext(data.next_claim_at || null);
      await Haptics.notificationAsync(data.claimed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
      await loadTransactions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Daily bonus failed.");
    } finally {
      setBusy(false);
    }
  };

  const spin = async () => {
    if (spinning) return;
    setSpinning(true);
    setMessage("The mountain reels are spinning...");
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setWinningLines([]);
    const spinTimer = setInterval(() => {
      setSlotGrid(randomSlotGrid());
    }, turboMode ? 55 : 120);
    try {
      const data: SlotSpinResult = await apiFetch("/game/slots/spin", {
        method: "POST",
        body: JSON.stringify({ bet_amount: Number(bet), currency }),
      });
      setTimeout(async () => {
        clearInterval(spinTimer);
        setSlotGrid(data.grid);
        setWinningLines(data.winning_lines || []);
        setJackpotMeter(data.jackpot_meter || jackpotMeter);
        setFreeSpinsRemaining(data.free_spins_remaining || 0);
        setBonusMultiplier(data.bonus_multiplier || 1);
        setBonusCurrency(data.free_spins_remaining > 0 ? currency : null);
        setWallet(data.wallet);
        setMessage(data.message);
        setSpinning(false);
        await Haptics.notificationAsync(data.is_win ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
        if (data.bonus_triggered) {
          showCelebration({ title: "BONUS!", subtitle: `${data.free_spins_awarded} FREE SPINS • 2X WINS`, type: "bonus" });
        } else if (data.is_jackpot) {
          showCelebration({ title: "JACKPOT!", subtitle: `${data.win_amount.toLocaleString()} ${currency.toUpperCase()}`, type: "jackpot" });
        } else if (data.win_amount >= Number(bet || 0) * 10) {
          showCelebration({ title: "BIG WIN", subtitle: `${data.win_amount.toLocaleString()} ${currency.toUpperCase()}`, type: "big" });
        } else if (data.is_win) {
          showCelebration({ title: data.spin_type === "free" ? "FREE SPIN WIN" : "WIN", subtitle: `${data.win_amount.toLocaleString()} ${currency.toUpperCase()}`, type: "win" });
        }
        await loadTransactions();
      }, turboMode ? 520 : 1200);
    } catch (error) {
      clearInterval(spinTimer);
      setSpinning(false);
      setAutoSpin(false);
      setMessage(error instanceof Error ? error.message : "Spin failed.");
    }
  };

  const shootFish = async (fishId: string) => {
    if (fishingBusy || !fishingRoom) return;
    setFishingBusy(true);
    setFishingHit({ fishId, hit: false });
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const data = await apiFetch("/game/fishing/shoot", {
        method: "POST",
        body: JSON.stringify({ room_id: fishingRoom.room_id, fish_id: fishId, bet_amount: Number(fishingBet), currency }),
      });
      setFishingRoom(data.room);
      setWallet(data.wallet);
      setFishingMessage(data.message);
      setFishingHit({ fishId, hit: data.hit });
      if (data.hit) {
        showCelebration({ title: "CATCH!", subtitle: `+${data.win_amount.toLocaleString()} ${currency.toUpperCase()}`, type: data.win_amount >= Number(fishingBet) * 5 ? "big" : "win" });
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      await loadTransactions();
    } catch (error) {
      setFishingMessage(error instanceof Error ? error.message : "Shot failed.");
    } finally {
      setTimeout(() => setFishingHit(null), 800);
      setFishingBusy(false);
    }
  };

  useEffect(() => {
    if (screen !== "slots" || !autoSpin || spinning) return undefined;
    const delay = turboMode ? 650 : 1400;
    const timer = setTimeout(() => {
      spin();
    }, delay);
    return () => clearTimeout(timer);
  }, [screen, autoSpin, spinning, turboMode, wallet?.gold_coins, wallet?.sweeps_coins]);

  useEffect(() => {
    if (screen !== "fishing" || !token) return undefined;
    if (fishingRoom?.room_id) {
      const timer = setInterval(() => refreshFishingRoom(), 1600);
      return () => clearInterval(timer);
    }
    loadFishingTables();
    const timer = setInterval(() => loadFishingTables(), 3500);
    return () => clearInterval(timer);
  }, [screen, token, fishingRoom?.room_id]);

  const buyPackage = async (packageId: string) => {
    setBusy(true);
    try {
      const data = await apiFetch("/payments/checkout-session", {
        method: "POST",
        body: JSON.stringify({ package_id: packageId, origin_url: getOriginUrl() }),
      });
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.location.href = data.checkout_url;
      } else {
        await Linking.openURL(data.checkout_url);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout could not start.");
    } finally {
      setBusy(false);
    }
  };

  const submitRedemption = async () => {
    setBusy(true);
    try {
      const data = await apiFetch("/redemptions", {
        method: "POST",
        body: JSON.stringify({
          amount_sc: Number(redeemAmount),
          legal_name: legalName,
          address,
          state: stateCode.toUpperCase(),
          phone,
          date_of_birth: dob,
          eligibility_confirmed: eligibilityConfirmed,
          state_confirmed: stateConfirmed,
          offsite_age_verification_confirmed: offsiteAgeConfirmed,
          payout_method: payoutMethod,
          bank_account_holder: bankHolder,
          bank_name: bankName,
          bank_routing_number: routingNumber,
          bank_account_last4: bankLast4,
          debit_cardholder_name: cardholderName,
          debit_card_last4: cardLast4,
          debit_exp_month: cardExpMonth,
          debit_exp_year: cardExpYear,
        }),
      });
      setMessage(`Redemption ${data.redemption_id} submitted for compliance review.`);
      const walletData = await apiFetch("/wallet");
      setWallet(walletData);
      await loadRedemptions();
      await loadTransactions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Redemption request failed.");
    } finally {
      setBusy(false);
    }
  };

  const decideRedemption = async (redemptionId: string, decision: "approve-compliance" | "deny" | "mark-paid") => {
    setBusy(true);
    try {
      await apiFetch(`/admin/redemptions/${redemptionId}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ note: decision === "approve-compliance" ? "Compliance approved" : decision === "mark-paid" ? "Payout marked paid" : "Denied by admin" }),
      });
      setMessage(decision === "approve-compliance" ? "Compliance approved; payout pending." : decision === "mark-paid" ? "Redemption marked paid." : "Redemption denied and refunded.");
      await loadAdmin();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Admin decision failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <LinearGradient colors={["#08080A", "#1A0707", "#08080A"]} style={styles.centerScreen}>
        <ActivityIndicator color="#D4AF37" size="large" />
        <Text style={styles.loadingText}>Opening Flat-Mountain Casino...</Text>
      </LinearGradient>
    );
  }

  if (!user || !wallet) {
    return (
      <SafeAreaView style={styles.safe}>
        <Pressable onPress={Keyboard.dismiss} style={styles.authDismissArea}>
          <LinearGradient colors={["#08080A", "#230808", "#08080A"]} style={styles.screen}>
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.authWrap}>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.authScroll}>
                <View style={styles.brandMark}>
                  <MaterialCommunityIcons name="cards-diamond" size={34} color="#D4AF37" />
                </View>
                <Text style={styles.authKicker}>SOCIAL CASINO</Text>
                <Text style={styles.authTitle}>Flat-Mountain</Text>
                <Text style={styles.authSubtitle}>Luxury slots with Gold Coins and Sweeps Coins.</Text>

                <View style={styles.authToggle}>
                  <Pressable testID="login-toggle" onPress={() => setAuthMode("login")} style={[styles.toggleButton, authMode === "login" && styles.toggleActive]}>
                    <Text style={[styles.toggleText, authMode === "login" && styles.toggleTextActive]}>Login</Text>
                  </Pressable>
                  <Pressable testID="register-toggle" onPress={() => setAuthMode("register")} style={[styles.toggleButton, authMode === "register" && styles.toggleActive]}>
                    <Text style={[styles.toggleText, authMode === "register" && styles.toggleTextActive]}>Sign Up</Text>
                  </Pressable>
                </View>

                {authMode === "register" && <CasinoInput label="Name" value={name} onChangeText={setName} />}
                <CasinoInput label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
                <CasinoInput label="Password" value={password} onChangeText={setPassword} secureTextEntry />

                {authMode === "register" && (
                  <Pressable testID="age-confirm-toggle" onPress={() => setAgeConfirmed((v) => !v)} style={styles.ageRow}>
                    <Ionicons name={ageConfirmed ? "checkbox" : "square-outline"} size={22} color="#D4AF37" />
                    <Text style={styles.ageText}>I confirm I am eligible to play social casino games.</Text>
                  </Pressable>
                )}

                <Pressable testID="auth-submit" disabled={busy} onPress={authSubmit} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}>
                  {busy ? <ActivityIndicator color="#08080A" /> : <Text style={styles.primaryButtonText}>{authMode === "login" ? "Enter Casino" : "Create Account"}</Text>}
                </Pressable>

                <Pressable testID="google-login" onPress={googleLogin} style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}>
                  <Ionicons name="logo-google" size={20} color="#111" />
                  <Text style={styles.googleText}>Continue with Google</Text>
                </Pressable>

                <Text style={styles.statusText}>{message}</Text>
              </ScrollView>
            </KeyboardAvoidingView>
          </LinearGradient>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (screen === "slots") {
    return (
      <FullScreenSlotGame
        wallet={wallet}
        currency={currency}
        setCurrency={setCurrency}
        bet={bet}
        setBet={setBet}
        currentBalance={currentBalance}
        slotGrid={slotGrid}
        winningLines={winningLines}
        jackpotMeter={jackpotMeter}
        freeSpinsRemaining={freeSpinsRemaining}
        bonusCurrency={bonusCurrency}
        bonusMultiplier={bonusMultiplier}
        spinning={spinning}
        autoSpin={autoSpin}
        turboMode={turboMode}
        toggleAutoSpin={() => setAutoSpin((value) => !value)}
        toggleTurboMode={() => setTurboMode((value) => !value)}
        message={message}
        spin={spin}
        celebration={celebration}
        celebrateScale={celebrateScale}
        celebrateOpacity={celebrateOpacity}
        onBack={() => {
          setAutoSpin(false);
          setScreen("lobby");
        }}
      />
    );
  }

  if (screen === "fishing") {
    return (
      <FullScreenFishingGame
        wallet={wallet}
        tables={fishingTables}
        room={fishingRoom}
        currency={currency}
        setCurrency={setCurrency}
        bet={fishingBet}
        setBet={setFishingBet}
        busy={fishingBusy}
        message={fishingMessage}
        hitState={fishingHit}
        joinTable={(roomId) => joinFishingRoom(roomId)}
        shootFish={shootFish}
        celebration={celebration}
        celebrateScale={celebrateScale}
        celebrateOpacity={celebrateOpacity}
        onBack={() => {
          if (fishingRoom) {
            setFishingRoom(null);
            loadFishingTables();
          } else {
            setScreen("lobby");
          }
        }}
      />
    );
  }

  if (screen === "blackjack") {
    return (
      <BlackjackGame
        token={token}
        wallet={wallet}
        setWallet={setWallet}
        onBack={() => setScreen("lobby")}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#08080A", "#140909", "#08080A"]} style={styles.screen}>
        <View style={styles.header}>
          <View>
            <Text style={styles.welcome}>Welcome back</Text>
            <Text style={styles.playerName}>{user.name}</Text>
          </View>
          <Pressable testID="logout-button" onPress={logout} style={styles.iconButton}>
            <Ionicons name="log-out-outline" size={22} color="#D4AF37" />
          </Pressable>
        </View>

        <View style={styles.walletRow}>
          <WalletPill label="Gold Coins" value={wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })} color="#FFDF00" icon="ellipse" />
          <WalletPill label="Sweeps Coins" value={wallet.sweeps_coins.toFixed(2)} color="#00E5FF" icon="diamond" />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {screen === "lobby" && (
            <View>
              <Animated.View style={[styles.heroCard, { transform: [{ scale: pulse }] }]}> 
                <LinearGradient colors={["#2A1515", "#141419"]} style={styles.heroInner}>
                  <Text style={styles.heroKicker}>DAILY BONUS</Text>
                  <Text style={styles.heroTitle}>5,000 GC + 0.50 SC</Text>
                  <Text style={styles.heroCopy}>{dailyReady ? "Ready now. Tap once to add it to your wallet." : `Claimed today. Next unlock: ${dailyNext ? new Date(dailyNext).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "midnight UTC"}.`}</Text>
                  <Pressable testID="daily-bonus-button" accessibilityRole="button" accessibilityState={{ disabled: busy || !dailyReady }} disabled={busy || !dailyReady} onPress={claimDaily} style={[styles.heroButton, !dailyReady && styles.disabledButton]}>
                    <Text style={styles.heroButtonText}>{busy ? "Working..." : dailyReady ? "Claim Bonus" : "Claimed Today"}</Text>
                  </Pressable>
                </LinearGradient>
              </Animated.View>

              <Pressable testID="open-slots" onPress={() => setScreen("slots")} style={({ pressed }) => [styles.liveFeatureCard, styles.goldFeatureCard, pressed && styles.pressed]}>
                <LinearGradient colors={["#5A2600", "#1F1F26"]} style={styles.liveFeatureInner}>
                  <View style={styles.goldFeatureIcon}><MaterialCommunityIcons name="slot-machine" size={34} color="#FFD700" /></View>
                  <View style={styles.gameTextWrap}>
                    <Text style={styles.gameTitle}>Gold Mine Royale</Text>
                    <Text style={styles.gameCopy}>Full-screen 5x3 slot with free-spin bonus rounds.</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={22} color="#FFD700" />
                </LinearGradient>
              </Pressable>

              <Pressable testID="open-fishing" onPress={() => setScreen("fishing")} style={({ pressed }) => [styles.liveFeatureCard, pressed && styles.pressed]}>
                <LinearGradient colors={["#063B61", "#041B3D"]} style={styles.liveFeatureInner}>
                  <View style={styles.liveFeatureIcon}><MaterialCommunityIcons name="fish" size={34} color="#00E5FF" /></View>
                  <View style={styles.gameTextWrap}>
                    <Text style={styles.gameTitle}>Fishing Royale Live</Text>
                    <Text style={styles.gameCopy}>Shared reef room with moving fish and live crew scores.</Text>
                  </View>
                  <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
                </LinearGradient>
              </Pressable>

              <Pressable testID="open-blackjack" onPress={() => setScreen("blackjack")} style={({ pressed }) => [styles.liveFeatureCard, pressed && styles.pressed]}>
                <LinearGradient colors={["#0D3B1E", "#041A0A"]} style={styles.liveFeatureInner}>
                  <View style={[styles.liveFeatureIcon, { backgroundColor: "rgba(16,185,129,0.12)", borderColor: "rgba(16,185,129,0.35)" }]}><MaterialCommunityIcons name="cards-playing" size={34} color="#10B981" /></View>
                  <View style={styles.gameTextWrap}>
                    <Text style={styles.gameTitle}>Live Blackjack</Text>
                    <Text style={styles.gameCopy}>Multiplayer tables • Hit, Stand, Double Down • Beat the dealer.</Text>
                  </View>
                  <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
                </LinearGradient>
              </Pressable>

              <SectionTitle title="Featured Game" />
              <Pressable testID="open-slots-card" onPress={() => setScreen("slots")} style={({ pressed }) => [styles.gameCard, pressed && styles.pressed]}>
                <View style={styles.gameIcon}>
                  <MaterialCommunityIcons name="slot-machine" size={42} color="#D4AF37" />
                </View>
                <View style={styles.gameTextWrap}>
                  <Text style={styles.gameTitle}>Gold Mine Royale</Text>
                  <Text style={styles.gameCopy}>Open the dedicated full-screen mountain slot.</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#A1A1AA" />
              </Pressable>
              <Pressable testID="open-fishing-card" onPress={() => setScreen("fishing")} style={({ pressed }) => [styles.gameCard, styles.gameCardSpacing, pressed && styles.pressed]}>
                <View style={styles.gameIcon}>
                  <MaterialCommunityIcons name="fish" size={42} color="#00E5FF" />
                </View>
                <View style={styles.gameTextWrap}>
                  <Text style={styles.gameTitle}>Fishing Royale Live</Text>
                  <Text style={styles.gameCopy}>Shared live reef room, cannon shots, moving fish, leaderboard.</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#A1A1AA" />
              </Pressable>
              <Pressable testID="open-blackjack-card" onPress={() => setScreen("blackjack")} style={({ pressed }) => [styles.gameCard, styles.gameCardSpacing, pressed && styles.pressed]}>
                <View style={styles.gameIcon}>
                  <MaterialCommunityIcons name="cards-playing" size={42} color="#10B981" />
                </View>
                <View style={styles.gameTextWrap}>
                  <Text style={styles.gameTitle}>Live Blackjack</Text>
                  <Text style={styles.gameCopy}>Multiplayer tables, hit/stand/double, beat the dealer for big wins.</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#A1A1AA" />
              </Pressable>
              <Text style={styles.statusText}>{message}</Text>
            </View>
          )}

          {false && (
            <View>
              <View style={styles.slotTopBar}>
                <View>
                  <Text style={styles.slotTitle}>Flat-Mountain Royale</Text>
                  <Text style={styles.slotSubTitle}>5 reels • 10 paylines • server result</Text>
                </View>
                <View style={styles.jackpotBadge}>
                  <Text style={styles.jackpotLabel}>GRAND</Text>
                  <Text style={styles.jackpotValue}>{jackpotMeter.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
                </View>
              </View>
              {freeSpinsRemaining > 0 && bonusCurrency === currency && (
                <Animated.View style={[styles.freeSpinBanner, { transform: [{ scale: pulse }] }]}> 
                  <MaterialCommunityIcons name="star-four-points" size={20} color="#08080A" />
                  <Text style={styles.freeSpinBannerText}>{freeSpinsRemaining} FREE SPINS ACTIVE • {bonusMultiplier}X WINS</Text>
                </Animated.View>
              )}
              <View style={styles.slotCabinet}>
                <LinearGradient colors={["#3A0F12", "#111118", "#050507"]} style={styles.slotMachineFrame}>
                  <View style={styles.slotMarquee}>
                    <Ionicons name="flash" size={18} color="#D4AF37" />
                    <Text style={styles.slotKicker}>{currency === "gc" ? "GOLD COIN MODE" : "SWEEPS COIN MODE"}</Text>
                    <Ionicons name="flash" size={18} color="#D4AF37" />
                  </View>
                  <View style={styles.slotGrid}>
                    {slotGrid.map((row, rowIndex) => (
                      <View key={`row-${rowIndex}`} style={styles.slotGridRow}>
                        {row.map((symbol, colIndex) => {
                          const isWinning = winningLines.some((line) => colIndex < line.matches && line.pattern[colIndex] === rowIndex);
                          return <SlotSymbol key={`${rowIndex}-${colIndex}-${symbol}`} symbol={symbol} active={isWinning} spinning={spinning} />;
                        })}
                      </View>
                    ))}
                  </View>
                  <View style={styles.machineFooter}>
                    <Text style={styles.machineFooterText}>{freeSpinsRemaining > 0 && bonusCurrency === currency ? "FREE SPIN" : `BET ${Number(bet || 0).toLocaleString()} ${currency.toUpperCase()}`}</Text>
                    <Text style={styles.machineFooterText}>10 LINES</Text>
                  </View>
                </LinearGradient>
                {celebration && <CelebrationOverlay celebration={celebration as NonNullable<Celebration>} scale={celebrateScale} opacity={celebrateOpacity} />}
                <Text style={[styles.slotMessage, winningLines.length > 0 && styles.winMessage]}>{message}</Text>
                <PaylineSummary lines={winningLines} currency={currency} />
              </View>

              <View style={styles.currencySwitch}>
                <Pressable testID="gc-switch" onPress={() => setCurrency("gc")} style={[styles.currencyButton, currency === "gc" && styles.currencyActiveGold]}>
                  <Text style={[styles.currencyText, currency === "gc" && styles.currencyTextActive]}>GC</Text>
                </Pressable>
                <Pressable testID="sc-switch" onPress={() => setCurrency("sc")} style={[styles.currencyButton, currency === "sc" && styles.currencyActiveSweeps]}>
                  <Text style={[styles.currencyText, currency === "sc" && styles.currencyTextActive]}>SC</Text>
                </Pressable>
              </View>

              <View style={styles.betCard}>
                <Text style={styles.inputLabel}>BET AMOUNT</Text>
                <View style={styles.betRow}>
                  <Pressable testID="bet-minus" onPress={() => setBet(String(Math.max(currency === "gc" ? 1 : 0.1, Number(bet) - (currency === "gc" ? 50 : 0.5))))} style={styles.betAdjust}>
                    <Text style={styles.betAdjustText}>-</Text>
                  </Pressable>
                  <TextInput testID="bet-input" value={bet} onChangeText={setBet} keyboardType="decimal-pad" style={styles.betInput} />
                  <Pressable testID="bet-plus" onPress={() => setBet(String(Number(bet) + (currency === "gc" ? 50 : 0.5)))} style={styles.betAdjust}>
                    <Text style={styles.betAdjustText}>+</Text>
                  </Pressable>
                </View>
                <Text style={styles.balanceHint}>Available: {currentBalance.toLocaleString()} {currency.toUpperCase()}</Text>
              </View>

              <Pressable testID="spin-button" disabled={spinning} onPress={spin} style={({ pressed }) => [styles.spinButton, pressed && styles.pressed, spinning && styles.disabled]}>
                <Text style={styles.spinButtonText}>{spinning ? "SPINNING" : freeSpinsRemaining > 0 && bonusCurrency === currency ? "FREE SPIN" : "SPIN"}</Text>
              </Pressable>
            </View>
          )}

          {screen === "store" && (
            <View>
              <SectionTitle title="Coin Store" />
              <Text style={styles.storeNote}>Stripe test checkout is connected. Gold Coin packages can include promotional Sweeps Coins bonuses.</Text>
              {packages.map((pkg) => (
                <View key={pkg.id} style={styles.packageCard}>
                  <View>
                    <Text style={styles.packageLabel}>{pkg.price_label}</Text>
                    <Text style={styles.packageName}>{pkg.name}</Text>
                    <Text style={styles.packageCopy}>{pkg.gold_coins.toLocaleString()} GC + {pkg.bonus_sweeps_coins.toFixed(2)} bonus SC</Text>
                  </View>
                  <Pressable testID={`buy-${pkg.id}`} disabled={busy} onPress={() => buyPackage(pkg.id)} style={({ pressed }) => [styles.packageBadge, pressed && styles.pressed]}>
                    <Text style={styles.packageBadgeText}>${pkg.amount_usd.toFixed(2)}</Text>
                  </Pressable>
                </View>
              ))}
              <Text style={styles.statusText}>{message}</Text>
            </View>
          )}

          {screen === "redeem" && (
            <View>
              <SectionTitle title="Sweeps Redemption" />
              <Text style={styles.storeNote}>Minimum redemption is {eligibilityConfig?.minimum_redemption_sc ?? 10} SC. Restricted states: {eligibilityConfig?.restricted_states.join(", ") || "loading"}. SC is held during compliance and payout review.</Text>
              <View style={styles.ruleCard}>
                <CasinoInput label="Amount SC" value={redeemAmount} onChangeText={setRedeemAmount} keyboardType="default" />
                <CasinoInput label="Legal Name" value={legalName} onChangeText={setLegalName} />
                <CasinoInput label="Address" value={address} onChangeText={setAddress} />
                <CasinoInput label="State" value={stateCode} onChangeText={(value) => setStateCode(value.toUpperCase().slice(0, 2))} />
                <CasinoInput label="Phone" value={phone} onChangeText={setPhone} />
                <CasinoInput label="Date of Birth" value={dob} onChangeText={setDob} />
                <View style={styles.currencySwitch}>
                  <Pressable testID="payout-bank" onPress={() => setPayoutMethod("bank_transfer")} style={[styles.currencyButton, payoutMethod === "bank_transfer" && styles.toggleActive]}>
                    <Text style={[styles.currencyText, payoutMethod === "bank_transfer" && styles.currencyTextActive]}>Bank</Text>
                  </Pressable>
                  <Pressable testID="payout-debit" onPress={() => setPayoutMethod("debit_card")} style={[styles.currencyButton, payoutMethod === "debit_card" && styles.toggleActive]}>
                    <Text style={[styles.currencyText, payoutMethod === "debit_card" && styles.currencyTextActive]}>Debit</Text>
                  </Pressable>
                </View>
                {payoutMethod === "bank_transfer" ? (
                  <View style={styles.payoutBox}>
                    <CasinoInput label="Bank Holder" value={bankHolder} onChangeText={setBankHolder} />
                    <CasinoInput label="Bank Name" value={bankName} onChangeText={setBankName} />
                    <CasinoInput label="Routing Number" value={routingNumber} onChangeText={setRoutingNumber} />
                    <CasinoInput label="Account Last4" value={bankLast4} onChangeText={(value) => setBankLast4(value.slice(0, 4))} />
                  </View>
                ) : (
                  <View style={styles.payoutBox}>
                    <CasinoInput label="Cardholder" value={cardholderName} onChangeText={setCardholderName} />
                    <CasinoInput label="Card Last4" value={cardLast4} onChangeText={(value) => setCardLast4(value.slice(0, 4))} />
                    <CasinoInput label="Exp Month" value={cardExpMonth} onChangeText={(value) => setCardExpMonth(value.slice(0, 2))} />
                    <CasinoInput label="Exp Year" value={cardExpYear} onChangeText={(value) => setCardExpYear(value.slice(0, 4))} />
                  </View>
                )}
                <Pressable testID="eligibility-check" onPress={() => setEligibilityConfirmed((v) => !v)} style={styles.ageRow}>
                  <Ionicons name={eligibilityConfirmed ? "checkbox" : "square-outline"} size={22} color="#D4AF37" />
                  <Text style={styles.ageText}>I confirm eligibility and accurate redemption details.</Text>
                </Pressable>
                <Pressable testID="state-check" onPress={() => setStateConfirmed((v) => !v)} style={styles.ageRow}>
                  <Ionicons name={stateConfirmed ? "checkbox" : "square-outline"} size={22} color="#D4AF37" />
                  <Text style={styles.ageText}>I confirm my state is accurate and redemption is allowed there.</Text>
                </Pressable>
                <Pressable testID="offsite-age-check" onPress={() => setOffsiteAgeConfirmed((v) => !v)} style={styles.ageRow}>
                  <Ionicons name={offsiteAgeConfirmed ? "checkbox" : "square-outline"} size={22} color="#D4AF37" />
                  <Text style={styles.ageText}>I understand age verification is handled offsite.</Text>
                </Pressable>
                <Pressable testID="submit-redemption" disabled={busy} onPress={submitRedemption} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}>
                  <Text style={styles.primaryButtonText}>{busy ? "Submitting..." : "Submit Redemption"}</Text>
                </Pressable>
              </View>
              <SectionTitle title="My Requests" />
              {redemptions.length === 0 ? <Text style={styles.storeNote}>No redemption requests yet.</Text> : redemptions.map((item) => (
                <View key={item.redemption_id} style={styles.transactionRow}>
                  <View>
                    <Text style={styles.transactionTitle}>{item.amount_sc.toFixed(2)} SC • {item.status.replace("_", " ")}</Text>
                    <Text style={styles.transactionMeta}>{item.legal_name} • {item.state || "--"} • {item.payout_summary || "payout on file"}</Text>
                  </View>
                  <Text style={styles.transactionAmount}>{item.status.toUpperCase()}</Text>
                </View>
              ))}
              <Text style={styles.statusText}>{message}</Text>
            </View>
          )}

          {screen === "activity" && (
            <View>
              <SectionTitle title="Activity" />
              {transactions.length === 0 ? <Text style={styles.storeNote}>No wallet activity yet.</Text> : transactions.map((tx) => (
                <View key={tx.transaction_id} style={styles.transactionRow}>
                  <View>
                    <Text style={styles.transactionTitle}>{tx.note}</Text>
                    <Text style={styles.transactionMeta}>{tx.type.replace("_", " ")} • {tx.currency.toUpperCase()}</Text>
                  </View>
                  <Text style={[styles.transactionAmount, tx.amount >= 0 ? styles.positive : styles.negative]}>{tx.amount >= 0 ? "+" : ""}{tx.amount}</Text>
                </View>
              ))}
            </View>
          )}

          {screen === "rules" && (
            <View>
              <SectionTitle title="Responsible Play" />
              <RuleItem title="Social casino" body="Gold Coins are for entertainment play. Sweeps Coins are promotional credits." />
              <RuleItem title="No direct SC purchase" body="Sweeps Coins are awarded through bonuses or promotions, not sold directly." />
              <RuleItem title="Play safely" body="Set limits, take breaks, and only play where eligible." />
              <RuleItem title="Audit trail" body="Wallet changes are recorded in your activity history." />
            </View>
          )}

          {screen === "admin" && user.role === "admin" && (
            <View>
              <SectionTitle title="Admin Dashboard" />
              {adminSummary && (
                <View style={styles.adminGrid}>
                  <AdminMetric label="Users" value={String(adminSummary.users)} />
                  <AdminMetric label="Pending" value={String(adminSummary.pending_redemptions)} />
                  <AdminMetric label="Purchases" value={String(adminSummary.successful_purchases)} />
                  <AdminMetric label="Revenue" value={`$${adminSummary.purchase_revenue_usd.toFixed(2)}`} />
                </View>
              )}
              <SectionTitle title="Redemption Review" />
              {adminRedemptions.length === 0 ? <Text style={styles.storeNote}>No redemption requests yet.</Text> : adminRedemptions.map((item) => (
                <View key={item.redemption_id} style={styles.adminCard}>
                  <Text style={styles.packageLabel}>{item.status.toUpperCase()}</Text>
                  <Text style={styles.packageName}>{item.amount_sc.toFixed(2)} SC — {item.legal_name}</Text>
                  <Text style={styles.packageCopy}>{item.email}</Text>
                  <Text style={styles.packageCopy}>{item.address}, {item.state || "--"} • {item.phone} • DOB {item.date_of_birth}</Text>
                  <Text style={styles.packageCopy}>{item.payout_summary || "No payout summary"}</Text>
                  {(item.status === "pending" || item.status === "pending_compliance") && (
                    <View style={styles.adminActions}>
                      <Pressable testID={`approve-compliance-${item.redemption_id}`} disabled={busy} onPress={() => decideRedemption(item.redemption_id, "approve-compliance")} style={styles.approveButton}>
                        <Text style={styles.adminActionText}>Approve Compliance</Text>
                      </Pressable>
                      <Pressable testID={`deny-${item.redemption_id}`} disabled={busy} onPress={() => decideRedemption(item.redemption_id, "deny")} style={styles.denyButton}>
                        <Text style={styles.adminActionText}>Deny</Text>
                      </Pressable>
                    </View>
                  )}
                  {(item.status === "approved" || item.status === "payout_pending") && (
                    <View style={styles.adminActions}>
                      <Pressable testID={`mark-paid-${item.redemption_id}`} disabled={busy} onPress={() => decideRedemption(item.redemption_id, "mark-paid")} style={styles.approveButton}>
                        <Text style={styles.adminActionText}>Mark Paid</Text>
                      </Pressable>
                      <Pressable testID={`deny-${item.redemption_id}`} disabled={busy} onPress={() => decideRedemption(item.redemption_id, "deny")} style={styles.denyButton}>
                        <Text style={styles.adminActionText}>Deny + Refund</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}
              <Text style={styles.statusText}>{message}</Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.tabs}>
          <Tab id="lobby" active={screen} icon="home" label="Lobby" onPress={setScreen} />
          <Tab id="slots" active={screen} icon="sparkles" label="Slots" onPress={setScreen} />
          <Tab id="store" active={screen} icon="wallet" label="Store" onPress={setScreen} />
          <Tab id="redeem" active={screen} icon="cash" label="Redeem" onPress={setScreen} />
          <Tab id="activity" active={screen} icon="receipt" label="Activity" onPress={setScreen} />
          {user.role === "admin" ? <Tab id="admin" active={screen} icon="speedometer" label="Admin" onPress={setScreen} /> : <Tab id="rules" active={screen} icon="shield-checkmark" label="Rules" onPress={setScreen} />}
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

function CasinoInput(props: { label: string; value: string; onChangeText: (value: string) => void; secureTextEntry?: boolean; keyboardType?: "default" | "email-address"; autoCapitalize?: "none" | "sentences" }) {
  return (
    <View style={styles.inputWrap}>
      <Text style={styles.inputLabel}>{props.label}</Text>
      <TextInput
        testID={`${props.label.toLowerCase()}-input`}
        value={props.value}
        onChangeText={props.onChangeText}
        secureTextEntry={props.secureTextEntry}
        keyboardType={props.keyboardType || "default"}
        autoCapitalize={props.autoCapitalize || "sentences"}
        placeholderTextColor="#5B5B66"
        style={styles.input}
      />
    </View>
  );
}

function WalletPill({ label, value, color, icon }: { label: string; value: string; color: string; icon: "ellipse" | "diamond" }) {
  return (
    <View style={styles.walletPill}>
      <Ionicons name={icon} size={16} color={color} />
      <View>
        <Text style={styles.walletLabel}>{label}</Text>
        <Text style={[styles.walletValue, { color }]}>{value}</Text>
      </View>
    </View>
  );
}

function SectionTitle({ title }: { title: string }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}

function RuleItem({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.ruleCard}>
      <Text style={styles.ruleTitle}>{title}</Text>
      <Text style={styles.ruleBody}>{body}</Text>
    </View>
  );
}

function FullScreenFishingGame({
  wallet,
  tables,
  room,
  currency,
  setCurrency,
  bet,
  setBet,
  busy,
  message,
  hitState,
  joinTable,
  shootFish,
  celebration,
  celebrateScale,
  celebrateOpacity,
  onBack,
}: {
  wallet: Wallet;
  tables: FishingTable[];
  room: FishingRoom | null;
  currency: "gc" | "sc";
  setCurrency: (value: "gc" | "sc") => void;
  bet: string;
  setBet: (value: string) => void;
  busy: boolean;
  message: string;
  hitState: { fishId: string; hit: boolean } | null;
  joinTable: (roomId: string) => void;
  shootFish: (fishId: string) => void;
  celebration: Celebration;
  celebrateScale: Animated.Value;
  celebrateOpacity: Animated.Value;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const currentBalance = currency === "gc" ? wallet.gold_coins : wallet.sweeps_coins;
  if (!room) {
    return (
      <SafeAreaView style={styles.fishingSafe}>
        <LinearGradient colors={["#041B3D", "#063B61", "#03111F"]} style={[styles.fishingScreen, { paddingTop: Math.max(insets.top + 8, 24), paddingBottom: Math.max(insets.bottom + 8, 14) }] }>
          <View style={styles.bubbleOne} />
          <View style={styles.bubbleTwo} />
          <View style={styles.fishingTopBar}>
            <Pressable testID="fishing-back" onPress={onBack} style={styles.roundGlassButton}>
              <Ionicons name="chevron-back" size={24} color="#BFFBFF" />
            </Pressable>
            <View style={styles.fishingTitleWrap}>
              <Text style={styles.fishingTitle}>Fishing Tables</Text>
              <Text style={styles.fishingSubtitle}>Choose a live table • 4 players max</Text>
            </View>
            <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
          </View>
          <View style={styles.fishingWalletRow}>
            <View style={styles.fishingWalletPill}><Ionicons name="ellipse" size={13} color="#FFD700" /><Text style={styles.fishingWalletText}>{wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text></View>
            <View style={styles.fishingWalletPill}><Ionicons name="diamond" size={15} color="#00E5FF" /><Text style={styles.fishingWalletText}>{wallet.sweeps_coins.toFixed(2)}</Text></View>
          </View>
          <Pressable testID="quick-join-fishing" onPress={() => joinTable("")} style={({ pressed }) => [styles.quickJoinFishing, pressed && styles.pressed]}>
            <MaterialCommunityIcons name="seat" size={22} color="#08080A" />
            <Text style={styles.quickJoinFishingText}>Quick Join Open Table</Text>
          </Pressable>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.fishingTablesList}>
            {tables.length === 0 ? <ActivityIndicator color="#00E5FF" size="large" style={{ marginTop: 80 }} /> : tables.map((table) => <FishingTableCard key={table.room_id} table={table} onJoin={() => joinTable(table.room_id)} />)}
          </ScrollView>
        </LinearGradient>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={styles.fishingSafe}>
      <LinearGradient colors={["#041B3D", "#063B61", "#072D45", "#03111F"]} style={[styles.fishingScreen, { paddingTop: Math.max(insets.top + 8, 24), paddingBottom: Math.max(insets.bottom + 8, 14) }] }>
        <View style={styles.bubbleOne} />
        <View style={styles.bubbleTwo} />
        <View style={styles.fishingTopBar}>
          <Pressable testID="fishing-back" onPress={onBack} style={styles.roundGlassButton}>
            <Ionicons name="chevron-back" size={24} color="#BFFBFF" />
          </Pressable>
          <View style={styles.fishingTitleWrap}>
            <Text style={styles.fishingTitle}>Fishing Royale</Text>
            <Text style={styles.fishingSubtitle}>{room?.name || "Joining live reef..."}</Text>
          </View>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        <View style={styles.fishingWalletRow}>
          <View style={styles.fishingWalletPill}><Ionicons name="ellipse" size={13} color="#FFD700" /><Text style={styles.fishingWalletText}>{wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text></View>
          <View style={styles.fishingWalletPill}><Ionicons name="diamond" size={15} color="#00E5FF" /><Text style={styles.fishingWalletText}>{wallet.sweeps_coins.toFixed(2)}</Text></View>
          <View style={styles.fishingJackpot}><Text style={styles.fishingJackpotLabel}>REEF POT</Text><Text style={styles.fishingJackpotValue}>{(room?.jackpot_meter || 50000).toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text></View>
        </View>

        <View style={styles.fishingArena}>
          <FishingReefBackdrop />
          {(room?.fish || []).map((fish) => (
            <FishTarget key={fish.fish_id} fish={fish} busy={busy} hitState={hitState} onPress={() => shootFish(fish.fish_id)} />
          ))}
          <View style={styles.fishingCrosshair}>
            <View style={styles.crosshairRing} />
            <View style={styles.crosshairVertical} />
            <View style={styles.crosshairHorizontal} />
          </View>
          {!room && <ActivityIndicator color="#00E5FF" size="large" style={styles.fishingLoader} />}
          {celebration && <CelebrationOverlay celebration={celebration} scale={celebrateScale} opacity={celebrateOpacity} />}
          <View style={styles.fishingMessagePlate}>
            <Text testID="fishing-message" style={styles.fishingMessageText}>{message}</Text>
          </View>
        </View>

        <View style={styles.fishingLeaderboard}>
          <Text style={styles.fishingSectionLabel}>LIVE CREW</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.playerChipsRow}>
            {(room?.players || []).map((player, index) => (
              <View key={player.user_id} style={styles.playerChip}>
                <Text style={styles.playerRank}>#{index + 1}</Text>
                <Text style={styles.playerNameMini} numberOfLines={1}>{player.name}</Text>
                <Text style={styles.playerScoreMini}>{player.score.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.fishingControls}>
          <View style={styles.fishingCurrencySwitch}>
            <Pressable testID="fishing-gc" onPress={() => setCurrency("gc")} style={[styles.fishingCurrencyButton, currency === "gc" && styles.fullCoinToggleActiveGold]}><Text style={[styles.fullCoinToggleText, currency === "gc" && styles.fullCoinToggleTextActive]}>GC</Text></Pressable>
            <Pressable testID="fishing-sc" onPress={() => setCurrency("sc")} style={[styles.fishingCurrencyButton, currency === "sc" && styles.fullCoinToggleActiveBlue]}><Text style={[styles.fullCoinToggleText, currency === "sc" && styles.fullCoinToggleTextActive]}>SC</Text></Pressable>
          </View>
          <View style={styles.cannonDeck}>
            <View style={styles.fishingBalanceBox}><Text style={styles.panelLabel}>BALANCE</Text><Text style={styles.panelValue}>{currentBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text></View>
            <Pressable testID="fishing-bet-minus" onPress={() => setBet(String(Math.max(currency === "gc" ? 10 : 0.1, Number(bet) - (currency === "gc" ? 25 : 0.25))))} style={styles.levelButton}><Text style={styles.levelButtonText}>−</Text></Pressable>
            <View style={styles.cannonCenter}>
              <Ionicons name="radio-button-on" size={42} color="#FFD700" />
              <TextInput testID="fishing-bet-input" value={bet} onChangeText={setBet} keyboardType="decimal-pad" style={styles.fishingBetInput} />
            </View>
            <Pressable testID="fishing-bet-plus" onPress={() => setBet(String(Number(bet) + (currency === "gc" ? 25 : 0.25)))} style={styles.levelButton}><Text style={styles.levelButtonText}>+</Text></Pressable>
            <View style={styles.fishingBalanceBox}><Text style={styles.panelLabel}>TAP FISH</Text><Text style={styles.panelValue}>{busy ? "..." : "FIRE"}</Text></View>
          </View>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

function FishingReefBackdrop() {
  return (
    <View style={StyleSheet.absoluteFillObject}>
      <LinearGradient colors={["#082B5F", "#077E8F", "#0A4D5D", "#07172F"]} style={styles.reefWaterLayer} />
      <View style={styles.lightRayOne} />
      <View style={styles.lightRayTwo} />
      <View style={styles.shipwreckBody} />
      <View style={styles.shipwreckMast} />
      <TreasureChest />
      <CoralCluster side="left" />
      <CoralCluster side="right" />
      <View style={styles.bubbleTrailA}>{[0, 1, 2, 3].map((i) => <View key={i} style={[styles.bubbleDot, { left: i * 17, top: 42 - i * 12, opacity: 0.28 + i * 0.12 }]} />)}</View>
      <View style={styles.bubbleTrailB}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={[styles.bubbleDotSmall, { left: i * 14, top: i * 9, opacity: 0.25 + i * 0.08 }]} />)}</View>
      <View style={styles.seaFloor} />
    </View>
  );
}

function TreasureChest() {
  return (
    <View style={styles.treasureChestWrap}>
      <LinearGradient colors={["#FFD700", "#B45A00"]} style={styles.chestLid} />
      <LinearGradient colors={["#8B3E00", "#3B1600"]} style={styles.chestBase}>
        <View style={styles.chestLock} />
      </LinearGradient>
      <Text style={styles.chestText}>JACKPOT</Text>
    </View>
  );
}

function CoralCluster({ side }: { side: "left" | "right" }) {
  return (
    <View style={[styles.coralCluster, side === "left" ? styles.coralLeft : styles.coralRight]}>
      <View style={[styles.coralStem, { backgroundColor: "#FF4F8B", height: 86, left: 10 }]} />
      <View style={[styles.coralStem, { backgroundColor: "#9B5CFF", height: 64, left: 34, transform: [{ rotate: "18deg" }] }]} />
      <View style={[styles.coralStem, { backgroundColor: "#35D07F", height: 76, left: 58, transform: [{ rotate: "-16deg" }] }]} />
      <View style={styles.anemoneOne} />
      <View style={styles.anemoneTwo} />
    </View>
  );
}

function FishTarget({ fish, busy, hitState, onPress }: { fish: FishingFish; busy: boolean; hitState: { fishId: string; hit: boolean } | null; onPress: () => void }) {
  const active = hitState?.fishId === fish.fish_id;
  const fishIcon = fish.type === "turtle" ? "turtle" : fish.type === "whale" ? "fishbowl" : fish.type === "shark" ? "shark-fin" : "fish";
  return (
    <Pressable
      testID={`fish-${fish.fish_id}`}
      disabled={busy}
      onPress={onPress}
      style={[styles.fishTarget, { left: `${fish.x}%`, top: `${fish.y}%`, width: fish.size, height: fish.size, transform: [{ translateX: -fish.size / 2 }, { scale: active ? 1.22 : 1 }] }]}
    >
      <View style={[styles.fishGlow, { backgroundColor: fish.color }]} />
      <View style={[styles.fishTail, { borderRightColor: fish.color }]} />
      <LinearGradient colors={["#FFFFFF", fish.color, "#061B2D"]} style={[styles.fishBody, active && (hitState?.hit ? styles.fishHit : styles.fishMiss)]}>
        <View style={styles.fishStripeOne} />
        <View style={styles.fishStripeTwo} />
        <MaterialCommunityIcons name={fishIcon as keyof typeof MaterialCommunityIcons.glyphMap} size={Math.max(30, fish.size * 0.58)} color="#FFFFFF" />
        <View style={styles.fishEye} />
      </LinearGradient>
      {active && <View style={[styles.impactBurst, hitState?.hit ? styles.impactBurstHit : styles.impactBurstMiss]} />}
      <View style={styles.fishMultiplierBadge}><Text style={styles.fishMultiplierText}>{fish.multiplier}x</Text></View>
    </Pressable>
  );
}

function FishingTableCard({ table, onJoin }: { table: FishingTable; onJoin: () => void }) {
  const full = table.seats_taken >= table.max_players;
  return (
    <View style={styles.tableCard}>
      <LinearGradient colors={["rgba(0,229,255,0.16)", "rgba(4,14,31,0.96)"]} style={styles.tableCardInner}>
        <View style={styles.tableCardHeader}>
          <View>
            <Text style={styles.tableName}>{table.name}</Text>
            <Text style={styles.tableMeta}>{table.seats_taken}/{table.max_players} seated • Min {table.min_gc_shot.toLocaleString()} GC</Text>
          </View>
          <View style={[styles.tableStatusPill, full && styles.tableStatusFull]}>
            <Text style={styles.tableStatusText}>{full ? "FULL" : "OPEN"}</Text>
          </View>
        </View>
        <View style={styles.tableSeatsRow}>
          {Array.from({ length: table.max_players }).map((_, index) => {
            const player = table.players[index];
            return (
              <View key={`${table.room_id}-seat-${index}`} style={[styles.tableSeat, player && styles.tableSeatOccupied]}>
                <Ionicons name={player ? "person" : "add"} size={18} color={player ? "#08080A" : "#7CFFFA"} />
                <Text style={[styles.tableSeatText, player && styles.tableSeatTextOccupied]} numberOfLines={1}>{player ? player.name.split(" ")[0] : `Seat ${index + 1}`}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.tableFooterRow}>
          <View>
            <Text style={styles.fishingJackpotLabel}>REEF POT</Text>
            <Text style={styles.tablePot}>{table.jackpot_meter.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
          </View>
          <Pressable testID={`join-${table.room_id}`} disabled={full} onPress={onJoin} style={[styles.joinTableButton, full && styles.disabledButton]}>
            <Text style={styles.joinTableButtonText}>{full ? "Full" : "Join Table"}</Text>
          </Pressable>
        </View>
      </LinearGradient>
    </View>
  );
}

function FullScreenSlotGame({
  wallet,
  currency,
  setCurrency,
  bet,
  setBet,
  currentBalance,
  slotGrid,
  winningLines,
  jackpotMeter,
  freeSpinsRemaining,
  bonusCurrency,
  bonusMultiplier,
  spinning,
  autoSpin,
  turboMode,
  toggleAutoSpin,
  toggleTurboMode,
  message,
  spin,
  celebration,
  celebrateScale,
  celebrateOpacity,
  onBack,
}: {
  wallet: Wallet;
  currency: "gc" | "sc";
  setCurrency: (value: "gc" | "sc") => void;
  bet: string;
  setBet: (value: string) => void;
  currentBalance: number;
  slotGrid: string[][];
  winningLines: WinningLine[];
  jackpotMeter: number;
  freeSpinsRemaining: number;
  bonusCurrency: "gc" | "sc" | null;
  bonusMultiplier: number;
  spinning: boolean;
  autoSpin: boolean;
  turboMode: boolean;
  toggleAutoSpin: () => void;
  toggleTurboMode: () => void;
  message: string;
  spin: () => void;
  celebration: Celebration;
  celebrateScale: Animated.Value;
  celebrateOpacity: Animated.Value;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [promoVisible, setPromoVisible] = useState(true);
  const [showInfo, setShowInfo] = useState(false);
  const bonusActive = freeSpinsRemaining > 0 && bonusCurrency === currency;
  return (
    <SafeAreaView style={styles.fullSlotSafe}>
      <LinearGradient colors={["#090315", "#210B2F", "#6B1F3B", "#100612"]} style={[styles.fullSlotScreen, { paddingTop: Math.max(insets.top + 8, 24), paddingBottom: Math.max(insets.bottom + 8, 14) }] }>
        <View style={styles.mineGlowOne} />
        <View style={styles.mineGlowTwo} />
        <View style={styles.fullTopBar}>
          <Pressable testID="slot-back" onPress={onBack} style={styles.roundGlassButton}>
            <Ionicons name="chevron-back" size={24} color="#FFE9A3" />
          </Pressable>
          <View style={styles.fullWalletStrip}>
            <View style={styles.fullWalletPill}>
              <Ionicons name="ellipse" size={13} color="#FFD700" />
              <Text testID="full-wallet-gc" style={styles.fullWalletText}>{wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
            </View>
            <View style={styles.fullWalletPill}>
              <Ionicons name="diamond" size={15} color="#00E5FF" />
              <Text testID="full-wallet-sc" style={styles.fullWalletText}>{wallet.sweeps_coins.toFixed(2)}</Text>
            </View>
          </View>
          <Pressable testID="slot-info" onPress={() => setShowInfo(true)} style={styles.roundGlassButton}>
            <Ionicons name="information" size={22} color="#FFE9A3" />
          </Pressable>
        </View>

        {promoVisible && (
          <View style={styles.promoBannerMine}>
            <MaterialCommunityIcons name="gift" size={22} color="#FFD700" />
            <View style={styles.promoTextWrap}>
              <Text style={styles.promoTitle}>Mountain Bonus Code</Text>
              <Text style={styles.promoCopy}>Daily drops can unlock Coins, Free Spins, and mine boosts.</Text>
            </View>
            <Pressable testID="promo-close" onPress={() => setPromoVisible(false)} hitSlop={12} style={styles.promoCloseButton}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        )}

        <View style={styles.jackpotRibbonMine}>
          <JackpotTile label="GRAND" value={jackpotMeter.toLocaleString(undefined, { maximumFractionDigits: 0 })} color="#AA1018" />
          <JackpotTile label="MAJOR" value="50,000" color="#034EA2" />
          <JackpotTile label="MINOR" value="10,000" color="#006B3F" />
        </View>

        <View style={styles.mineHeroArea}>
          <View style={styles.mountainPeakLeft} />
          <View style={styles.mountainPeakRight} />
          <LinearGradient colors={["#FFF4B8", "#D4AF37", "#7A3F08"]} style={styles.titleCoin}>
            <Text style={styles.titleCoinTop}>FLAT-MOUNTAIN</Text>
            <Text style={styles.titleCoinMain}>GOLD MINE</Text>
            <Text style={styles.titleCoinBottom}>FREE SPIN COMBO</Text>
          </LinearGradient>
        </View>

        {bonusActive && (
          <View style={styles.fullBonusBanner}>
            <MaterialCommunityIcons name="star-four-points" size={20} color="#08080A" />
            <Text style={styles.fullBonusText}>{freeSpinsRemaining} FREE SPINS • {bonusMultiplier}X WINS</Text>
          </View>
        )}

        <View style={styles.ornateReelFrame}>
          <View style={styles.goldRailTop} />
          <View testID="full-reel-grid" style={styles.fullSlotGrid}>
            {slotGrid.map((row, rowIndex) => (
              <View key={`full-row-${rowIndex}`} style={styles.fullSlotGridRow}>
                {row.map((symbol, colIndex) => {
                  const active = winningLines.some((line) => colIndex < line.matches && line.pattern[colIndex] === rowIndex);
                  return <GoldMineSymbol key={`${rowIndex}-${colIndex}-${symbol}`} symbol={symbol} active={active} spinning={spinning} rowIndex={rowIndex} colIndex={colIndex} />;
                })}
              </View>
            ))}
          </View>
          <View style={styles.reelMessagePlate}>
            <Text testID="full-reel-message" style={styles.reelMessageText}>{bonusActive ? "FREE SPIN ROUND" : message || "HAVE FUN!"}</Text>
          </View>
          <View style={styles.goldRailBottom} />
          {celebration && <CelebrationOverlay celebration={celebration} scale={celebrateScale} opacity={celebrateOpacity} />}
          {showInfo && <SlotInfoPanel onClose={() => setShowInfo(false)} />}
        </View>

        <View style={styles.fullControlsDeck}>
          <View style={styles.fullControlTopRow}>
            <Pressable testID="full-gc-switch" onPress={() => setCurrency("gc")} style={[styles.fullCoinToggle, currency === "gc" && styles.fullCoinToggleActiveGold]}>
              <Text style={[styles.fullCoinToggleText, currency === "gc" && styles.fullCoinToggleTextActive]}>GC</Text>
            </Pressable>
            <Pressable testID="full-sc-switch" onPress={() => setCurrency("sc")} style={[styles.fullCoinToggle, currency === "sc" && styles.fullCoinToggleActiveBlue]}>
              <Text style={[styles.fullCoinToggleText, currency === "sc" && styles.fullCoinToggleTextActive]}>SC</Text>
            </Pressable>
          </View>
          <View style={styles.playLevelPanel}>
            <View style={styles.balancePanelMini}>
              <Text style={styles.panelLabel}>BALANCE</Text>
              <Text testID="full-balance-value" style={styles.panelValue}>{currentBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text>
            </View>
            <Pressable testID="full-bet-minus" onPress={() => setBet(String(Math.max(currency === "gc" ? 1 : 0.1, Number(bet) - (currency === "gc" ? 50 : 0.5))))} style={styles.levelButton}>
              <Text style={styles.levelButtonText}>−</Text>
            </Pressable>
            <View style={styles.playLevelCenter}>
              <Text style={styles.panelLabel}>PLAY LEVEL</Text>
              <TextInput testID="full-bet-input" value={bet} onChangeText={setBet} keyboardType="decimal-pad" style={styles.fullBetInput} />
            </View>
            <Pressable testID="full-bet-plus" onPress={() => setBet(String(Number(bet) + (currency === "gc" ? 50 : 0.5)))} style={styles.levelButton}>
              <Text style={styles.levelButtonText}>+</Text>
            </Pressable>
            <View style={styles.winPanelMini}>
              <Text style={styles.panelLabel}>LINES</Text>
              <Text style={styles.panelValue}>10</Text>
            </View>
          </View>
          <View style={styles.spinControlRow}>
            <Pressable testID="full-auto" onPress={toggleAutoSpin} style={[styles.sideSpinButton, autoSpin && styles.sideSpinButtonActive]}>
              <MaterialCommunityIcons name="autorenew" size={32} color={autoSpin ? "#08080A" : "#FFFFFF"} />
              <Text style={[styles.sideSpinLabel, autoSpin && styles.sideSpinLabelActive]}>AUTO</Text>
            </Pressable>
            <Pressable testID="spin-button" disabled={spinning} onPress={spin} style={({ pressed }) => [styles.giantSpinButton, pressed && styles.pressed, spinning && styles.disabled]}>
              <LinearGradient colors={["#1A2646", "#050914"]} style={styles.giantSpinInner}>
                <MaterialCommunityIcons name={spinning ? "timer-sand" : "refresh"} size={58} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>
            <Pressable testID="full-fast" onPress={toggleTurboMode} style={[styles.sideSpinButton, turboMode && styles.sideSpinButtonActiveBlue]}>
              <MaterialCommunityIcons name="fast-forward" size={34} color={turboMode ? "#08080A" : "#FFFFFF"} />
              <Text style={[styles.sideSpinLabel, turboMode && styles.sideSpinLabelActive]}>FAST</Text>
            </Pressable>
          </View>
          <Text style={styles.fullFooterTicker}>Gold Mine Royale • {bonusActive ? "Bonus round active" : "3+ CROWN scatters unlock Free Spins"}</Text>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

function JackpotTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[styles.jackpotTileMine, { backgroundColor: color }]}> 
      <Text style={styles.jackpotTileLabel}>{label}</Text>
      <Text style={styles.jackpotTileValue}>{value}</Text>
    </View>
  );
}

function SlotInfoPanel({ onClose }: { onClose: () => void }) {
  return (
    <View style={styles.slotInfoOverlay}>
      <View style={styles.slotInfoCard}>
        <View style={styles.slotInfoHeader}>
          <Text style={styles.slotInfoTitle}>Gold Mine Pays</Text>
          <Pressable testID="slot-info-close" onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <Text style={styles.slotInfoText}>• 10 paylines active every spin</Text>
        <Text style={styles.slotInfoText}>• WILD substitutes for paying symbols</Text>
        <Text style={styles.slotInfoText}>• 3+ CROWN scatters award free spins</Text>
        <Text style={styles.slotInfoText}>• Free spin wins pay with 2x multiplier</Text>
      </View>
    </View>
  );
}

function GoldMineSymbol({ symbol, active, spinning, rowIndex, colIndex }: { symbol: string; active: boolean; spinning: boolean; rowIndex: number; colIndex: number }) {
  const iconMap: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
    SEVEN: "numeric-7-box",
    WILD: "star-four-points",
    CROWN: "crown",
    DIAMOND: "diamond-stone",
    BAR: "gold",
    BELL: "bell-ring",
    CHERRY: "fruit-cherries",
    HORSESHOE: "horseshoe",
  };
  const colors: Record<string, string> = {
    SEVEN: "#FF2E2E",
    WILD: "#9B5CFF",
    CROWN: "#FFD700",
    DIAMOND: "#00E5FF",
    BAR: "#FFB000",
    BELL: "#FFDD75",
    CHERRY: "#FF3B6B",
    HORSESHOE: "#35D07F",
  };
  return (
    <LinearGradient testID={`full-symbol-${rowIndex}-${colIndex}`} colors={active ? ["#FFF7C2", "#FFD700"] : ["#09103A", "#02051C"]} style={[styles.goldSymbolTile, active && styles.goldSymbolTileWin, spinning && styles.slotCellSpin]}>
      <MaterialCommunityIcons name={iconMap[symbol] || "diamond-stone"} size={33} color={active ? "#421B00" : colors[symbol] || "#FFD700"} />
    </LinearGradient>
  );
}

function SlotSymbol({ symbol, active, spinning }: { symbol: string; active: boolean; spinning: boolean }) {
  const iconMap: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
    SEVEN: "numeric-7-box",
    WILD: "star-four-points",
    CROWN: "crown",
    DIAMOND: "diamond-stone",
    BAR: "gold",
    BELL: "bell-ring",
    CHERRY: "fruit-cherries",
    HORSESHOE: "horseshoe",
  };
  const labelMap: Record<string, string> = {
    SEVEN: "7",
    WILD: "WILD",
    CROWN: "CROWN",
    DIAMOND: "GEM",
    BAR: "BAR",
    BELL: "BELL",
    CHERRY: "CHERRY",
    HORSESHOE: "LUCK",
  };
  return (
    <View style={[styles.slotCell, active && styles.slotCellWin, spinning && styles.slotCellSpin]}>
      <MaterialCommunityIcons name={iconMap[symbol] || "cards-diamond"} size={27} color={active ? "#08080A" : "#D4AF37"} />
      <Text style={[styles.slotCellLabel, active && styles.slotCellLabelWin]}>{labelMap[symbol] || symbol}</Text>
    </View>
  );
}

function PaylineSummary({ lines, currency }: { lines: WinningLine[]; currency: "gc" | "sc" }) {
  if (!lines.length) {
    return (
      <View style={styles.paylinePanel}>
        <Text style={styles.paylineTitle}>Paylines</Text>
        <Text style={styles.paylineCopy}>Match 3+ from the left on any active line. WILD substitutes for paying symbols.</Text>
      </View>
    );
  }
  return (
    <View style={styles.paylinePanel}>
      <Text style={styles.paylineTitle}>{lines.length} Winning Line{lines.length > 1 ? "s" : ""}</Text>
      {lines.slice(0, 3).map((line) => (
        <Text key={`${line.line}-${line.symbol}`} style={styles.paylineCopy}>Line {line.line}: {line.matches}x {line.symbol} pays {line.win_amount.toLocaleString()} {currency.toUpperCase()}</Text>
      ))}
    </View>
  );
}

function CelebrationOverlay({ celebration, scale, opacity }: { celebration: NonNullable<Celebration>; scale: Animated.Value; opacity: Animated.Value }) {
  const colors = celebration.type === "bonus" ? ["#00E5FF", "#D4AF37"] : celebration.type === "jackpot" ? ["#FF1744", "#D4AF37"] : ["#D4AF37", "#FFFFFF"];
  return (
    <Animated.View pointerEvents="none" style={[styles.celebrationOverlay, { opacity, transform: [{ scale }] }]}> 
      <View style={styles.confettiRow}>
        {[0, 1, 2, 3, 4, 5].map((dot) => <View key={dot} style={[styles.confettiDot, { backgroundColor: colors[dot % 2] }]} />)}
      </View>
      <LinearGradient colors={["rgba(8,8,10,0.94)", "rgba(80,12,16,0.9)"]} style={styles.celebrationCard}>
        <Text style={styles.celebrationTitle}>{celebration.title}</Text>
        <Text style={styles.celebrationSubtitle}>{celebration.subtitle}</Text>
      </LinearGradient>
      <View style={styles.confettiRowBottom}>
        {[0, 1, 2, 3, 4, 5, 6].map((dot) => <View key={dot} style={[styles.confettiDotSmall, { backgroundColor: colors[(dot + 1) % 2] }]} />)}
      </View>
    </Animated.View>
  );
}

function AdminMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.adminMetric}>
      <Text style={styles.walletLabel}>{label}</Text>
      <Text style={styles.adminMetricValue}>{value}</Text>
    </View>
  );
}

function Tab({ id, active, icon, label, onPress }: { id: AppScreen; active: string; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: (id: AppScreen) => void }) {
  const selected = active === id;
  return (
    <Pressable testID={`tab-${id}`} onPress={() => onPress(id)} style={styles.tabButton}>
      <Ionicons name={icon} size={21} color={selected ? "#D4AF37" : "#777783"} />
      <Text style={[styles.tabText, selected && styles.tabActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#08080A" },
  screen: { flex: 1 },
  fullSlotSafe: { flex: 1, backgroundColor: "#090315" },
  fullSlotScreen: { flex: 1, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 8, overflow: "hidden" },
  mineGlowOne: { position: "absolute", width: 420, height: 420, borderRadius: 210, backgroundColor: "rgba(168,64,255,0.28)", top: 120, alignSelf: "center" },
  mineGlowTwo: { position: "absolute", width: 460, height: 280, borderRadius: 230, backgroundColor: "rgba(255,112,67,0.22)", bottom: 80, alignSelf: "center" },
  fullTopBar: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", zIndex: 3 },
  roundGlassButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(8,8,10,0.72)", borderWidth: 1, borderColor: "rgba(255,215,0,0.38)", alignItems: "center", justifyContent: "center" },
  fullWalletStrip: { flex: 1, flexDirection: "row", justifyContent: "center", gap: 8, paddingHorizontal: 8 },
  fullWalletPill: { minHeight: 38, minWidth: 112, borderRadius: 20, backgroundColor: "rgba(7,9,24,0.78)", borderWidth: 1, borderColor: "rgba(255,215,0,0.22)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 10 },
  fullWalletText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  promoBannerMine: { minHeight: 52, marginTop: 3, marginBottom: 4, borderRadius: 18, backgroundColor: "rgba(14,20,39,0.94)", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", zIndex: 3 },
  promoCloseButton: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  promoTextWrap: { flex: 1 },
  promoTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", letterSpacing: 0.8 },
  promoCopy: { color: "#C7CAD8", fontSize: 11, fontWeight: "700", marginTop: 2, lineHeight: 15 },
  jackpotRibbonMine: { flexDirection: "row", gap: 6, marginBottom: 6, zIndex: 2 },
  jackpotTileMine: { flex: 1, minHeight: 40, borderRadius: 14, borderWidth: 2, borderColor: "#FFD700", alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  jackpotTileLabel: { color: "#FFEAA0", fontSize: 8, fontWeight: "900", letterSpacing: 1.3 },
  jackpotTileValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", marginTop: 1 },
  mineHeroArea: { height: 102, alignItems: "center", justifyContent: "center", marginTop: 0, zIndex: 1 },
  mountainPeakLeft: { position: "absolute", left: -30, bottom: 0, width: 190, height: 70, backgroundColor: "rgba(255,214,102,0.35)", transform: [{ rotate: "14deg" }], borderTopLeftRadius: 120, borderTopRightRadius: 26 },
  mountainPeakRight: { position: "absolute", right: -20, bottom: 0, width: 210, height: 80, backgroundColor: "rgba(255,167,38,0.28)", transform: [{ rotate: "-12deg" }], borderTopLeftRadius: 30, borderTopRightRadius: 140 },
  titleCoin: { width: 230, minHeight: 84, borderRadius: 48, borderWidth: 4, borderColor: "#FFECA6", alignItems: "center", justifyContent: "center", shadowColor: "#FFD700", shadowOpacity: 0.55, shadowRadius: 18 },
  titleCoinTop: { color: "#5A2600", fontSize: 11, fontWeight: "900", letterSpacing: 1.8 },
  titleCoinMain: { color: "#5A2600", fontSize: 25, fontWeight: "900", letterSpacing: 1.2, textAlign: "center" },
  titleCoinBottom: { color: "#006B73", fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  fullBonusBanner: { minHeight: 36, borderRadius: 999, backgroundColor: "#FFD700", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 5, borderWidth: 2, borderColor: "#FFF7C2" },
  fullBonusText: { color: "#08080A", fontSize: 12, fontWeight: "900", letterSpacing: 1.1 },
  ornateReelFrame: { borderRadius: 16, backgroundColor: "#031048", borderWidth: 3, borderColor: "#FFD700", paddingHorizontal: 5, paddingVertical: 5, shadowColor: "#FFD700", shadowOpacity: 0.35, shadowRadius: 16, zIndex: 5 },
  goldRailTop: { height: 10, borderRadius: 10, backgroundColor: "#D4AF37", marginBottom: 4 },
  goldRailBottom: { height: 10, borderRadius: 10, backgroundColor: "#D4AF37", marginTop: 4 },
  fullSlotGrid: { backgroundColor: "#020935", borderLeftWidth: 2, borderRightWidth: 2, borderColor: "#B8860B" },
  fullSlotGridRow: { flexDirection: "row", minHeight: 72 },
  goldSymbolTile: { flex: 1, minHeight: 68, marginHorizontal: 2, marginVertical: 2, borderRadius: 8, borderWidth: 1.5, borderColor: "#B8860B", alignItems: "center", justifyContent: "center" },
  goldSymbolTileWin: { borderColor: "#FFFFFF", transform: [{ scale: 1.03 }] },
  reelMessagePlate: { minHeight: 36, marginTop: 4, borderRadius: 12, backgroundColor: "#571174", borderWidth: 2, borderColor: "#D4AF37", alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  reelMessageText: { color: "#FFEAA0", fontWeight: "900", textAlign: "center", fontSize: 13, letterSpacing: 0.6 },
  fullControlsDeck: { flex: 1, justifyContent: "flex-end", paddingTop: 8, zIndex: 10, elevation: 10 },
  fullControlTopRow: { flexDirection: "row", borderRadius: 24, backgroundColor: "rgba(8,8,20,0.88)", borderWidth: 1, borderColor: "rgba(255,215,0,0.24)", padding: 4, marginHorizontal: 4, marginBottom: 8 },
  fullCoinToggle: { flex: 1, minHeight: 42, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  fullCoinToggleActiveGold: { backgroundColor: "#FFD700" },
  fullCoinToggleActiveBlue: { backgroundColor: "#00E5FF" },
  fullCoinToggleText: { color: "#9CA3AF", fontWeight: "900", fontSize: 15 },
  fullCoinToggleTextActive: { color: "#06070A" },
  playLevelPanel: { minHeight: 72, borderRadius: 20, backgroundColor: "rgba(8,8,20,0.9)", borderWidth: 1, borderColor: "rgba(255,215,0,0.22)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, paddingHorizontal: 8, marginHorizontal: 4, overflow: "hidden" },
  balancePanelMini: { width: 68, alignItems: "center" },
  panelLabel: { color: "#FFD700", fontSize: 9, fontWeight: "900", letterSpacing: 1.3, textAlign: "center" },
  panelValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", marginTop: 3, textAlign: "center" },
  levelButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#14213D", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center" },
  levelButtonText: { color: "#FFFFFF", fontSize: 32, fontWeight: "900", lineHeight: 34 },
  playLevelCenter: { width: 76, alignItems: "center" },
  fullBetInput: { width: 72, height: 38, color: "#FFFFFF", fontSize: 20, fontWeight: "900", textAlign: "center", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.2)" },
  winPanelMini: { width: 42, alignItems: "center" },
  spinControlRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28, marginTop: 7, marginBottom: 3 },
  sideSpinButton: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#101B35", borderWidth: 2, borderColor: "rgba(255,255,255,0.48)", alignItems: "center", justifyContent: "center", shadowColor: "#00BFFF", shadowOpacity: 0.6, shadowRadius: 12 },
  sideSpinButtonActive: { backgroundColor: "#FFD700", borderColor: "#FFF7C2", shadowColor: "#FFD700" },
  sideSpinButtonActiveBlue: { backgroundColor: "#00E5FF", borderColor: "#FFFFFF", shadowColor: "#00E5FF" },
  sideSpinLabel: { color: "#FFFFFF", fontSize: 8, fontWeight: "900", marginTop: -2, letterSpacing: 0.5 },
  sideSpinLabelActive: { color: "#08080A" },
  giantSpinButton: { width: 92, height: 92, borderRadius: 46, alignItems: "center", justifyContent: "center", shadowColor: "#00BFFF", shadowOpacity: 0.85, shadowRadius: 18 },
  giantSpinInner: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  fullFooterTicker: { color: "#7CFFFA", textAlign: "center", fontSize: 12, fontWeight: "900", letterSpacing: 0.6, marginBottom: 2 },
  fishingSafe: { flex: 1, backgroundColor: "#03111F" },
  fishingScreen: { flex: 1, paddingHorizontal: 10, overflow: "hidden" },
  bubbleOne: { position: "absolute", width: 280, height: 280, borderRadius: 140, backgroundColor: "rgba(0,229,255,0.16)", top: 120, left: -90 },
  bubbleTwo: { position: "absolute", width: 340, height: 340, borderRadius: 170, backgroundColor: "rgba(155,92,255,0.13)", bottom: 70, right: -110 },
  fishingTopBar: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  fishingTitleWrap: { flex: 1, alignItems: "center" },
  fishingTitle: { color: "#FFFFFF", fontSize: 25, fontWeight: "900", letterSpacing: 1 },
  fishingSubtitle: { color: "#7CFFFA", fontSize: 12, fontWeight: "800", marginTop: 2 },
  liveBadge: { minWidth: 62, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.32)", borderWidth: 1, borderColor: "rgba(124,255,250,0.4)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#10B981" },
  liveText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  fishingWalletRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 8 },
  fishingWalletPill: { flex: 1, height: 42, borderRadius: 21, backgroundColor: "rgba(4,14,31,0.86)", borderWidth: 1, borderColor: "rgba(124,255,250,0.24)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  fishingWalletText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  fishingJackpot: { flex: 1, height: 42, borderRadius: 14, backgroundColor: "#6B1F3B", borderWidth: 2, borderColor: "#FFD700", alignItems: "center", justifyContent: "center" },
  fishingJackpotLabel: { color: "#FFD700", fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  fishingJackpotValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "900" },
  fishingArena: { flex: 1, minHeight: 420, borderRadius: 24, backgroundColor: "rgba(0,31,66,0.72)", borderWidth: 3, borderColor: "#00E5FF", overflow: "hidden", shadowColor: "#00E5FF", shadowOpacity: 0.35, shadowRadius: 18 },
  reefWaterLayer: { ...StyleSheet.absoluteFillObject },
  lightRayOne: { position: "absolute", width: 86, height: 560, top: -80, left: 58, backgroundColor: "rgba(188,255,255,0.16)", transform: [{ rotate: "18deg" }], borderRadius: 60 },
  lightRayTwo: { position: "absolute", width: 58, height: 500, top: -40, right: 70, backgroundColor: "rgba(188,255,255,0.10)", transform: [{ rotate: "-20deg" }], borderRadius: 50 },
  shipwreckBody: { position: "absolute", left: -36, top: 148, width: 148, height: 44, borderRadius: 18, backgroundColor: "rgba(62,34,16,0.48)", transform: [{ rotate: "-24deg" }], borderWidth: 1, borderColor: "rgba(255,217,127,0.20)" },
  shipwreckMast: { position: "absolute", left: 74, top: 96, width: 7, height: 118, borderRadius: 5, backgroundColor: "rgba(97,55,26,0.56)", transform: [{ rotate: "-26deg" }] },
  treasureChestWrap: { position: "absolute", top: 34, alignSelf: "center", width: 102, height: 82, alignItems: "center" },
  chestLid: { width: 84, height: 30, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderColor: "#FFECA6" },
  chestBase: { width: 98, height: 42, borderRadius: 10, borderWidth: 2, borderColor: "#FFECA6", alignItems: "center", justifyContent: "center" },
  chestLock: { width: 16, height: 20, borderRadius: 5, backgroundColor: "#FFD700", borderWidth: 1, borderColor: "#5A2600" },
  chestText: { color: "#FFD700", fontSize: 10, fontWeight: "900", textShadowColor: "#000", textShadowRadius: 4, marginTop: 2 },
  coralCluster: { position: "absolute", bottom: -8, width: 112, height: 112 },
  coralLeft: { left: -8 },
  coralRight: { right: -12, transform: [{ scaleX: -1 }] },
  coralStem: { position: "absolute", bottom: 18, width: 13, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.28)" },
  anemoneOne: { position: "absolute", bottom: 10, left: 12, width: 54, height: 36, borderRadius: 24, backgroundColor: "rgba(255,79,139,0.62)" },
  anemoneTwo: { position: "absolute", bottom: 4, left: 48, width: 58, height: 42, borderRadius: 28, backgroundColor: "rgba(53,208,127,0.52)" },
  bubbleTrailA: { position: "absolute", left: 42, top: 72, width: 100, height: 90 },
  bubbleTrailB: { position: "absolute", right: 54, top: 170, width: 100, height: 100 },
  bubbleDot: { position: "absolute", width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.72)", backgroundColor: "rgba(124,255,250,0.18)" },
  bubbleDotSmall: { position: "absolute", width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.62)", backgroundColor: "rgba(124,255,250,0.14)" },
  seaFloor: { position: "absolute", left: -20, right: -20, bottom: -18, height: 88, borderTopLeftRadius: 110, borderTopRightRadius: 110, backgroundColor: "rgba(255,184,77,0.46)", borderTopWidth: 2, borderColor: "rgba(255,236,166,0.35)" },
  fishingLoader: { marginTop: 160 },
  fishTarget: { position: "absolute", alignItems: "center", justifyContent: "center" },
  fishGlow: { position: "absolute", width: "125%", height: "125%", borderRadius: 999, opacity: 0.24, shadowOpacity: 0.9, shadowRadius: 12 },
  fishTail: { position: "absolute", left: -8, width: 0, height: 0, borderTopWidth: 14, borderBottomWidth: 14, borderRightWidth: 22, borderTopColor: "transparent", borderBottomColor: "transparent" },
  fishBody: { width: "100%", height: "82%", borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "rgba(255,255,255,0.82)", shadowColor: "#FFFFFF", shadowOpacity: 0.45, shadowRadius: 8 },
  fishStripeOne: { position: "absolute", left: "26%", width: 7, height: "62%", borderRadius: 5, backgroundColor: "rgba(255,255,255,0.28)", transform: [{ rotate: "18deg" }] },
  fishStripeTwo: { position: "absolute", right: "24%", width: 6, height: "48%", borderRadius: 5, backgroundColor: "rgba(255,255,255,0.20)", transform: [{ rotate: "-18deg" }] },
  fishEye: { position: "absolute", right: "20%", top: "24%", width: 8, height: 8, borderRadius: 4, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#07172F" },
  fishHit: { borderColor: "#FFD700", transform: [{ scale: 1.08 }] },
  fishMiss: { opacity: 0.55 },
  impactBurst: { position: "absolute", width: 86, height: 86, borderRadius: 43, borderWidth: 4, opacity: 0.85 },
  impactBurstHit: { borderColor: "#FFD700", backgroundColor: "rgba(255,215,0,0.20)" },
  impactBurstMiss: { borderColor: "#FFFFFF", backgroundColor: "rgba(255,255,255,0.10)" },
  fishMultiplierBadge: { position: "absolute", bottom: -10, minWidth: 34, borderRadius: 999, backgroundColor: "rgba(4,14,31,0.9)", borderWidth: 1, borderColor: "#FFD700", paddingHorizontal: 5, paddingVertical: 2 },
  fishMultiplierText: { color: "#FFD700", fontSize: 10, fontWeight: "900", textAlign: "center" },
  fishingMessagePlate: { position: "absolute", left: 14, right: 14, bottom: 14, minHeight: 44, borderRadius: 16, backgroundColor: "rgba(4,14,31,0.84)", borderWidth: 1, borderColor: "rgba(124,255,250,0.4)", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  fishingMessageText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900", textAlign: "center" },
  fishingCrosshair: { position: "absolute", alignSelf: "center", bottom: 88, width: 58, height: 58, alignItems: "center", justifyContent: "center", opacity: 0.86 },
  crosshairRing: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, borderColor: "rgba(255,255,255,0.84)" },
  crosshairVertical: { position: "absolute", width: 3, height: 58, backgroundColor: "rgba(255,255,255,0.84)" },
  crosshairHorizontal: { position: "absolute", width: 58, height: 3, backgroundColor: "rgba(255,255,255,0.84)" },
  fishingLeaderboard: { minHeight: 84, marginTop: 8, borderRadius: 18, backgroundColor: "rgba(4,14,31,0.82)", borderWidth: 1, borderColor: "rgba(124,255,250,0.2)", padding: 10 },
  fishingSectionLabel: { color: "#7CFFFA", fontWeight: "900", fontSize: 11, letterSpacing: 1.4, marginBottom: 7 },
  playerChipsRow: { gap: 8, paddingRight: 8 },
  playerChip: { width: 112, minHeight: 44, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", paddingHorizontal: 9, paddingVertical: 6 },
  playerRank: { color: "#FFD700", fontSize: 10, fontWeight: "900" },
  playerNameMini: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  playerScoreMini: { color: "#7CFFFA", fontSize: 12, fontWeight: "900" },
  fishingControls: { paddingTop: 8 },
  fishingTablesList: { paddingTop: 12, paddingBottom: 24, gap: 12 },
  quickJoinFishing: { minHeight: 50, borderRadius: 999, backgroundColor: "#00E5FF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 10, borderWidth: 2, borderColor: "#FFFFFF" },
  quickJoinFishingText: { color: "#08080A", fontSize: 15, fontWeight: "900" },
  tableCard: { borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: "rgba(124,255,250,0.28)", marginBottom: 12 },
  tableCardInner: { padding: 15 },
  tableCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  tableName: { color: "#FFFFFF", fontSize: 20, fontWeight: "900" },
  tableMeta: { color: "#7CFFFA", fontSize: 12, fontWeight: "800", marginTop: 4 },
  tableStatusPill: { minWidth: 62, height: 30, borderRadius: 15, backgroundColor: "#10B981", alignItems: "center", justifyContent: "center" },
  tableStatusFull: { backgroundColor: "#8B0000" },
  tableStatusText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  tableSeatsRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  tableSeat: { flex: 1, minHeight: 58, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(124,255,250,0.22)", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  tableSeatOccupied: { backgroundColor: "#FFD700", borderColor: "#FFF7C2" },
  tableSeatText: { color: "#7CFFFA", fontSize: 10, fontWeight: "900", marginTop: 3, textAlign: "center" },
  tableSeatTextOccupied: { color: "#08080A" },
  tableFooterRow: { marginTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tablePot: { color: "#FFFFFF", fontSize: 19, fontWeight: "900" },
  joinTableButton: { minWidth: 118, minHeight: 46, borderRadius: 999, backgroundColor: "#00E5FF", alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  joinTableButtonText: { color: "#08080A", fontWeight: "900" },
  fishingCurrencySwitch: { flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(4,14,31,0.9)", borderWidth: 1, borderColor: "rgba(124,255,250,0.24)", padding: 4, marginBottom: 7 },
  fishingCurrencyButton: { flex: 1, height: 38, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  cannonDeck: { minHeight: 78, borderRadius: 22, backgroundColor: "rgba(4,14,31,0.95)", borderWidth: 1, borderColor: "rgba(124,255,250,0.32)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, gap: 4 },
  fishingBalanceBox: { width: 70, alignItems: "center" },
  cannonCenter: { width: 88, alignItems: "center", justifyContent: "center" },
  fishingBetInput: { width: 76, height: 28, color: "#FFFFFF", fontSize: 20, fontWeight: "900", textAlign: "center", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.22)" },
  centerScreen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  loadingText: { color: "#D4AF37", fontWeight: "800", letterSpacing: 1 },
  authWrap: { flex: 1 },
  authDismissArea: { flex: 1 },
  authScroll: { padding: 24, paddingTop: 64, paddingBottom: 40 },
  brandMark: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderColor: "rgba(212,175,55,0.35)", backgroundColor: "rgba(20,20,25,0.9)", alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 20 },
  authKicker: { color: "#D4AF37", textAlign: "center", fontSize: 12, fontWeight: "900", letterSpacing: 4 },
  authTitle: { color: "#FFFFFF", textAlign: "center", fontSize: 36, fontWeight: "900", marginTop: 8 },
  authSubtitle: { color: "#A1A1AA", textAlign: "center", fontSize: 16, lineHeight: 23, marginTop: 10, marginBottom: 24 },
  authToggle: { flexDirection: "row", backgroundColor: "#141419", borderRadius: 999, padding: 5, marginBottom: 18, borderWidth: 1, borderColor: "rgba(212,175,55,0.18)" },
  toggleButton: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  toggleActive: { backgroundColor: "#D4AF37" },
  toggleText: { color: "#A1A1AA", fontWeight: "800" },
  toggleTextActive: { color: "#08080A" },
  inputWrap: { marginBottom: 14 },
  inputLabel: { color: "#A1A1AA", fontSize: 12, fontWeight: "900", letterSpacing: 2, marginBottom: 8 },
  input: { minHeight: 54, borderRadius: 16, backgroundColor: "#141419", borderWidth: 1, borderColor: "#27272A", color: "#FFFFFF", paddingHorizontal: 16, fontSize: 16 },
  ageRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 8, minHeight: 44 },
  ageText: { color: "#A1A1AA", flex: 1, lineHeight: 20 },
  primaryButton: { minHeight: 56, borderRadius: 999, backgroundColor: "#D4AF37", alignItems: "center", justifyContent: "center", marginTop: 14 },
  primaryButtonText: { color: "#08080A", fontSize: 16, fontWeight: "900", letterSpacing: 1 },
  googleButton: { minHeight: 54, borderRadius: 999, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, marginTop: 12 },
  googleText: { color: "#111111", fontWeight: "900", fontSize: 15 },
  statusText: { color: "#A1A1AA", textAlign: "center", marginTop: 18, lineHeight: 20 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.6 },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  welcome: { color: "#A1A1AA", fontSize: 13, fontWeight: "700" },
  playerName: { color: "#FFFFFF", fontSize: 22, fontWeight: "900", marginTop: 2 },
  iconButton: { minWidth: 46, minHeight: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)" },
  walletRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingBottom: 14 },
  walletPill: { flex: 1, minHeight: 62, borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", padding: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  walletLabel: { color: "#A1A1AA", fontSize: 11, fontWeight: "800" },
  walletValue: { fontSize: 16, fontWeight: "900", marginTop: 3 },
  content: { paddingHorizontal: 20, paddingBottom: 112 },
  heroCard: { borderRadius: 24, overflow: "hidden", marginTop: 8, marginBottom: 26, borderWidth: 1, borderColor: "rgba(212,175,55,0.32)" },
  heroInner: { padding: 22 },
  heroKicker: { color: "#D4AF37", fontSize: 12, fontWeight: "900", letterSpacing: 3 },
  heroTitle: { color: "#FFFFFF", fontSize: 27, fontWeight: "900", marginTop: 8 },
  heroCopy: { color: "#A1A1AA", fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 18 },
  heroButton: { alignSelf: "flex-start", backgroundColor: "#D4AF37", minHeight: 46, paddingHorizontal: 20, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  heroButtonText: { color: "#08080A", fontWeight: "900" },
  disabledButton: { backgroundColor: "#5B5B66" },
  liveFeatureCard: { borderRadius: 22, overflow: "hidden", marginBottom: 24, borderWidth: 1, borderColor: "rgba(0,229,255,0.34)" },
  goldFeatureCard: { borderColor: "rgba(255,215,0,0.38)", marginBottom: 12 },
  liveFeatureInner: { minHeight: 104, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 },
  liveFeatureIcon: { width: 62, height: 62, borderRadius: 20, backgroundColor: "rgba(0,229,255,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(0,229,255,0.35)" },
  goldFeatureIcon: { width: 62, height: 62, borderRadius: 20, backgroundColor: "rgba(255,215,0,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,215,0,0.35)" },
  sectionTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "900", marginBottom: 14 },
  gameCard: { minHeight: 124, borderRadius: 22, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.22)", padding: 16, flexDirection: "row", alignItems: "center", gap: 14 },
  gameCardSpacing: { marginTop: 12 },
  gameIcon: { width: 72, height: 72, borderRadius: 20, backgroundColor: "#1F1F26", alignItems: "center", justifyContent: "center" },
  gameTextWrap: { flex: 1 },
  gameTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  gameCopy: { color: "#A1A1AA", fontSize: 14, lineHeight: 20, marginTop: 5 },
  slotTopBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 12 },
  slotTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "900" },
  slotSubTitle: { color: "#A1A1AA", marginTop: 4, fontSize: 13, fontWeight: "700" },
  jackpotBadge: { minWidth: 108, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: "#1F1F26", borderWidth: 1, borderColor: "rgba(212,175,55,0.38)", alignItems: "center" },
  jackpotLabel: { color: "#D4AF37", fontSize: 10, fontWeight: "900", letterSpacing: 2 },
  jackpotValue: { color: "#FFFFFF", fontWeight: "900", fontSize: 15, marginTop: 2 },
  freeSpinBanner: { minHeight: 46, borderRadius: 999, backgroundColor: "#D4AF37", paddingHorizontal: 16, marginBottom: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  freeSpinBannerText: { color: "#08080A", fontWeight: "900", letterSpacing: 1.2, fontSize: 12 },
  slotCabinet: { borderRadius: 28, backgroundColor: "#08080A", borderWidth: 1, borderColor: "rgba(212,175,55,0.35)", padding: 10, alignItems: "center" },
  slotMachineFrame: { width: "100%", borderRadius: 24, padding: 12, borderWidth: 2, borderColor: "#D4AF37", shadowColor: "#D4AF37", shadowOpacity: 0.25, shadowRadius: 14 },
  slotMarquee: { minHeight: 38, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.35)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 12 },
  slotKicker: { color: "#D4AF37", fontSize: 12, fontWeight: "900", letterSpacing: 3 },
  slotGrid: { backgroundColor: "#050507", borderRadius: 18, padding: 7, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  slotGridRow: { flexDirection: "row", justifyContent: "space-between", gap: 6, marginBottom: 6 },
  slotCell: { flex: 1, minHeight: 74, borderRadius: 14, backgroundColor: "#F5F1E8", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#352D18" },
  slotCellWin: { backgroundColor: "#D4AF37", borderColor: "#FFFFFF", transform: [{ scale: 1.03 }] },
  slotCellSpin: { opacity: 0.82 },
  slotCellLabel: { color: "#141419", fontWeight: "900", fontSize: 9, marginTop: 3, letterSpacing: 0.7 },
  slotCellLabelWin: { color: "#08080A" },
  machineFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingHorizontal: 6 },
  machineFooterText: { color: "#D4AF37", fontWeight: "900", fontSize: 12, letterSpacing: 1.4 },
  slotMessage: { color: "#A1A1AA", textAlign: "center", marginTop: 18, lineHeight: 21 },
  winMessage: { color: "#D4AF37", fontWeight: "900" },
  paylinePanel: { alignSelf: "stretch", borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.18)", padding: 14, marginTop: 12 },
  paylineTitle: { color: "#FFFFFF", fontWeight: "900", fontSize: 15 },
  paylineCopy: { color: "#A1A1AA", marginTop: 6, lineHeight: 19, fontSize: 13 },
  celebrationOverlay: { position: "absolute", top: 92, left: 18, right: 18, zIndex: 20, alignItems: "center" },
  celebrationCard: { width: "100%", borderRadius: 24, paddingVertical: 24, paddingHorizontal: 16, alignItems: "center", borderWidth: 2, borderColor: "#D4AF37" },
  celebrationTitle: { color: "#D4AF37", fontSize: 36, fontWeight: "900", letterSpacing: 3, textAlign: "center" },
  celebrationSubtitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", marginTop: 8, textAlign: "center", letterSpacing: 1 },
  confettiRow: { flexDirection: "row", gap: 12, marginBottom: -8, zIndex: 21 },
  confettiRowBottom: { flexDirection: "row", gap: 10, marginTop: -8, zIndex: 21 },
  confettiDot: { width: 12, height: 22, borderRadius: 6, transform: [{ rotate: "24deg" }] },
  confettiDotSmall: { width: 9, height: 18, borderRadius: 5, transform: [{ rotate: "-18deg" }] },
  slotInfoOverlay: { position: "absolute", left: 14, right: 14, top: 54, zIndex: 30, alignItems: "center" },
  slotInfoCard: { width: "100%", borderRadius: 20, backgroundColor: "rgba(8,8,20,0.96)", borderWidth: 2, borderColor: "#FFD700", padding: 16 },
  slotInfoHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  slotInfoTitle: { color: "#FFD700", fontWeight: "900", fontSize: 20 },
  slotInfoText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 22 },
  currencySwitch: { flexDirection: "row", backgroundColor: "#141419", borderRadius: 18, padding: 5, marginTop: 18, borderWidth: 1, borderColor: "rgba(212,175,55,0.16)" },
  currencyButton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  currencyActiveGold: { backgroundColor: "#FFDF00" },
  currencyActiveSweeps: { backgroundColor: "#00E5FF" },
  currencyText: { color: "#A1A1AA", fontWeight: "900" },
  currencyTextActive: { color: "#08080A" },
  betCard: { marginTop: 16, backgroundColor: "#141419", borderRadius: 20, padding: 16, borderWidth: 1, borderColor: "rgba(212,175,55,0.18)" },
  betRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  betAdjust: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#1F1F26" },
  betAdjustText: { color: "#D4AF37", fontSize: 24, fontWeight: "900" },
  betInput: { flex: 1, height: 54, borderRadius: 16, borderWidth: 1, borderColor: "#27272A", color: "#FFFFFF", textAlign: "center", fontSize: 22, fontWeight: "900", backgroundColor: "#08080A" },
  balanceHint: { color: "#A1A1AA", marginTop: 10, textAlign: "center" },
  spinButton: { minHeight: 64, marginTop: 18, borderRadius: 999, backgroundColor: "#8B0000", borderWidth: 1, borderColor: "#D4AF37", alignItems: "center", justifyContent: "center" },
  spinButtonText: { color: "#FFFFFF", fontSize: 22, fontWeight: "900", letterSpacing: 4 },
  storeNote: { color: "#A1A1AA", lineHeight: 22, marginBottom: 16 },
  packageCard: { minHeight: 96, borderRadius: 20, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", padding: 16, marginBottom: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  packageLabel: { color: "#D4AF37", fontSize: 11, fontWeight: "900", letterSpacing: 2 },
  packageName: { color: "#FFFFFF", fontSize: 18, fontWeight: "900", marginTop: 4 },
  packageCopy: { color: "#A1A1AA", marginTop: 5 },
  packageBadge: { backgroundColor: "#1F1F26", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  packageBadgeText: { color: "#D4AF37", fontWeight: "900", fontSize: 12 },
  transactionRow: { minHeight: 74, borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.14)", padding: 14, marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  transactionTitle: { color: "#FFFFFF", fontWeight: "800", maxWidth: 230 },
  transactionMeta: { color: "#A1A1AA", marginTop: 4, textTransform: "capitalize" },
  transactionAmount: { fontWeight: "900", fontSize: 16 },
  positive: { color: "#10B981" },
  negative: { color: "#EF4444" },
  ruleCard: { borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.18)", padding: 16, marginBottom: 12 },
  ruleTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  ruleBody: { color: "#A1A1AA", lineHeight: 22, marginTop: 8 },
  payoutBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(212,175,55,0.14)" },
  adminGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 18 },
  adminMetric: { width: "48%", minHeight: 78, borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", padding: 14, justifyContent: "center" },
  adminMetricValue: { color: "#D4AF37", fontSize: 22, fontWeight: "900", marginTop: 6 },
  adminCard: { borderRadius: 20, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.22)", padding: 16, marginBottom: 12 },
  adminActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  approveButton: { flex: 1, minHeight: 46, borderRadius: 999, backgroundColor: "#10B981", alignItems: "center", justifyContent: "center" },
  denyButton: { flex: 1, minHeight: 46, borderRadius: 999, backgroundColor: "#8B0000", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D4AF37" },
  adminActionText: { color: "#FFFFFF", fontWeight: "900" },
  tabs: { position: "absolute", left: 12, right: 12, bottom: 12, minHeight: 72, borderRadius: 28, backgroundColor: "rgba(20,20,25,0.96)", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingHorizontal: 6 },
  tabButton: { minWidth: 58, minHeight: 58, alignItems: "center", justifyContent: "center", gap: 4 },
  tabText: { color: "#777783", fontSize: 11, fontWeight: "800" },
  tabActive: { color: "#D4AF37" },
});