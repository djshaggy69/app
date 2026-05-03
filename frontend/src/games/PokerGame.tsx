import React, { useEffect, useState, useCallback } from "react";
import SoundManager from "../utils/SoundManager";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Animated,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CelebrationOverlay } from "../components/SharedComponents";
import type { Wallet, Celebration } from "../types";

// ─── Constants ────────────────────────────────────────────────────────────────
const SUIT_SYMBOLS: Record<string, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
const SUIT_COLORS: Record<string, string> = { s: "#FFFFFF", h: "#FF4444", d: "#FF4444", c: "#FFFFFF" };
const STUD_INFO = "Five-card stud showdown. Winner pays 1:1.";

// ─── Card Component ───────────────────────────────────────────────────────────
function PokerCard({ card, faceDown = false }: { card: string; faceDown?: boolean }) {
  if (faceDown) {
    return (
      <View style={styles.card}>
        <LinearGradient colors={["#1A237E","#283593","#1A237E"]} style={styles.cardInner}>
          <MaterialCommunityIcons name="cards" size={28} color="#4FC3F7" />
        </LinearGradient>
      </View>
    );
  }
  if (!card) return <View style={[styles.card, styles.cardEmpty]} />;
  const rank = card.length > 2 ? card.slice(0, -1) : card[0];
  const suitKey = card[card.length - 1];
  const suit = SUIT_SYMBOLS[suitKey] || suitKey;
  const color = SUIT_COLORS[suitKey] || "#FFFFFF";
  return (
    <View style={styles.card}>
      <LinearGradient colors={["#FAFAFA","#E8E8E8"]} style={styles.cardInner}>
        <Text style={[styles.cardRank, { color }]}>{rank === "T" ? "10" : rank}</Text>
        <Text style={[styles.cardSuit, { color }]}>{suit}</Text>
      </LinearGradient>
    </View>
  );
}

// ─── Hand Display ─────────────────────────────────────────────────────────────
function HandDisplay({ cards, label, faceDown = false, handRank }: { cards: string[]; label: string; faceDown?: boolean; handRank?: string | null }) {
  return (
    <View style={styles.handSection}>
      <Text style={styles.handLabel}>{label}</Text>
      {handRank && <Text style={styles.handRankText}>{handRank}</Text>}
      <View style={styles.handCards}>
      {cards.length === 0
          ? Array.from({ length: 5 }).map((_, i) => <View key={i} style={[styles.card, styles.cardEmpty]} />)
          : cards.map((c, i) => <PokerCard key={i} card={c} faceDown={faceDown && i === 0} />)}
      </View>
    </View>
  );
}

// ─── Table Card (Lobby) ───────────────────────────────────────────────────────
function PokerTableCard({ table, onJoin }: { table: any; onJoin: () => void }) {
  return (
    <Pressable onPress={onJoin} style={styles.tableCard}>
      <LinearGradient colors={["rgba(155,92,255,0.12)","rgba(8,8,20,0.96)"]} style={styles.tableCardInner}>
        <View style={styles.tableCardHeader}>
          <View>
            <Text style={styles.tableName}>{table.name}</Text>
            <Text style={styles.tableMeta}>{table.player_count}/{table.max_players} seated • Five Card Stud</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: table.status === "resolved" ? "#D4AF37" : table.status === "waiting" ? "#10B981" : "#9B5CFF" }]}>
            <Text style={styles.statusText}>{table.status === "waiting" ? "OPEN" : table.status.toUpperCase()}</Text>
          </View>
        </View>
        <View style={styles.joinBtn}>
          <Text style={styles.joinBtnText}>Join Table →</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

// ─── Main Five Card Stud Game ───────────────────────────────────────────────
export default function PokerGame({
  wallet,
  onBack,
  token: tokenProp,
  setWallet: setWalletProp,
  userId,
}: {
  wallet: Wallet;
  onBack: () => void;
  token?: string;
  setWallet?: (w: Wallet) => void;
  userId?: string;
}) {
  const insets = useSafeAreaInsets();
  const API_BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";
  const token = tokenProp || null;
  const [tables, setTables] = useState<any[]>([]);
  const [room, setRoom] = useState<any | null>(null);
  const [walletStateInner, setWalletStateInner] = useState<Wallet>(wallet);
  const walletState = walletStateInner;
  const setWalletState = (w: Wallet) => { setWalletStateInner(w); setWalletProp?.(w); };
  const [currency, setCurrency] = useState<"gc" | "sc">("gc");
  const [anteInput, setAnteInput] = useState("100");
  const [streetBetInput, setStreetBetInput] = useState("100");
  const [message, setMessage] = useState("Choose a table to start playing!");
  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState<Celebration>(null);
  const celebScale = React.useRef(new Animated.Value(1)).current;
  const celebOpacity = React.useRef(new Animated.Value(1)).current;

  const apiFetch = useCallback(async (path: string, opts: any = {}) => {
    const t = token || "";
    const res = await fetch(`${API_BASE}/api${path}`, {
      ...opts,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}`, ...(opts.headers || {}) },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Request failed");
    return data;
  }, [token, API_BASE]);

  useEffect(() => { loadTables(); }, []);

  // Poll room
  useEffect(() => {
    if (!room || !token) return;
    const interval = setInterval(() => {
      apiFetch(`/game/poker/room/${room.room_id}`)
        .then(d => { setRoom(d.room); setWalletState(d.wallet); })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(interval);
  }, [room?.room_id, token]);

  useEffect(() => {
    if (!room) return;
    if (room.status === "betting_1") {
      setMessage("Three cards dealt. Place your first bet or fold.");
    } else if (room.status === "betting_2") {
      setMessage("Fourth card dealt. Place your final bet or fold.");
    } else if (room.status === "resolved") {
      setMessage("Showdown complete.");
    }
  }, [room?.status]);

  const loadTables = async () => {
    try {
      const d = await apiFetch("/game/poker/tables");
      setTables(d.tables || []); setWalletState(d.wallet);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Error loading tables"); }
  };

  const joinTable = async (roomId?: string) => {
    try {
      const d = await apiFetch("/game/poker/join", { method: "POST", body: JSON.stringify({ room_id: roomId || null }) });
      setRoom(d.room); setWalletState(d.wallet); setMessage("Place your Ante to start!");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Join failed"); }
  };

  const placeBet = async () => {
    if (!room || busy) return;
    setBusy(true);
    SoundManager.playChip();
    try {
      const ante = parseFloat(anteInput) || 0;
      const d = await apiFetch("/game/poker/bet", {
        method: "POST",
        body: JSON.stringify({ room_id: room.room_id, ante, pair_plus: 0, currency }),
      });
      setRoom(d.room); setWalletState(d.wallet); setMessage(d.message || "Ante placed!");
      if (ante > 0) setStreetBetInput(String(ante));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Bet failed"); }
    setBusy(false);
  };

  const dealCards = async () => {
    if (!room || busy) return;
    setBusy(true);
    try {
      const d = await apiFetch("/game/poker/deal", { method: "POST", body: JSON.stringify({ room_id: room.room_id }) });
      setRoom(d.room); setWalletState(d.wallet);
      // Staggered card deal sounds
      SoundManager.playCardDeal();
      setTimeout(() => SoundManager.playCardDeal(), 150);
      setTimeout(() => SoundManager.playCardDeal(), 300);
      if (d.room.status === "resolved") {
        const me = d.room.players?.find((p: any) => p.user_id === (userId || walletState.user_id));
        if (me && me.winnings > 0) {
          SoundManager.playWin();
          setCelebration({ title: `+${me.winnings.toFixed(0)} ${currency.toUpperCase()}`, subtitle: me.hand_rank || "WIN", type: "win" });
          setTimeout(() => setCelebration(null), 3500);
        } else {
          SoundManager.playLose();
        }
        setMessage(`Dealer: ${d.room.dealer_hand_rank || ""} • ${me?.hand_rank || ""}`.trim());
      } else {
        setMessage(d.message || "Cards dealt!");
      }
    } catch (e) { setMessage(e instanceof Error ? e.message : "Deal failed"); }
    setBusy(false);
  };

  const placeStreetBet = async (action: "bet" | "fold") => {
    if (!room || busy) return;
    setBusy(true);
    try {
      const betAmount = action === "bet" ? parseFloat(streetBetInput) || 0 : 0;
      const d = await apiFetch("/game/poker/action", {
        method: "POST",
        body: JSON.stringify({ room_id: room.room_id, action, bet_amount: betAmount }),
      });
      setRoom(d.room); setWalletState(d.wallet);
      if (d.room.status === "resolved") {
        const me = d.room.players?.find((p: any) => p.user_id === (userId || walletState.user_id));
        if (me && me.winnings > 0) {
          SoundManager.playWin();
          setCelebration({ title: `+${me.winnings.toFixed(0)} ${currency.toUpperCase()}`, subtitle: me.hand_rank || "WIN", type: "win" });
          setTimeout(() => setCelebration(null), 3500);
        } else {
          SoundManager.playLose();
        }
        setMessage("Showdown complete.");
      } else {
        setMessage(d.message || "Bet recorded");
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Action failed");
    }
    setBusy(false);
  };

  const newRound = async () => {
    if (!room) return;
    try {
      const d = await apiFetch("/game/poker/new-round", { method: "POST", body: JSON.stringify({ room_id: room.room_id }) });
      setRoom(d.room); setWalletState(d.wallet); setMessage("Place your Ante to start!");
    } catch (e) {}
  };

  // Find my player
  const playerId = userId || walletState.user_id;
  const myPlayer = room?.players?.find((p: any) => p.user_id === playerId);
  const isResolved = room?.status === "resolved";
  const isWaiting = room?.status === "waiting";
  const isBetting1 = room?.status === "betting_1";
  const isBetting2 = room?.status === "betting_2";
  const myStatus = myPlayer?.status;
  const myStreetBets = myPlayer?.street_bets?.length || 0;
  const canBetRound1 = isBetting1 && myStreetBets < 1 && myStatus !== "folded";
  const canBetRound2 = isBetting2 && myStreetBets < 2 && myStatus !== "folded";
  const waitingOnOthers =
    (isBetting1 && myStreetBets >= 1) || (isBetting2 && myStreetBets >= 2);

  // ─── LOBBY ───────────────────────────────────────────────────────────────────
  if (!room) {
    return (
      <SafeAreaView style={styles.safe}>
        <LinearGradient colors={["#070012","#150025","#070012"]} style={[styles.screen, { paddingTop: Math.max(insets.top+8, 24) }]}>
          <View style={styles.topBar}>
            <Pressable onPress={onBack} style={styles.backBtn}><Ionicons name="chevron-back" size={24} color="#C084FC" /></Pressable>
            	<Text style={styles.gameTitle}>Five Card Stud</Text>
            <View style={[styles.liveBadge, {borderColor:"rgba(192,132,252,0.4)"}]}><View style={[styles.liveDot,{backgroundColor:"#A855F7"}]} /><Text style={[styles.liveText,{color:"#C084FC"}]}>LIVE</Text></View>
          </View>
          <View style={styles.walletRow}>
            <View style={styles.walletPill}><Ionicons name="ellipse" size={13} color="#FFD700" /><Text style={styles.walletText}>{walletState.gold_coins.toLocaleString(undefined,{maximumFractionDigits:0})}</Text></View>
            <View style={styles.walletPill}><Ionicons name="diamond" size={14} color="#00E5FF" /><Text style={styles.walletText}>{walletState.sweeps_coins.toFixed(2)}</Text></View>
          </View>
          <View style={styles.paytable}>
            <Text style={styles.paytableTitle}>Five Card Stud</Text>
            <Text style={styles.paytablePays}>{STUD_INFO}</Text>
          </View>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
            {tables.length === 0 ? <ActivityIndicator color="#C084FC" size="large" style={{ marginTop: 60 }} />
              : tables.map(t => <PokerTableCard key={t.room_id} table={t} onJoin={() => joinTable(t.room_id)} />)}
          </ScrollView>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  // ─── GAME TABLE ───────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#070012","#150025","#070012"]} style={[styles.screen, { paddingTop: Math.max(insets.top+4,16), paddingBottom: Math.max(insets.bottom+4,8) }]}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable onPress={() => { setRoom(null); loadTables(); }} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color="#C084FC" />
          </Pressable>
          <View style={styles.walletRow}>
            <View style={styles.walletPill}><Ionicons name="ellipse" size={12} color="#FFD700" /><Text style={styles.walletText}>{walletState.gold_coins.toLocaleString(undefined,{maximumFractionDigits:0})}</Text></View>
            <View style={styles.walletPill}><Ionicons name="diamond" size={13} color="#00E5FF" /><Text style={styles.walletText}>{walletState.sweeps_coins.toFixed(2)}</Text></View>
          </View>
          <View style={[styles.liveBadge,{borderColor:"rgba(192,132,252,0.4)"}]}><View style={[styles.liveDot,{backgroundColor:"#A855F7"}]}/><Text style={[styles.liveText,{color:"#C084FC"}]}>LIVE</Text></View>
        </View>

        {/* Dealer area */}
        <View style={styles.dealerArea}>
          <HandDisplay
            label="DEALER"
            cards={room.dealer_hand || []}
            faceDown={!isResolved}
            handRank={isResolved ? room.dealer_hand_rank : null}
          />
          {isResolved && room.dealer_qualifies !== null && (
            <View style={[styles.qualifyBadge, room.dealer_qualifies ? styles.qualifyYes : styles.qualifyNo]}>
              <Text style={styles.qualifyText}>{room.dealer_qualifies ? "Qualifies ✓" : "No Qualify"}</Text>
            </View>
          )}
        </View>

        {/* Message */}
        <View style={styles.msgPlate}>
          <Text style={styles.msgText}>{message}</Text>
        </View>

        {/* Players area */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.playersRow}>
          {(room.players || []).map((player: any) => {
            const isMe = player.user_id === playerId;
            const outcomeColor = player.outcome === "win" ? "#10B981" : player.outcome === "lose" ? "#EF4444" : player.outcome === "push" ? "#D4AF37" : "#9B5CFF";
            return (
              <View key={player.user_id} style={[styles.playerCard, isMe && styles.playerCardMe]}>
                <Text style={styles.playerCardName} numberOfLines={1}>{player.name}</Text>
                <View style={styles.handCards}>
                  {player.hand?.length > 0
                    ? player.hand.map((c: string, i: number) => <PokerCard key={i} card={c} />)
                    : Array.from({length:5}).map((_,i) => <View key={i} style={[styles.card, styles.cardEmpty]} />)}
                </View>
                {player.hand_rank && <Text style={styles.playerHandRank}>{player.hand_rank}</Text>}
                {player.outcome && (
                  <View style={[styles.outcomeBadge, { backgroundColor: outcomeColor }]}>
                    <Text style={styles.outcomeText}>
                      {player.outcome === "dealer_no_qualify" ? "No Qualify" : player.outcome.toUpperCase()}
                      {player.winnings > 0 ? ` +${player.winnings.toFixed(0)}` : ""}
                    </Text>
                  </View>
                )}
                <Text style={styles.playerBetInfo}>
                  {player.ante > 0 ? `Ante: ${player.ante}` : ""}
                  {player.street_bets?.length ? `  Bets: ${player.street_bets.join(" + ")}` : ""}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        {celebration && (
          <CelebrationOverlay celebration={celebration} scale={celebScale} opacity={celebOpacity} />
        )}

        {/* Action Panel */}
        <View style={styles.actionPanel}>
          {isWaiting && (!myPlayer || myPlayer.status === "waiting") && (
            <>
              <View style={styles.currencyRow}>
                <Pressable onPress={() => setCurrency("gc")} style={[styles.currBtn, currency==="gc" && styles.currBtnGold]}>
                  <Text style={[styles.currBtnText, currency==="gc" && styles.currBtnTextActive]}>GC</Text>
                </Pressable>
                <Pressable onPress={() => setCurrency("sc")} style={[styles.currBtn, currency==="sc" && styles.currBtnBlue]}>
                  <Text style={[styles.currBtnText, currency==="sc" && styles.currBtnTextActive]}>SC</Text>
                </Pressable>
              </View>
              <View style={styles.betInputsRow}>
                <View style={styles.betInputGroup}>
                  <Text style={styles.betInputLabel}>ANTE</Text>
                  <TextInput value={anteInput} onChangeText={setAnteInput} keyboardType="decimal-pad" style={styles.betInput} />
                </View>
              </View>
              <Pressable testID="poker-place-bets-btn" onPress={placeBet} disabled={busy} style={[styles.primaryBtn, {backgroundColor:"#9B5CFF"}]}>
                <Text style={styles.primaryBtnText}>{busy ? "Placing…" : "Place Ante"}</Text>
              </Pressable>
            </>
          )}

          {isWaiting && myPlayer?.status === "bet" && (
            <Pressable testID="poker-deal-btn" onPress={dealCards} disabled={busy} style={[styles.primaryBtn, {backgroundColor:"#D4AF37"}]}>
              <MaterialCommunityIcons name="cards" size={22} color="#08080A" />
              <Text style={[styles.primaryBtnText, {color:"#08080A"}]}>{busy ? "Dealing…" : "Deal Cards"}</Text>
            </Pressable>
          )}

          {(canBetRound1 || canBetRound2) && (
            <>
              <View style={styles.betInputsRow}>
                <View style={styles.betInputGroup}>
                  <Text style={styles.betInputLabel}>{canBetRound1 ? "BET ROUND 1" : "BET ROUND 2"}</Text>
                  <TextInput value={streetBetInput} onChangeText={setStreetBetInput} keyboardType="decimal-pad" style={styles.betInput} />
                </View>
              </View>
              <View style={styles.playFoldRow}>
                <Pressable testID="poker-bet-btn" onPress={() => placeStreetBet("bet")} disabled={busy} style={[styles.actionBtn, {backgroundColor:"#10B981"}]}>
                  <Text style={styles.actionBtnText}>{busy ? "Betting…" : "BET"}</Text>
                </Pressable>
                <Pressable testID="poker-fold-btn" onPress={() => placeStreetBet("fold")} disabled={busy} style={[styles.actionBtn, {backgroundColor:"#EF4444"}]}>
                  <Text style={styles.actionBtnText}>FOLD</Text>
                </Pressable>
              </View>
            </>
          )}

          {waitingOnOthers && (
            <View style={styles.msgPlate}><Text style={styles.msgText}>Waiting for other players…</Text></View>
          )}


          {isResolved && (
            <Pressable onPress={newRound} style={[styles.primaryBtn, {backgroundColor:"#D4AF37", marginTop: 8}]}>
              <MaterialCommunityIcons name="refresh" size={22} color="#08080A" />
              <Text style={[styles.primaryBtnText, {color:"#08080A"}]}>New Round</Text>
            </Pressable>
          )}

        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#070012" },
  screen: { flex: 1, paddingHorizontal: 10, overflow: "hidden" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, minHeight: 44 },
  backBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(155,92,255,0.15)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(155,92,255,0.4)" },
  gameTitle: { color: "#C084FC", fontSize: 22, fontWeight: "900", letterSpacing: 1 },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 5, minWidth: 58, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.5)", borderWidth: 1, justifyContent: "center", paddingHorizontal: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 10, fontWeight: "900" },
  walletRow: { flexDirection: "row", gap: 6, marginVertical: 4 },
  walletPill: { flex: 1, height: 36, borderRadius: 18, backgroundColor: "rgba(8,8,20,0.8)", borderWidth: 1, borderColor: "rgba(155,92,255,0.22)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  walletText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  paytable: { marginHorizontal: 16, borderRadius: 16, backgroundColor: "rgba(155,92,255,0.12)", borderWidth: 1, borderColor: "rgba(155,92,255,0.3)", padding: 12, marginBottom: 8 },
  paytableTitle: { color: "#C084FC", fontWeight: "900", fontSize: 14, marginBottom: 8, textAlign: "center" },
  paytableRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  paytableHand: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  paytablePays: { color: "#FFD700", fontSize: 13, fontWeight: "900" },
  dealerArea: { alignItems: "center", marginBottom: 6 },
  handSection: { alignItems: "center" },
  handLabel: { color: "#9CA3AF", fontSize: 11, fontWeight: "900", letterSpacing: 1.4, marginBottom: 4 },
  handRankText: { color: "#C084FC", fontSize: 13, fontWeight: "900", marginBottom: 4 },
  handCards: { flexDirection: "row", gap: 5, justifyContent: "center" },
  card: { width: 48, height: 70, borderRadius: 8, overflow: "hidden", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.3)" },
  cardEmpty: { backgroundColor: "rgba(255,255,255,0.04)", borderStyle: "dashed" },
  cardInner: { flex: 1, alignItems: "center", justifyContent: "center", padding: 4 },
  cardRank: { fontSize: 16, fontWeight: "900" },
  cardSuit: { fontSize: 18, fontWeight: "900", marginTop: -4 },
  qualifyBadge: { marginTop: 8, minWidth: 120, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  qualifyYes: { backgroundColor: "#10B981" },
  qualifyNo: { backgroundColor: "#6B7280" },
  qualifyText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  msgPlate: { minHeight: 40, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: "rgba(155,92,255,0.3)", justifyContent: "center", alignItems: "center", paddingHorizontal: 12, marginVertical: 4 },
  msgText: { color: "#FFFFFF", fontWeight: "900", textAlign: "center", fontSize: 13 },
  playersRow: { maxHeight: 220 },
  playerCard: { width: 230, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", padding: 10, marginRight: 10, alignItems: "center" },
  playerCardMe: { borderColor: "#C084FC", backgroundColor: "rgba(155,92,255,0.15)" },
  playerCardName: { color: "#FFFFFF", fontWeight: "900", fontSize: 12, marginBottom: 6 },
  playerHandRank: { color: "#C084FC", fontSize: 11, fontWeight: "800", marginTop: 4 },
  outcomeBadge: { marginTop: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  outcomeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  ppResult: { color: "#D4AF37", fontSize: 10, fontWeight: "700", marginTop: 3, textAlign: "center" },
  playerBetInfo: { color: "#9CA3AF", fontSize: 10, fontWeight: "700", marginTop: 3 },
  actionPanel: { paddingTop: 6 },
  currencyRow: { flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(8,8,20,0.9)", borderWidth: 1, borderColor: "rgba(155,92,255,0.3)", padding: 4, marginBottom: 8 },
  currBtn: { flex: 1, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  currBtnGold: { backgroundColor: "#FFD700" },
  currBtnBlue: { backgroundColor: "#00E5FF" },
  currBtnText: { color: "#9CA3AF", fontWeight: "900", fontSize: 14 },
  currBtnTextActive: { color: "#06070A" },
  betInputsRow: { flexDirection: "row", gap: 10, marginBottom: 8 },
  betInputGroup: { flex: 1, alignItems: "center" },
  betInputLabel: { color: "#C084FC", fontSize: 10, fontWeight: "900", letterSpacing: 1, marginBottom: 4 },
  betInput: { width: "100%", height: 44, borderRadius: 12, borderWidth: 2, borderColor: "#D4AF37", color: "#FFFFFF", fontSize: 18, fontWeight: "900", textAlign: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  primaryBtn: { minHeight: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },
  playFoldRow: { flexDirection: "row", gap: 12 },
  actionBtn: { flex: 1, minHeight: 64, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  actionBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16, textAlign: "center" },
  myHandInfo: { marginTop: 6 },
  myHandHint: { color: "#9CA3AF", fontSize: 12, textAlign: "center" },
  tableCard: { borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: "rgba(155,92,255,0.3)" },
  tableCardInner: { padding: 16 },
  tableCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  tableName: { color: "#FFFFFF", fontSize: 19, fontWeight: "900" },
  tableMeta: { color: "#C084FC", fontSize: 12, fontWeight: "700", marginTop: 3 },
  statusPill: { minWidth: 68, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  statusText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  joinBtn: { minHeight: 44, borderRadius: 22, backgroundColor: "#9B5CFF", alignItems: "center", justifyContent: "center", marginTop: 12 },
  joinBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 14 },
});
