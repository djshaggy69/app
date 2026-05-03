import React, { useState, useEffect, useRef, useCallback } from "react";
import SoundManager from "../utils/SoundManager";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Animated,
  TextInput,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { apiFetch } from "../api";
import type {
  Wallet,
  BlackjackCard,
  BlackjackPlayerInfo,
  BlackjackTableSummary,
  BlackjackRoom,
  Celebration,
} from "../types";
import { CelebrationOverlay } from "../components/SharedComponents";

/* ─── Card Visual Component ─── */
function PlayingCard({
  card,
  size = "normal",
  highlight = false,
}: {
  card: BlackjackCard;
  size?: "normal" | "small" | "dealer";
  highlight?: boolean;
}) {
  if (card.hidden) {
    return (
      <LinearGradient
        colors={["#1A237E", "#0D47A1", "#1565C0"]}
        style={[
          cardStyles.card,
          size === "small" && cardStyles.cardSmall,
          size === "dealer" && cardStyles.cardDealer,
        ]}
      >
        <View style={cardStyles.cardBack}>
          <View style={cardStyles.cardBackInner}>
            <MaterialCommunityIcons
              name="cards-diamond"
              size={size === "small" ? 18 : 28}
              color="rgba(255,215,0,0.6)"
            />
          </View>
        </View>
      </LinearGradient>
    );
  }

  const isRed = card.suit === "hearts" || card.suit === "diamonds";
  const suitIcon =
    card.suit === "hearts"
      ? "cards-heart"
      : card.suit === "diamonds"
      ? "cards-diamond"
      : card.suit === "clubs"
      ? "cards-club"
      : "cards-spade";
  const color = isRed ? "#DC2626" : "#1E293B";

  return (
    <View
      style={[
        cardStyles.card,
        size === "small" && cardStyles.cardSmall,
        size === "dealer" && cardStyles.cardDealer,
        highlight && cardStyles.cardHighlight,
      ]}
    >
      <View style={cardStyles.cardFace}>
        <View style={cardStyles.cardCornerTop}>
          <Text style={[cardStyles.cardRank, { color }]}>{card.rank}</Text>
          <MaterialCommunityIcons
            name={suitIcon}
            size={size === "small" ? 10 : 14}
            color={color}
          />
        </View>
        <MaterialCommunityIcons
          name={suitIcon}
          size={size === "small" ? 22 : size === "dealer" ? 30 : 34}
          color={color}
        />
        <View style={cardStyles.cardCornerBottom}>
          <MaterialCommunityIcons
            name={suitIcon}
            size={size === "small" ? 10 : 14}
            color={color}
          />
          <Text style={[cardStyles.cardRank, { color }]}>{card.rank}</Text>
        </View>
      </View>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    width: 62,
    height: 88,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    marginHorizontal: 3,
    borderWidth: 1.5,
    borderColor: "rgba(0,0,0,0.15)",
    overflow: "hidden",
  },
  cardSmall: { width: 44, height: 62, borderRadius: 6 },
  cardDealer: { width: 56, height: 80, borderRadius: 7 },
  cardHighlight: {
    borderColor: "#FFD700",
    borderWidth: 2,
    boxShadow: "0 0 8px rgba(255, 215, 0, 0.5)",
  },
  cardBack: {
    flex: 1,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "rgba(255,215,0,0.3)",
    margin: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(13,71,161,0.4)",
  },
  cardBackInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,215,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardFace: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  cardCornerTop: {
    position: "absolute",
    top: 3,
    left: 4,
    alignItems: "center",
  },
  cardCornerBottom: {
    position: "absolute",
    bottom: 3,
    right: 4,
    alignItems: "center",
    transform: [{ rotate: "180deg" }],
  },
  cardRank: {
    fontSize: 13,
    fontWeight: "900",
    lineHeight: 15,
  },
});

/* ─── Hand Display ─── */
function HandDisplay({
  cards,
  value,
  label,
  isDealer = false,
  size = "normal",
  highlight = false,
}: {
  cards: BlackjackCard[];
  value: number;
  label: string;
  isDealer?: boolean;
  size?: "normal" | "small" | "dealer";
  highlight?: boolean;
}) {
  return (
    <View style={handStyles.container}>
      <View style={handStyles.labelRow}>
        <Text style={handStyles.label}>{label}</Text>
        {value > 0 && (
          <View
            style={[
              handStyles.valueBadge,
              value === 21 && handStyles.valueBadge21,
              value > 21 && handStyles.valueBadgeBust,
            ]}
          >
            <Text
              style={[
                handStyles.valueText,
                value === 21 && handStyles.valueText21,
                value > 21 && handStyles.valueTextBust,
              ]}
            >
              {value > 21 ? "BUST" : value}
            </Text>
          </View>
        )}
      </View>
      <View style={handStyles.cardsRow}>
        {cards.map((card, index) => (
          <PlayingCard
            key={`${card.rank}-${card.suit}-${index}`}
            card={card}
            size={size}
            highlight={highlight && index === cards.length - 1}
          />
        ))}
        {cards.length === 0 && (
          <View style={handStyles.emptySlot}>
            <Text style={handStyles.emptyText}>Waiting...</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const handStyles = StyleSheet.create({
  container: { alignItems: "center", marginVertical: 4 },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  label: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
  },
  valueBadge: {
    minWidth: 36,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  valueBadge21: { backgroundColor: "#FFD700" },
  valueBadgeBust: { backgroundColor: "#DC2626" },
  valueText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  valueText21: { color: "#08080A" },
  valueTextBust: { color: "#FFFFFF" },
  cardsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 64,
  },
  emptySlot: {
    width: 62,
    height: 88,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: "rgba(255,255,255,0.3)",
    fontSize: 10,
    fontWeight: "700",
  },
});

/* ─── Table Card for Lobby ─── */
function BlackjackTableCard({
  table,
  onJoin,
}: {
  table: BlackjackTableSummary;
  onJoin: () => void;
}) {
  const full = table.seats_taken >= table.max_players;
  return (
    <View style={tableCardStyles.card}>
      <LinearGradient
        colors={["rgba(13,71,30,0.85)", "rgba(4,14,31,0.96)"]}
        style={tableCardStyles.inner}
      >
        <View style={tableCardStyles.header}>
          <View>
            <Text style={tableCardStyles.name}>{table.name}</Text>
            <Text style={tableCardStyles.meta}>
              {table.seats_taken}/{table.max_players} seated • Min{" "}
              {table.min_bet.toLocaleString()} GC
            </Text>
          </View>
          <View
            style={[
              tableCardStyles.statusPill,
              full && tableCardStyles.statusFull,
            ]}
          >
            <Text style={tableCardStyles.statusText}>
              {full ? "FULL" : "OPEN"}
            </Text>
          </View>
        </View>
        <View style={tableCardStyles.seatsRow}>
          {Array.from({ length: table.max_players }).map((_, index) => {
            const player = table.players[index];
            return (
              <View
                key={`seat-${index}`}
                style={[
                  tableCardStyles.seat,
                  player && tableCardStyles.seatOccupied,
                ]}
              >
                <Ionicons
                  name={player ? "person" : "add"}
                  size={16}
                  color={player ? "#08080A" : "#10B981"}
                />
                <Text
                  style={[
                    tableCardStyles.seatText,
                    player && tableCardStyles.seatTextOccupied,
                  ]}
                  numberOfLines={1}
                >
                  {player ? player.name.split(" ")[0] : `Seat ${index + 1}`}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={tableCardStyles.footer}>
          <View>
            <Text style={tableCardStyles.betLabel}>BET RANGE</Text>
            <Text style={tableCardStyles.betRange}>
              {table.min_bet.toLocaleString()} -{" "}
              {table.max_bet.toLocaleString()} GC
            </Text>
          </View>
          <Pressable
            testID={`join-bj-${table.room_id}`}
            disabled={full}
            onPress={onJoin}
            style={[tableCardStyles.joinBtn, full && tableCardStyles.joinBtnFull]}
          >
            <Text style={tableCardStyles.joinBtnText}>
              {full ? "Full" : "Join Table"}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </View>
  );
}

const tableCardStyles = StyleSheet.create({
  card: {
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.28)",
    marginBottom: 12,
  },
  inner: { padding: 15 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  name: { color: "#FFFFFF", fontSize: 20, fontWeight: "900" },
  meta: {
    color: "#10B981",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4,
  },
  statusPill: {
    minWidth: 62,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  statusFull: { backgroundColor: "#8B0000" },
  statusText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  seatsRow: { flexDirection: "row", gap: 6, marginTop: 14, flexWrap: "wrap" },
  seat: {
    minWidth: 64,
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.22)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  seatOccupied: { backgroundColor: "#10B981", borderColor: "#FFFFFF" },
  seatText: {
    color: "#10B981",
    fontSize: 9,
    fontWeight: "900",
    marginTop: 2,
    textAlign: "center",
  },
  seatTextOccupied: { color: "#08080A" },
  footer: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  betLabel: {
    color: "#FFD700",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  betRange: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  joinBtn: {
    minWidth: 110,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  joinBtnFull: { backgroundColor: "#5B5B66" },
  joinBtnText: { color: "#FFFFFF", fontWeight: "900" },
});

/* ─── Other Players ─── */
function OtherPlayerMini({
  player,
  isCurrentTurn,
}: {
  player: BlackjackPlayerInfo;
  isCurrentTurn: boolean;
}) {
  const statusColor =
    player.status === "won" || player.status === "blackjack"
      ? "#10B981"
      : player.status === "lost" || player.status === "busted"
      ? "#DC2626"
      : player.status === "push"
      ? "#F59E0B"
      : "#FFFFFF";

  return (
    <View
      style={[
        otherPlayerStyles.container,
        isCurrentTurn && otherPlayerStyles.currentTurn,
      ]}
    >
      <Text style={otherPlayerStyles.name} numberOfLines={1}>
        {player.name}
      </Text>
      <View style={otherPlayerStyles.cardsRow}>
        {player.hand.map((card, i) => (
          <PlayingCard
            key={`${card.rank}-${card.suit}-${i}`}
            card={card}
            size="small"
          />
        ))}
      </View>
      <View style={otherPlayerStyles.infoRow}>
        <Text style={[otherPlayerStyles.statusText, { color: statusColor }]}>
          {player.hand_value > 0 ? player.hand_value : ""}{" "}
          {player.status === "playing"
            ? ""
            : player.status.toUpperCase()}
        </Text>
        {player.bet_amount > 0 && (
          <Text style={otherPlayerStyles.betText}>
            {player.bet_amount.toLocaleString()}{" "}
            {player.currency.toUpperCase()}
          </Text>
        )}
      </View>
      {(player.status === "won" || player.status === "blackjack") &&
        player.winnings > 0 && (
          <Text style={otherPlayerStyles.winText}>
            +{player.winnings.toLocaleString()}
          </Text>
        )}
    </View>
  );
}

const otherPlayerStyles = StyleSheet.create({
  container: {
    width: 120,
    minHeight: 100,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 8,
    alignItems: "center",
  },
  currentTurn: { borderColor: "#FFD700", borderWidth: 2 },
  name: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 4,
  },
  cardsRow: { flexDirection: "row", alignItems: "center" },
  infoRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 4,
    alignItems: "center",
  },
  statusText: { fontSize: 10, fontWeight: "900" },
  betText: {
    color: "#FFD700",
    fontSize: 9,
    fontWeight: "800",
  },
  winText: {
    color: "#10B981",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 2,
  },
});

/* ─── Main Blackjack Game Component ─── */
export default function BlackjackGame({
  token,
  wallet,
  setWallet,
  userId,
  onBack,
}: {
  token: string;
  wallet: Wallet;
  setWallet: (w: Wallet) => void;
  userId?: string;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [tables, setTables] = useState<BlackjackTableSummary[]>([]);
  const [room, setRoom] = useState<BlackjackRoom | null>(null);
  const [currency, setCurrency] = useState<"gc" | "sc">("gc");
  const [betAmount, setBetAmount] = useState("100");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Join a table to play Blackjack.");
  const [celebration, setCelebration] = useState<Celebration>(null);
  const celebrateScale = useRef(new Animated.Value(0.6)).current;
  const celebrateOpacity = useRef(new Animated.Value(0)).current;

  const currentBalance =
    currency === "gc" ? wallet.gold_coins : wallet.sweeps_coins;

  const showCelebration = useCallback(
    (next: Celebration) => {
      if (!next) return;
      setCelebration(next);
      celebrateScale.setValue(0.6);
      celebrateOpacity.setValue(0);
      Animated.sequence([
        Animated.parallel([
          Animated.spring(celebrateScale, {
            toValue: 1,
            friction: 5,
            tension: 90,
            useNativeDriver: true,
          }),
          Animated.timing(celebrateOpacity, {
            toValue: 1,
            duration: 220,
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(1800),
        Animated.timing(celebrateOpacity, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
        }),
      ]).start(() => setCelebration(null));
    },
    [celebrateScale, celebrateOpacity]
  );

  const bjFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      return apiFetch(path, options, token);
    },
    [token]
  );

  const loadTables = useCallback(async () => {
    try {
      const data = await bjFetch("/game/blackjack/tables");
      setTables(data.tables || []);
      if (data.wallet) setWallet(data.wallet);
    } catch (e: any) {
      setMessage(e.message || "Failed to load tables");
    }
  }, [bjFetch, setWallet]);

  const joinTable = useCallback(
    async (roomId?: string) => {
      setBusy(true);
      try {
        const data = await bjFetch("/game/blackjack/join", {
          method: "POST",
          body: JSON.stringify({ room_id: roomId || null }),
        });
        setRoom(data);
        if (data.wallet) setWallet(data.wallet);
        setMessage(`Joined ${data.name}. Place your bet to start!`);
      } catch (e: any) {
        setMessage(e.message || "Failed to join table");
      } finally {
        setBusy(false);
      }
    },
    [bjFetch, setWallet]
  );

  const refreshRoom = useCallback(async () => {
    if (!room?.room_id) return;
    try {
      const data = await bjFetch(`/game/blackjack/room/${room.room_id}`);
      setRoom(data);
      if (data.wallet) setWallet(data.wallet);
    } catch {}
  }, [room?.room_id, bjFetch, setWallet]);

  const placeBet = useCallback(async () => {
    if (!room?.room_id) return;
    setBusy(true);
    SoundManager.playChip();
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      let activeRoom = room;
      if (!meInRoom) {
        const joined = await bjFetch("/game/blackjack/join", {
          method: "POST",
          body: JSON.stringify({ room_id: room.room_id }),
        });
        activeRoom = joined;
        setRoom(joined);
        if (joined.wallet) setWallet(joined.wallet);
      }
      const data = await bjFetch("/game/blackjack/bet", {
        method: "POST",
        body: JSON.stringify({
          room_id: activeRoom.room_id,
          bet_amount: Number(betAmount),
          currency,
        }),
      });
      setRoom(data);
      if (data.wallet) setWallet(data.wallet);
      if (data.status === "playing") SoundManager.playCardDeal();
      setMessage(
        data.status === "playing" ? "Cards dealt! Make your move." : "Bet placed."
      );
    } catch (e: any) {
      setMessage(e.message || "Failed to place bet");
    } finally {
      setBusy(false);
    }
  }, [room, betAmount, currency, bjFetch, setWallet, meInRoom]);

  const doAction = useCallback(
    async (action: "hit" | "stand" | "double") => {
      if (!room?.room_id) return;
      setBusy(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (action !== "stand") SoundManager.playCardDeal();
      try {
        const data = await bjFetch(`/game/blackjack/${action}`, {
          method: "POST",
          body: JSON.stringify({ room_id: room.room_id }),
        });
        setRoom(data);
        if (data.wallet) setWallet(data.wallet);

        // Check for results
        const me = data.players?.find(
          (p: BlackjackPlayerInfo) => p.user_id === room.players?.find(
            (pp: BlackjackPlayerInfo) => pp.hand?.length > 0
          )?.user_id
        );
        if (data.status === "resolved" && me) {
          if (
            me.status === "won" ||
            me.status === "blackjack"
          ) {
            const winLabel =
              me.status === "blackjack" ? "BLACKJACK!" : "YOU WIN!";
            SoundManager.playBigWin();
            showCelebration({
              title: winLabel,
              subtitle: `+${me.winnings.toLocaleString()} ${me.currency.toUpperCase()}`,
              type: me.status === "blackjack" ? "jackpot" : "big",
            });
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success
            );
            setMessage(
              `${winLabel} Won ${me.winnings.toLocaleString()} ${me.currency.toUpperCase()}`
            );
          } else if (me.status === "push") {
            setMessage("Push! Bet returned.");
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning
            );
          } else {
            SoundManager.playLose();
            setMessage("Dealer wins this round.");
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Error
            );
          }
        } else {
          setMessage(
            action === "hit"
              ? "Card drawn."
              : action === "double"
              ? "Doubled down!"
              : "You stand."
          );
        }
      } catch (e: any) {
        setMessage(e.message || `${action} failed`);
      } finally {
        setBusy(false);
      }
    },
    [room, bjFetch, setWallet, showCelebration]
  );

  const newRound = useCallback(async () => {
    if (!room?.room_id) return;
    setBusy(true);
    try {
      const data = await bjFetch("/game/blackjack/new-round", {
        method: "POST",
        body: JSON.stringify({ room_id: room.room_id }),
      });
      setRoom(data);
      if (data.wallet) setWallet(data.wallet);
      setMessage("New round! Place your bet.");
    } catch (e: any) {
      setMessage(e.message || "Failed to start new round");
    } finally {
      setBusy(false);
    }
  }, [room?.room_id, bjFetch, setWallet]);

  // Load tables when in lobby
  useEffect(() => {
    if (!room) {
      loadTables();
      const timer = setInterval(loadTables, 4000);
      return () => clearInterval(timer);
    }
  }, [room, loadTables]);

  // Refresh room when in game
  useEffect(() => {
    if (room?.room_id) {
      const timer = setInterval(refreshRoom, 2000);
      return () => clearInterval(timer);
    }
  }, [room?.room_id, refreshRoom]);

  const playerId = userId || wallet.user_id;
  const meInRoom = room?.players?.find((p) => p.user_id === playerId);
  const isMyTurn =
    meInRoom &&
    room?.status === "playing" &&
    room?.current_player_seat === meInRoom.seat;
  const canBet =
    (room?.status === "waiting" || room?.status === "resolved") &&
    (!meInRoom || meInRoom.status === "waiting" || room?.status === "resolved");
  const canAct = isMyTurn && meInRoom?.status === "playing";
  const canDouble =
    canAct && meInRoom?.hand?.length === 2 && currentBalance >= Number(betAmount);
  const roundOver = room?.status === "resolved";
  const otherPlayers = room?.players?.filter(
    (p) => p.user_id !== playerId
  ) || [];

  /* ─── TABLE LOBBY ─── */
  if (!room) {
    return (
      <View style={[s.safe, { backgroundColor: "#041A0A" }]}>
        <LinearGradient
          colors={["#041A0A", "#0D3B1E", "#041A0A"]}
          style={[
            s.screen,
            {
              paddingTop: Math.max(insets.top + 8, 24),
              paddingBottom: Math.max(insets.bottom + 8, 14),
            },
          ]}
        >
          <View style={s.topBar}>
            <Pressable
              testID="bj-back"
              onPress={onBack}
              style={s.roundBtn}
            >
              <Ionicons name="chevron-back" size={24} color="#10B981" />
            </Pressable>
            <View style={s.titleWrap}>
              <Text style={s.title}>Blackjack Tables</Text>
              <Text style={s.subtitle}>
                Choose a table • Up to 7 players
              </Text>
            </View>
            <View style={s.liveBadge}>
              <View style={s.liveDot} />
              <Text style={s.liveText}>LIVE</Text>
            </View>
          </View>

          <View style={s.walletRow}>
            <View style={s.walletPill}>
              <Ionicons name="ellipse" size={13} color="#FFD700" />
              <Text style={s.walletText}>
                {wallet.gold_coins.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}
              </Text>
            </View>
            <View style={s.walletPill}>
              <Ionicons name="diamond" size={15} color="#00E5FF" />
              <Text style={s.walletText}>
                {wallet.sweeps_coins.toFixed(2)}
              </Text>
            </View>
          </View>

          <Pressable
            testID="quick-join-bj"
            onPress={() => joinTable()}
            style={({ pressed }) => [
              s.quickJoin,
              pressed && { opacity: 0.78 },
            ]}
          >
            <MaterialCommunityIcons
              name="cards-playing"
              size={22}
              color="#08080A"
            />
            <Text style={s.quickJoinText}>Quick Join Open Table</Text>
          </Pressable>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingTop: 8, paddingBottom: 24, gap: 12 }}
          >
            {tables.length === 0 ? (
              <ActivityIndicator
                color="#10B981"
                size="large"
                style={{ marginTop: 80 }}
              />
            ) : (
              tables.map((table) => (
                <BlackjackTableCard
                  key={table.room_id}
                  table={table}
                  onJoin={() => joinTable(table.room_id)}
                />
              ))
            )}
          </ScrollView>
        </LinearGradient>
      </View>
    );
  }

  /* ─── GAME TABLE ─── */
  return (
    <View style={[s.safe, { backgroundColor: "#041A0A" }]}>
      <LinearGradient
        colors={["#041A0A", "#0D4722", "#0A3018", "#031208"]}
        style={[
          s.screen,
          {
            paddingTop: Math.max(insets.top + 8, 24),
            paddingBottom: Math.max(insets.bottom + 8, 14),
          },
        ]}
      >
        {/* Decorative felt texture */}
        <View style={s.feltPatternOne} />
        <View style={s.feltPatternTwo} />

        {/* Top Bar */}
        <View style={s.topBar}>
          <Pressable
            testID="bj-back"
            onPress={() => {
              setRoom(null);
              setMessage("Join a table to play Blackjack.");
            }}
            style={s.roundBtn}
          >
            <Ionicons name="chevron-back" size={24} color="#10B981" />
          </Pressable>
          <View style={s.titleWrap}>
            <Text style={s.title}>Live Blackjack</Text>
            <Text style={s.subtitle}>{room.name}</Text>
          </View>
          <View style={s.liveBadge}>
            <View style={s.liveDot} />
            <Text style={s.liveText}>LIVE</Text>
          </View>
        </View>

        {/* Wallet */}
        <View style={s.walletRow}>
          <View style={s.walletPill}>
            <Ionicons name="ellipse" size={13} color="#FFD700" />
            <Text style={s.walletText}>
              {wallet.gold_coins.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </Text>
          </View>
          <View style={s.walletPill}>
            <Ionicons name="diamond" size={15} color="#00E5FF" />
            <Text style={s.walletText}>
              {wallet.sweeps_coins.toFixed(2)}
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.gameContent}
        >
          {/* Dealer Section */}
          <View style={s.dealerSection}>
            <View style={s.dealerChip}>
              <MaterialCommunityIcons
                name="cards-playing-spade"
                size={20}
                color="#FFD700"
              />
              <Text style={s.dealerChipText}>DEALER</Text>
            </View>
            <HandDisplay
              cards={room.dealer_hand || []}
              value={room.dealer_value || 0}
              label="DEALER"
              isDealer
              size="dealer"
            />
            {roundOver && room.dealer_value > 21 && (
              <View style={s.dealerBustBadge}>
                <Text style={s.dealerBustText}>DEALER BUST!</Text>
              </View>
            )}
          </View>

          {/* Table Felt Divider */}
          <View style={s.feltDivider}>
            <View style={s.feltDividerLine} />
            <Text style={s.feltDividerText}>
              {room.status === "playing"
                ? "IN PLAY"
                : room.status === "resolved"
                ? "ROUND OVER"
                : "PLACE YOUR BETS"}
            </Text>
            <View style={s.feltDividerLine} />
          </View>

          {/* Other Players */}
          {otherPlayers.length > 0 && (
            <View style={s.otherPlayersSection}>
              <Text style={s.otherPlayersLabel}>OTHER PLAYERS</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingRight: 8 }}
              >
                {otherPlayers.map((p) => (
                  <OtherPlayerMini
                    key={p.user_id}
                    player={p}
                    isCurrentTurn={
                      room.status === "playing" &&
                      room.current_player_seat === p.seat
                    }
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {/* My Hand */}
          {meInRoom && meInRoom.hand.length > 0 && (
            <View style={s.myHandSection}>
              <HandDisplay
                cards={meInRoom.hand}
                value={meInRoom.hand_value}
                label="YOUR HAND"
                highlight={canAct}
              />

              {/* Result display */}
              {roundOver && meInRoom.status !== "waiting" && (
                <View
                  style={[
                    s.resultBadge,
                    (meInRoom.status === "won" ||
                      meInRoom.status === "blackjack") &&
                      s.resultWin,
                    meInRoom.status === "push" && s.resultPush,
                    (meInRoom.status === "lost" ||
                      meInRoom.status === "busted") &&
                      s.resultLose,
                  ]}
                >
                  <Text style={s.resultText}>
                    {meInRoom.status === "blackjack"
                      ? "BLACKJACK!"
                      : meInRoom.status === "won"
                      ? "YOU WIN!"
                      : meInRoom.status === "push"
                      ? "PUSH"
                      : meInRoom.status === "busted"
                      ? "BUSTED!"
                      : "DEALER WINS"}
                  </Text>
                  {meInRoom.winnings > 0 && meInRoom.status !== "push" && (
                    <Text style={s.resultAmount}>
                      +{meInRoom.winnings.toLocaleString()}{" "}
                      {meInRoom.currency.toUpperCase()}
                    </Text>
                  )}
                </View>
              )}
            </View>
          )}

          {/* Bet Info */}
          {meInRoom && meInRoom.bet_amount > 0 && (
            <View style={s.betInfoRow}>
              <View style={s.chipStack}>
                <View style={[s.chip, { backgroundColor: "#DC2626" }]} />
                <View
                  style={[
                    s.chip,
                    { backgroundColor: "#1D4ED8", marginTop: -6 },
                  ]}
                />
                <View
                  style={[
                    s.chip,
                    { backgroundColor: "#FFD700", marginTop: -6 },
                  ]}
                />
              </View>
              <Text style={s.betInfoText}>
                BET: {meInRoom.bet_amount.toLocaleString()}{" "}
                {meInRoom.currency.toUpperCase()}
              </Text>
            </View>
          )}
        </ScrollView>

        {/* Message Bar */}
        <View style={s.messageBar}>
          <Text style={s.messageText}>{message}</Text>
        </View>

        {/* Controls */}
        <View style={s.controlsDeck}>
          {/* Currency Switch */}
          {canBet && (
            <View style={s.currencyRow}>
              <Pressable
                onPress={() => setCurrency("gc")}
                style={[
                  s.currencyBtn,
                  currency === "gc" && s.currencyBtnActiveGold,
                ]}
              >
                <Text
                  style={[
                    s.currencyText,
                    currency === "gc" && s.currencyTextActive,
                  ]}
                >
                  GC
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setCurrency("sc")}
                style={[
                  s.currencyBtn,
                  currency === "sc" && s.currencyBtnActiveBlue,
                ]}
              >
                <Text
                  style={[
                    s.currencyText,
                    currency === "sc" && s.currencyTextActive,
                  ]}
                >
                  SC
                </Text>
              </Pressable>
            </View>
          )}

          {/* Betting Controls */}
          {canBet && (
            <View style={s.betPanel}>
              <Pressable
                onPress={() =>
                  setBetAmount(
                    String(
                      Math.max(
                        currency === "gc" ? 50 : 0.1,
                        Number(betAmount) - (currency === "gc" ? 50 : 0.5)
                      )
                    )
                  )
                }
                style={s.betAdjust}
              >
                <Text style={s.betAdjustText}>−</Text>
              </Pressable>
              <View style={s.betCenter}>
                <Text style={s.betLabel}>BET</Text>
                <TextInput
                  value={betAmount}
                  onChangeText={setBetAmount}
                  keyboardType="decimal-pad"
                  style={s.betInput}
                />
              </View>
              <Pressable
                onPress={() =>
                  setBetAmount(
                    String(
                      Number(betAmount) + (currency === "gc" ? 50 : 0.5)
                    )
                  )
                }
                style={s.betAdjust}
              >
                <Text style={s.betAdjustText}>+</Text>
              </Pressable>
              <Pressable
                testID="bj-deal"
                disabled={busy}
                onPress={placeBet}
                style={({ pressed }) => [
                  s.dealBtn,
                  pressed && { opacity: 0.78 },
                  busy && { opacity: 0.5 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color="#08080A" />
                ) : (
                  <Text style={s.dealBtnText}>DEAL</Text>
                )}
              </Pressable>
            </View>
          )}

          {/* Action Buttons */}
          {canAct && (
            <View style={s.actionRow}>
              <Pressable
                testID="bj-hit"
                disabled={busy}
                onPress={() => doAction("hit")}
                style={({ pressed }) => [
                  s.actionBtn,
                  s.hitBtn,
                  pressed && { opacity: 0.78 },
                ]}
              >
                <MaterialCommunityIcons
                  name="cards-playing"
                  size={24}
                  color="#FFFFFF"
                />
                <Text style={s.actionText}>HIT</Text>
              </Pressable>
              <Pressable
                testID="bj-stand"
                disabled={busy}
                onPress={() => doAction("stand")}
                style={({ pressed }) => [
                  s.actionBtn,
                  s.standBtn,
                  pressed && { opacity: 0.78 },
                ]}
              >
                <MaterialCommunityIcons
                  name="hand-back-right"
                  size={24}
                  color="#FFFFFF"
                />
                <Text style={s.actionText}>STAND</Text>
              </Pressable>
              {canDouble && (
                <Pressable
                  testID="bj-double"
                  disabled={busy}
                  onPress={() => doAction("double")}
                  style={({ pressed }) => [
                    s.actionBtn,
                    s.doubleBtn,
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="arrow-up-bold-circle"
                    size={24}
                    color="#FFFFFF"
                  />
                  <Text style={s.actionText}>DOUBLE</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Waiting for turn */}
          {meInRoom &&
            meInRoom.status === "playing" &&
            !isMyTurn &&
            room.status === "playing" && (
              <View style={s.waitingBar}>
                <ActivityIndicator color="#FFD700" size="small" />
                <Text style={s.waitingText}>
                  Waiting for other players...
                </Text>
              </View>
            )}

          {/* New Round Button */}
          {roundOver && (
            <Pressable
              testID="bj-new-round"
              disabled={busy}
              onPress={newRound}
              style={({ pressed }) => [
                s.newRoundBtn,
                pressed && { opacity: 0.78 },
              ]}
            >
              <MaterialCommunityIcons
                name="refresh"
                size={24}
                color="#08080A"
              />
              <Text style={s.newRoundText}>NEW ROUND</Text>
            </Pressable>
          )}
        </View>

        {/* Celebration Overlay */}
        {celebration && (
          <CelebrationOverlay
            celebration={celebration}
            scale={celebrateScale}
            opacity={celebrateOpacity}
          />
        )}
      </LinearGradient>
    </View>
  );
}

/* ─── Styles ─── */
const s = StyleSheet.create({
  safe: { flex: 1 },
  screen: {
    flex: 1,
    paddingHorizontal: 10,
    overflow: "hidden",
  },
  topBar: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    zIndex: 3,
  },
  roundBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(8,8,10,0.72)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.38)",
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: { flex: 1, alignItems: "center" },
  title: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: 1,
  },
  subtitle: {
    color: "#10B981",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  liveBadge: {
    minWidth: 62,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,0.32)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.4)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10B981",
  },
  liveText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  walletRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginVertical: 6,
  },
  walletPill: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(4,14,31,0.86)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.24)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  walletText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  quickJoin: {
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: "#10B981",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  quickJoinText: { color: "#08080A", fontSize: 15, fontWeight: "900" },
  feltPatternOne: {
    position: "absolute",
    width: 400,
    height: 400,
    borderRadius: 200,
    backgroundColor: "rgba(16,185,129,0.08)",
    top: 150,
    alignSelf: "center",
  },
  feltPatternTwo: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "rgba(255,215,0,0.05)",
    bottom: 100,
    right: -80,
  },
  gameContent: { paddingBottom: 20 },
  dealerSection: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.25)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.2)",
    marginBottom: 8,
  },
  dealerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.4)",
    borderWidth: 1,
    borderColor: "rgba(255,215,0,0.3)",
  },
  dealerChipText: {
    color: "#FFD700",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  dealerBustBadge: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#DC2626",
  },
  dealerBustText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 13,
  },
  feltDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 8,
    gap: 10,
  },
  feltDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(16,185,129,0.3)",
  },
  feltDividerText: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2,
  },
  otherPlayersSection: { marginBottom: 8 },
  otherPlayersLabel: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  myHandSection: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,215,0,0.2)",
    marginBottom: 8,
  },
  resultBadge: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 2,
    borderColor: "#FFD700",
    alignItems: "center",
  },
  resultWin: { backgroundColor: "rgba(16,185,129,0.25)", borderColor: "#10B981" },
  resultPush: {
    backgroundColor: "rgba(245,158,11,0.25)",
    borderColor: "#F59E0B",
  },
  resultLose: {
    backgroundColor: "rgba(220,38,38,0.25)",
    borderColor: "#DC2626",
  },
  resultText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16, letterSpacing: 1 },
  resultAmount: {
    color: "#10B981",
    fontWeight: "900",
    fontSize: 14,
    marginTop: 2,
  },
  betInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 8,
  },
  chipStack: { alignItems: "center" },
  chip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  betInfoText: {
    color: "#FFD700",
    fontWeight: "900",
    fontSize: 15,
    letterSpacing: 1,
  },
  messageBar: {
    minHeight: 38,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.2)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  messageText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
  },
  controlsDeck: { paddingBottom: 4 },
  currencyRow: {
    flexDirection: "row",
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.2)",
    padding: 4,
    marginBottom: 8,
  },
  currencyBtn: {
    flex: 1,
    height: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  currencyBtnActiveGold: { backgroundColor: "#FFD700" },
  currencyBtnActiveBlue: { backgroundColor: "#00E5FF" },
  currencyText: { color: "#9CA3AF", fontWeight: "900", fontSize: 14 },
  currencyTextActive: { color: "#08080A" },
  betPanel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  betAdjust: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  betAdjustText: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 30,
  },
  betCenter: { flex: 1, alignItems: "center" },
  betLabel: {
    color: "#FFD700",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  betInput: {
    width: 100,
    height: 36,
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.2)",
  },
  dealBtn: {
    minWidth: 80,
    height: 48,
    borderRadius: 999,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  dealBtnText: {
    color: "#08080A",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 2,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: 60,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderWidth: 2,
  },
  hitBtn: {
    backgroundColor: "#1D4ED8",
    borderColor: "#3B82F6",
  },
  standBtn: {
    backgroundColor: "#DC2626",
    borderColor: "#EF4444",
  },
  doubleBtn: {
    backgroundColor: "#7C3AED",
    borderColor: "#A78BFA",
  },
  actionText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 13,
    letterSpacing: 1,
  },
  waitingBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.3)",
    marginBottom: 8,
  },
  waitingText: { color: "#FFD700", fontWeight: "800", fontSize: 13 },
  newRoundBtn: {
    minHeight: 52,
    borderRadius: 999,
    backgroundColor: "#FFD700",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: "#FFF7C2",
  },
  newRoundText: {
    color: "#08080A",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1,
  },
});
