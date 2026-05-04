import React, { useEffect, useRef, useState, useCallback } from "react";
import SoundManager from "../utils/SoundManager";
import {
  Animated,
  View,
  Text,
  Pressable,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  ActivityIndicator,
  Easing,
  Dimensions,
  TextInput,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  G,
  Path,
  Text as SvgText,
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { CelebrationOverlay } from "../components/SharedComponents";
import type { Wallet, Celebration } from "../types";

// ─── Roulette Constants ───────────────────────────────────────────────────────
const WHEEL_SIZE = Math.min(Dimensions.get("window").width - 40, 340);
const WHEEL_R = WHEEL_SIZE / 2;
const NUM_POCKETS = 38;
const SECTOR_ANGLE = 360 / NUM_POCKETS;
// American roulette wheel order (standard)
const WHEEL_ORDER = [0,28,9,26,30,11,7,20,32,17,5,22,34,15,3,24,36,13,1,"00",27,10,25,29,12,8,19,31,18,6,21,33,16,4,23,35,14,2];
const RED_NUMS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const OUTSIDE_BETS = [
  { label: "RED", type: "red", color: "#C0392B" },
  { label: "BLACK", type: "black", color: "#1a1a2e" },
  { label: "ODD", type: "odd", color: "#2C3E50" },
  { label: "EVEN", type: "even", color: "#2C3E50" },
  { label: "1-18", type: "low", color: "#1B4332" },
  { label: "19-36", type: "high", color: "#1B4332" },
  { label: "1st 12", type: "dozen1", color: "#4A235A" },
  { label: "2nd 12", type: "dozen2", color: "#4A235A" },
  { label: "3rd 12", type: "dozen3", color: "#4A235A" },
];

function pocketColor(n: string | number): string {
  if (n === "00" || n === 0) return "#1B6B35";
  return RED_NUMS.has(Number(n)) ? "#C0392B" : "#1a1a2e";
}

// ─── SVG Roulette Wheel ───────────────────────────────────────────────────────
function RouletteWheel({
  spinAnim,
  ballAnim,
  winnerIndex,
}: {
  spinAnim: Animated.Value;
  ballAnim: Animated.Value;
  winnerIndex: number | null;
}) {
  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const ballSpin = ballAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "-360deg"],
  });
  const r = WHEEL_R;
  const innerR = r * 0.42;
  const ballRadius = 7;
  const ballOrbitR = r * 0.84;

  // Build pie slices
  const slices = WHEEL_ORDER.map((num, i) => {
    const startAngle = i * SECTOR_ANGLE - 90;
    const endAngle = startAngle + SECTOR_ANGLE;
    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;
    const x1 = r + r * Math.cos(startRad);
    const y1 = r + r * Math.sin(startRad);
    const x2 = r + r * Math.cos(endRad);
    const y2 = r + r * Math.sin(endRad);
    const ix1 = r + innerR * Math.cos(startRad);
    const iy1 = r + innerR * Math.sin(startRad);
    const ix2 = r + innerR * Math.cos(endRad);
    const iy2 = r + innerR * Math.sin(endRad);
    const d = `M ${ix1} ${iy1} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} L ${ix2} ${iy2} A ${innerR} ${innerR} 0 0 0 ${ix1} ${iy1} Z`;
    const midAngle = startAngle + SECTOR_ANGLE / 2;
    const midRad = (midAngle * Math.PI) / 180;
    const textR = r * 0.72;
    const tx = r + textR * Math.cos(midRad);
    const ty = r + textR * Math.sin(midRad);
    const isWinner = winnerIndex === i;
    return { num, i, d, tx, ty, midAngle, color: pocketColor(num), isWinner };
  });

  return (
    <View style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}>
      <Animated.View style={{ transform: [{ rotate: spin }] }}>
        <Svg width={WHEEL_SIZE} height={WHEEL_SIZE}>
        <Defs>
          <RadialGradient id="wheelOuter" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#CFA84B" />
            <Stop offset="55%" stopColor="#9B6B1B" />
            <Stop offset="100%" stopColor="#4B2F08" />
          </RadialGradient>
          <RadialGradient id="wheelInner" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#1E1E28" />
            <Stop offset="100%" stopColor="#0A0A12" />
          </RadialGradient>
          <SvgLinearGradient id="ringGloss" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="rgba(255,255,255,0.55)" />
            <Stop offset="60%" stopColor="rgba(255,255,255,0.05)" />
            <Stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </SvgLinearGradient>
        </Defs>
        {/* Outer ring */}
          <Circle cx={r} cy={r} r={r - 1} fill="url(#wheelOuter)" stroke="#FFD700" strokeWidth={3} />
          <Circle cx={r} cy={r} r={r - 6} fill="none" stroke="url(#ringGloss)" strokeWidth={6} />
          {/* Sectors */}
          {slices.map(({ num, i, d, tx, ty, midAngle, color, isWinner }) => (
            <G key={i}>
              <Path d={d} fill={isWinner ? "#FFD700" : color} stroke="#B8860B" strokeWidth={0.8} />
              <SvgText
                x={tx} y={ty}
                fontSize={Number(num) > 9 || num === "00" ? 9 : 11}
                fontWeight="900"
                fill={isWinner ? "#000" : "#FFFFFF"}
                textAnchor="middle"
                alignmentBaseline="middle"
                rotation={midAngle + 90}
                origin={`${tx},${ty}`}
              >
                {String(num)}
              </SvgText>
            </G>
          ))}
        {/* Inner circle */}
        <Circle cx={r} cy={r} r={innerR - 2} fill="url(#wheelInner)" stroke="#FFD700" strokeWidth={2} />
        </Svg>
      </Animated.View>
      {/* Ball orbit */}
      <Animated.View
        style={{
          position: "absolute",
          width: WHEEL_SIZE,
          height: WHEEL_SIZE,
          transform: [{ rotate: ballSpin }],
        }}
      >
        <View
          style={{
            position: "absolute",
            width: ballRadius * 2,
            height: ballRadius * 2,
            borderRadius: ballRadius,
            left: r - ballRadius,
            top: r - ballOrbitR - ballRadius,
            backgroundColor: "#FFFFFF",
            borderWidth: 2,
            borderColor: "#B8860B",
            shadowColor: "#000",
            shadowOpacity: 0.35,
            shadowRadius: 3,
            shadowOffset: { width: 0, height: 2 },
          }}
        />
      </Animated.View>
    </View>
  );
}

// ─── Betting Grid ─────────────────────────────────────────────────────────────
function BettingGrid({
  myBets,
  onBet,
  disabled,
}: {
  myBets: { bet_type: string; value?: string; amount: number }[];
  onBet: (type: string, value?: string) => void;
  disabled: boolean;
}) {
  // Numbers grid (1-36 in roulette layout) + 0, 00
  const GRID_NUMBERS = [
    [3,6,9,12,15,18,21,24,27,30,33,36],
    [2,5,8,11,14,17,20,23,26,29,32,35],
    [1,4,7,10,13,16,19,22,25,28,31,34],
  ];

  const betTotal = (type: string, value?: string) =>
    myBets.filter(b => b.bet_type === type && (value === undefined || b.value === value))
          .reduce((s, b) => s + b.amount, 0);

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={styles.bettingGridScroll}>
      {/* 0 and 00 */}
      <View style={styles.zerosRow}>
        {["0","00"].map(n => {
          const staked = betTotal("straight", n);
          return (
            <Pressable key={n} disabled={disabled} onPress={() => onBet("straight", n)}
              style={[styles.numberCell, { backgroundColor: "#1B6B35", width: "48%" }]}>
              <Text style={styles.numberText}>{n}</Text>
              {staked > 0 && <View style={styles.chipOverlay}><Text style={styles.chipText}>{staked}</Text></View>}
            </Pressable>
          );
        })}
      </View>
      {/* Number grid */}
      {GRID_NUMBERS.map((row, ri) => (
        <View key={ri} style={styles.gridRow}>
          {row.map(n => {
            const isRed = RED_NUMS.has(n);
            const staked = betTotal("straight", String(n));
            return (
              <Pressable key={n} disabled={disabled} onPress={() => onBet("straight", String(n))}
                style={[styles.numberCell, { backgroundColor: isRed ? "#C0392B" : "#1a1a2e" }]}>
                <Text style={styles.numberText}>{n}</Text>
                {staked > 0 && <View style={styles.chipOverlay}><Text style={styles.chipText}>{staked}</Text></View>}
              </Pressable>
            );
          })}
        </View>
      ))}
      {/* Outside bets */}
      <View style={styles.outsideBetsGrid}>
        {OUTSIDE_BETS.map(b => {
          const staked = betTotal(b.type);
          return (
            <Pressable key={b.type} disabled={disabled} onPress={() => onBet(b.type)}
              style={[styles.outsideBetCell, { backgroundColor: b.color }]}>
              <Text style={styles.outsideBetText}>{b.label}</Text>
              {staked > 0 && <View style={styles.chipOverlay}><Text style={styles.chipText}>{staked}</Text></View>}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

// ─── Table Card ───────────────────────────────────────────────────────────────
function RouletteTableCard({ table, onJoin }: { table: any; onJoin: () => void }) {
  const statusColor = table.status === "resolved" ? "#D4AF37" : table.status === "betting" ? "#10B981" : "#FF6B35";
  return (
    <Pressable onPress={onJoin} style={styles.tableCard}>
      <LinearGradient colors={["rgba(212,175,55,0.12)","rgba(8,8,20,0.96)"]} style={styles.tableCardInner}>
        <View style={styles.tableCardHeader}>
          <View>
            <Text style={styles.tableName}>{table.name}</Text>
            <Text style={styles.tableMeta}>{table.player_count}/{table.max_players} players</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: statusColor }]}>
            <Text style={styles.statusText}>{table.status.toUpperCase()}</Text>
          </View>
        </View>
        {table.current_number !== null && table.current_number !== undefined && (
          <View style={styles.lastResultRow}>
            <Text style={styles.lastResultLabel}>Last: </Text>
            <View style={[styles.resultBall, { backgroundColor: pocketColor(table.current_number) }]}>
              <Text style={styles.resultBallText}>{String(table.current_number)}</Text>
            </View>
          </View>
        )}
        <View style={[styles.joinBtn, { backgroundColor: "#D4AF37" }]}>
          <Text style={styles.joinBtnText}>Join Table →</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

// ─── Main Roulette Game ───────────────────────────────────────────────────────
export default function RouletteGame({
  wallet,
  onBack,
  token: tokenProp,
  setWallet: setWalletProp,
}: {
  wallet: Wallet;
  onBack: () => void;
  token?: string;
  setWallet?: (w: Wallet) => void;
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
  const [betAmount, setBetAmount] = useState(100);
  const [betInput, setBetInput] = useState("100");
  const [myBets, setMyBets] = useState<{ bet_type: string; value?: string; amount: number; currency: string }[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState("Place your bets!");
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [celebration, setCelebration] = useState<any>(null);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinRotations = useRef(0);
  const ballAnim = useRef(new Animated.Value(0)).current;
  const ballRotations = useRef(0);
  const celebScale = useRef(new Animated.Value(1)).current;
  const celebOpacity = useRef(new Animated.Value(1)).current;

  const apiFetch = useCallback(async (path: string, opts: any = {}) => {
    const storedToken = token || "";
    const res = await fetch(`${API_BASE}/api${path}`, {
      ...opts,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${storedToken}`, ...(opts.headers || {}) },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Request failed");
    return data;
  }, [token, API_BASE]);

  useEffect(() => {
    loadTables();
  }, []);

  // Poll room state when in a game
  useEffect(() => {
    if (!room || !token) return;
    const interval = setInterval(() => {
      apiFetch(`/game/roulette/room/${room.room_id}`)
        .then(d => { setRoom(d.room); setWalletState(d.wallet); })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(interval);
  }, [room?.room_id, token]);

  const loadTables = async () => {
    try {
      const d = await apiFetch("/game/roulette/tables");
      setTables(d.tables || []);
      setWalletState(d.wallet);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Error"); }
  };

  const joinTable = async (roomId?: string) => {
    try {
      const d = await apiFetch("/game/roulette/join", {
        method: "POST",
        body: JSON.stringify({ room_id: roomId || null }),
      });
      setRoom(d.room); setWalletState(d.wallet);
      setMyBets([]); setMessage("Place your bets!"); setWinnerIndex(null);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Join failed"); }
  };

  const normalizeBet = useCallback((value: number) => {
    const min = currency === "gc" ? 1 : 0.1;
    const precision = currency === "gc" ? 0 : 2;
    const clamped = Math.max(min, value || min);
    return Number(clamped.toFixed(precision));
  }, [currency]);

  const updateBet = useCallback((value: number) => {
    const normalized = normalizeBet(value);
    setBetAmount(normalized);
    setBetInput(String(normalized));
  }, [normalizeBet]);

  useEffect(() => {
    updateBet(betAmount || (currency === "gc" ? 1 : 0.1));
  }, [currency]);

  const placeBet = async (betType: string, value?: string) => {
    if (!room || room.status !== "betting") return;
    SoundManager.playChip();
    try {
      const amount = normalizeBet(betAmount);
      const d = await apiFetch("/game/roulette/bet", {
        method: "POST",
        body: JSON.stringify({ room_id: room.room_id, bet_type: betType, value: value || null, amount, currency }),
      });
      setRoom(d.room); setWalletState(d.wallet);
      setMyBets(prev => [...prev, { bet_type: betType, value, amount, currency }]);
      setMessage(d.message || "Bet placed!");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Bet failed"); }
  };

  const clearBets = async () => {
    if (!room) return;
    try {
      const d = await apiFetch("/game/roulette/clear-bets", { method: "POST", body: JSON.stringify({ room_id: room.room_id }) });
      setRoom(d.room); setWalletState(d.wallet); setMyBets([]); setMessage("Bets cleared");
    } catch (e) {}
  };

  const spin = async () => {
    if (!room || room.status !== "betting" || spinning) return;
    const myPlayer = room.players?.find((p: any) => p.bets?.length > 0);
    if (!myPlayer) { setMessage("Place at least one bet first!"); return; }
    setSpinning(true);
    SoundManager.playRouletteBall();
    setWinnerIndex(null);
    setMessage("Wheel spinning...");
    try {
      const d = await apiFetch("/game/roulette/spin", { method: "POST", body: JSON.stringify({ room_id: room.room_id }) });
      const wn = d.winning_number;
      const foundIdx = WHEEL_ORDER.findIndex(n => String(n) === String(wn));
      const idx = foundIdx >= 0 ? foundIdx : 0;
      const targetAngle = 360 - (idx * SECTOR_ANGLE + SECTOR_ANGLE / 2);
      const baseTurns = Math.floor(spinRotations.current) + 4 + Math.floor(Math.random() * 2);
      spinRotations.current = baseTurns + targetAngle / 360;
      const ballTurns = Math.floor(ballRotations.current) + baseTurns + 2;
      ballRotations.current = ballTurns;
      Animated.parallel([
        Animated.timing(spinAnim, {
          toValue: spinRotations.current,
          duration: 4200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ballAnim, {
          toValue: ballRotations.current,
          duration: 4200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setWinnerIndex(idx);
        setRoom(d.room); setWalletState(d.wallet);
        const myRes = d.room.players?.find((p: any) => p.user_id);
        if (myRes && myRes.net > 0) {
          SoundManager.playWin();
          setCelebration({ title: `+${myRes.winnings.toFixed(0)} ${currency.toUpperCase()}`, subtitle: `${wn} • ${d.winning_color.toUpperCase()}`, type: "win" });
          Animated.sequence([
            Animated.spring(celebScale, { toValue: 1.15, useNativeDriver: true }),
            Animated.spring(celebScale, { toValue: 1, useNativeDriver: true }),
          ]).start();
          setTimeout(() => setCelebration(null), 3500);
        } else {
          SoundManager.playLose();
        }
        setMessage(d.message);
        setMyBets([]);
        setSpinning(false);
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Spin failed");
      setSpinning(false);
    }
  };

  const newRound = async () => {
    if (!room) return;
    try {
      const d = await apiFetch("/game/roulette/new-round", { method: "POST", body: JSON.stringify({ room_id: room.room_id }) });
      setRoom(d.room); setWalletState(d.wallet); setMyBets([]); setWinnerIndex(null);
      setMessage("Place your bets!");
    } catch (e) {}
  };

  const totalBetAmt = myBets.reduce((s, b) => s + b.amount, 0);
  const balance = currency === "gc" ? walletState.gold_coins : walletState.sweeps_coins;

  // ─── TABLE LOBBY ─────────────────────────────────────────────────────────
  if (!room) {
    return (
      <SafeAreaView style={styles.safe}>
        <LinearGradient colors={["#0D0A00","#2A1500","#0D0A00"]} style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 24) }]}>
          <View style={styles.topBar}>
            <Pressable onPress={onBack} style={styles.backBtn}><Ionicons name="chevron-back" size={24} color="#FFD700" /></Pressable>
            <Text style={styles.gameTitle}>Live Roulette</Text>
            <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
          </View>
          <View style={styles.walletRow}>
            <View style={styles.walletPill}><Ionicons name="ellipse" size={13} color="#FFD700" />
              <Text style={styles.walletText}>{walletState.gold_coins.toLocaleString(undefined, {maximumFractionDigits:0})}</Text></View>
            <View style={styles.walletPill}><Ionicons name="diamond" size={14} color="#00E5FF" />
              <Text style={styles.walletText}>{walletState.sweeps_coins.toFixed(2)}</Text></View>
          </View>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
            {tables.length === 0 ? <ActivityIndicator color="#FFD700" size="large" style={{ marginTop: 80 }} />
              : tables.map(t => <RouletteTableCard key={t.room_id} table={t} onJoin={() => joinTable(t.room_id)} />)}
          </ScrollView>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  // ─── GAME TABLE ───────────────────────────────────────────────────────────
  const isResolved = room.status === "resolved";
  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#0D0A00","#1A0D00","#0D0A00"]} style={[styles.screen, { paddingTop: Math.max(insets.top + 4, 16), paddingBottom: Math.max(insets.bottom + 4, 8) }]}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable onPress={() => { setRoom(null); loadTables(); }} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color="#FFD700" />
          </Pressable>
          <View style={styles.walletRow}>
            <View style={styles.walletPill}><Ionicons name="ellipse" size={12} color="#FFD700" />
              <Text style={styles.walletText}>{walletState.gold_coins.toLocaleString(undefined,{maximumFractionDigits:0})}</Text></View>
            <View style={styles.walletPill}><Ionicons name="diamond" size={13} color="#00E5FF" />
              <Text style={styles.walletText}>{walletState.sweeps_coins.toFixed(2)}</Text></View>
          </View>
          <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
        </View>

        {/* Wheel */}
        <View style={styles.wheelContainer}>
          <LinearGradient colors={["#0E3E22", "#072716", "#03160C"]} style={styles.tableFelt} />
          <View style={styles.wheelFrame}>
            <LinearGradient colors={["#2A1805", "#5B3A10", "#2A1805"]} style={styles.wheelFrameInner}>
              <RouletteWheel spinAnim={spinAnim} ballAnim={ballAnim} winnerIndex={winnerIndex} />
            </LinearGradient>
          </View>
          {isResolved && room.current_number !== null && (
            <View style={[styles.winBubble, { backgroundColor: pocketColor(room.current_number) }]}>
              <Text style={styles.winBubbleNum}>{String(room.current_number)}</Text>
              <Text style={styles.winBubbleColor}>{room.current_color?.toUpperCase()}</Text>
            </View>
          )}
          {celebration && <CelebrationOverlay celebration={celebration} scale={celebScale} opacity={celebOpacity} />}
        </View>

        {/* Message */}
        <View style={styles.msgPlate}>
          <Text style={styles.msgText}>{message}</Text>
          {totalBetAmt > 0 && <Text style={styles.msgSub}>Total bet: {totalBetAmt} {currency.toUpperCase()}</Text>}
        </View>

        {/* Betting Grid or New Round */}
        {isResolved ? (
              <Pressable testID="roulette-new-round-btn" onPress={newRound} style={styles.newRoundBtn}>
            <MaterialCommunityIcons name="refresh" size={22} color="#08080A" />
            <Text style={styles.newRoundText}>New Round</Text>
          </Pressable>
        ) : (
          <BettingGrid myBets={myBets} onBet={placeBet} disabled={spinning} />
        )}

        {/* Controls */}
        {!isResolved && (
          <View style={styles.controlsDeck}>
            <View style={styles.currencyRow}>
              <Pressable onPress={() => setCurrency("gc")} style={[styles.currBtn, currency==="gc" && styles.currBtnGold]}>
                <Text style={[styles.currBtnText, currency==="gc" && styles.currBtnTextActive]}>GC</Text>
              </Pressable>
              <Pressable onPress={() => setCurrency("sc")} style={[styles.currBtn, currency==="sc" && styles.currBtnBlue]}>
                <Text style={[styles.currBtnText, currency==="sc" && styles.currBtnTextActive]}>SC</Text>
              </Pressable>
            </View>
            <View style={styles.betRow}>
              <Pressable onPress={() => updateBet(betAmount - (currency === "gc" ? 1 : 0.1))} style={styles.adjBtn}>
                <Text style={styles.adjBtnText}>−</Text>
              </Pressable>
              <View style={styles.betDisplay}>
                <Text style={styles.betLabel}>BET</Text>
                <TextInput
                  value={betInput}
                  onChangeText={(text) => {
                    const cleaned = text.replace(/[^0-9.]/g, "");
                    setBetInput(cleaned);
                    const parsed = parseFloat(cleaned);
                    if (!Number.isNaN(parsed)) setBetAmount(parsed);
                  }}
                  onBlur={() => updateBet(Number(betInput))}
                  keyboardType="decimal-pad"
                  style={styles.betInput}
                />
                <Text style={styles.betBalance}>BAL: {balance.toLocaleString(undefined,{maximumFractionDigits:2})}</Text>
              </View>
              <Pressable onPress={() => updateBet(betAmount + (currency === "gc" ? 1 : 0.1))} style={styles.adjBtn}>
                <Text style={styles.adjBtnText}>+</Text>
              </Pressable>
              <Pressable onPress={clearBets} disabled={myBets.length === 0} style={[styles.clearBtn, myBets.length===0 && {opacity:0.4}]}>
                <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
              </Pressable>
              <Pressable testID="roulette-spin-btn" onPress={spin} disabled={spinning || myBets.length === 0} style={[styles.spinBtn, (spinning||myBets.length===0) && {opacity:0.5}]}>
                <LinearGradient colors={["#FFD700","#B8860B"]} style={styles.spinBtnInner}>
                  <Text style={styles.spinBtnText}>{spinning ? "SPINNING…" : "SPIN"}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        )}
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0D0A00" },
  screen: { flex: 1, paddingHorizontal: 8, overflow: "hidden" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, minHeight: 44 },
  backBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(212,175,55,0.15)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(212,175,55,0.4)" },
  gameTitle: { color: "#FFD700", fontSize: 24, fontWeight: "900", letterSpacing: 1 },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 5, minWidth: 58, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.4)", borderWidth: 1, borderColor: "rgba(212,175,55,0.4)", justifyContent: "center", paddingHorizontal: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D4AF37" },
  liveText: { color: "#FFD700", fontSize: 10, fontWeight: "900" },
  walletRow: { flexDirection: "row", gap: 6, marginVertical: 4 },
  walletPill: { flex: 1, height: 38, borderRadius: 19, backgroundColor: "rgba(8,8,20,0.8)", borderWidth: 1, borderColor: "rgba(212,175,55,0.22)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  walletText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  wheelContainer: { alignItems: "center", justifyContent: "center", marginVertical: 6, position: "relative" },
  tableFelt: { position: "absolute", width: WHEEL_SIZE + 90, height: WHEEL_SIZE + 90, borderRadius: (WHEEL_SIZE + 90) / 2, opacity: 0.85 },
  wheelFrame: { borderRadius: (WHEEL_SIZE + 24) / 2, padding: 10, shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  wheelFrameInner: { borderRadius: (WHEEL_SIZE + 12) / 2, padding: 6, borderWidth: 2, borderColor: "rgba(255,215,0,0.35)" },
  winBubble: { position: "absolute", width: 70, height: 70, borderRadius: 35, borderWidth: 3, borderColor: "#FFD700", alignItems: "center", justifyContent: "center" },
  winBubbleNum: { color: "#FFFFFF", fontSize: 24, fontWeight: "900" },
  winBubbleColor: { color: "#FFD700", fontSize: 9, fontWeight: "900" },
  msgPlate: { minHeight: 44, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.7)", borderWidth: 1, borderColor: "rgba(212,175,55,0.3)", justifyContent: "center", alignItems: "center", paddingHorizontal: 12, marginVertical: 4 },
  msgText: { color: "#FFFFFF", fontWeight: "900", textAlign: "center", fontSize: 14 },
  msgSub: { color: "#FFD700", fontSize: 11, fontWeight: "800", marginTop: 2 },
  bettingGridScroll: { flex: 1, marginVertical: 4 },
  zerosRow: { flexDirection: "row", gap: 3, marginBottom: 3 },
  gridRow: { flexDirection: "row", gap: 3, marginBottom: 3 },
  numberCell: { flex: 1, minHeight: 38, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  numberText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  chipOverlay: { position: "absolute", top: -6, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: "#D4AF37", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  chipText: { color: "#000", fontSize: 9, fontWeight: "900" },
  outsideBetsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 },
  outsideBetCell: { width: "31%", minHeight: 36, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  outsideBetText: { color: "#FFFFFF", fontWeight: "900", fontSize: 11 },
  controlsDeck: { paddingTop: 4 },
  currencyRow: { flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(8,8,20,0.9)", borderWidth: 1, borderColor: "rgba(212,175,55,0.24)", padding: 4, marginBottom: 6 },
  currBtn: { flex: 1, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  currBtnGold: { backgroundColor: "#FFD700" },
  currBtnBlue: { backgroundColor: "#00E5FF" },
  currBtnText: { color: "#9CA3AF", fontWeight: "900", fontSize: 14 },
  currBtnTextActive: { color: "#06070A" },
  betRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  adjBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1A1100", borderWidth: 1, borderColor: "rgba(212,175,55,0.4)", alignItems: "center", justifyContent: "center" },
  adjBtnText: { color: "#FFD700", fontSize: 28, fontWeight: "900", lineHeight: 30 },
  betDisplay: { flex: 1, alignItems: "center" },
  betLabel: { color: "#D4AF37", fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  betValue: { color: "#FFFFFF", fontSize: 20, fontWeight: "900" },
  betInput: { width: 90, height: 36, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(0,0,0,0.35)", color: "#FFFFFF", fontSize: 18, fontWeight: "900", textAlign: "center", textAlignVertical: "center", marginTop: 4 },
  betBalance: { color: "#9CA3AF", fontSize: 10, fontWeight: "700" },
  clearBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,107,107,0.15)", borderWidth: 1, borderColor: "rgba(255,107,107,0.4)", alignItems: "center", justifyContent: "center" },
  spinBtn: { minWidth: 90, height: 52, borderRadius: 26 },
  spinBtnInner: { flex: 1, borderRadius: 26, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  spinBtnText: { color: "#08080A", fontWeight: "900", fontSize: 16, letterSpacing: 1 },
  newRoundBtn: { minHeight: 56, borderRadius: 28, backgroundColor: "#D4AF37", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, margin: 8 },
  newRoundText: { color: "#08080A", fontWeight: "900", fontSize: 18 },
  tableCard: { borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: "rgba(212,175,55,0.28)" },
  tableCardInner: { padding: 16 },
  tableCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tableName: { color: "#FFFFFF", fontSize: 20, fontWeight: "900" },
  tableMeta: { color: "#D4AF37", fontSize: 12, fontWeight: "700", marginTop: 3 },
  statusPill: { minWidth: 68, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  statusText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  lastResultRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  lastResultLabel: { color: "#D4AF37", fontSize: 13, fontWeight: "700" },
  resultBall: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#FFD700" },
  resultBallText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  joinBtn: { minHeight: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", marginTop: 12 },
  joinBtnText: { color: "#08080A", fontWeight: "900", fontSize: 15 },
});
