import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  View,
  Text,
  Pressable,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CelebrationOverlay } from "../components/SharedComponents";
import type {
  Wallet,
  FishingFish,
  FishingTable,
  FishingRoom,
  Celebration,
} from "../types";

type Projectile = {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
};

/* ─── Cannon Projectile ─── */
function ProjectileBullet({
  startX,
  startY,
  endX,
  endY,
}: Omit<Projectile, "id">) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 340,
      useNativeDriver: false,
    }).start();
  }, []);

  const bx = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [startX - 7, endX - 7],
  });
  const by = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [startY - 7, endY - 7],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0.2, 1.2, 1.0, 0.3],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.08, 0.78, 1],
    outputRange: [0, 1, 1, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.bullet, { position: "absolute", left: bx, top: by, opacity, transform: [{ scale }], zIndex: 22 }]}
    />
  );
}

/* ─── Animated Fish Target ─── */
function FishTarget({
  fish,
  busy,
  hitState,
  onPress,
}: {
  fish: FishingFish;
  busy: boolean;
  hitState: { fishId: string; hit: boolean } | null;
  onPress: () => void;
}) {
  const active = hitState?.fishId === fish.fish_id;
  const swimX = useRef(new Animated.Value(0)).current;
  const swimY = useRef(new Animated.Value(0)).current;
  const hitScale = useRef(new Animated.Value(1)).current;

  const fishIcon =
    fish.type === "turtle"
      ? "turtle"
      : fish.type === "whale"
      ? "fishbowl"
      : fish.type === "shark"
      ? "shark-fin"
      : "fish";

  // Continuous swimming animation
  useEffect(() => {
    const speed = Math.max(0.4, fish.speed || 1);
    const dur = Math.round(1700 / speed);
    const dir = fish.direction < 0 ? -1 : 1;

    const xLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swimX, { toValue: 12 * dir, duration: dur, useNativeDriver: true }),
        Animated.timing(swimX, { toValue: -5 * dir, duration: Math.round(dur * 0.7), useNativeDriver: true }),
      ])
    );
    const yLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swimY, { toValue: 8, duration: 820, useNativeDriver: true }),
        Animated.timing(swimY, { toValue: -8, duration: 820, useNativeDriver: true }),
      ])
    );
    xLoop.start();
    yLoop.start();
    return () => {
      xLoop.stop();
      yLoop.stop();
    };
  }, [fish.fish_id, fish.speed, fish.direction]);

  // Hit scale pulse animation
  useEffect(() => {
    Animated.spring(hitScale, {
      toValue: active ? 1.28 : 1,
      speed: active ? 55 : 22,
      bounciness: active ? 7 : 0,
      useNativeDriver: true,
    }).start();
  }, [active]);

  const halfTouchSize = (fish.size + 22) / 2;

  return (
    <Pressable
      testID={`fish-${fish.fish_id}`}
      disabled={busy}
      onPress={onPress}
      style={{
        position: "absolute",
        left: `${fish.x}%`,
        top: `${fish.y}%`,
        width: fish.size + 22,
        height: fish.size + 22,
        transform: [{ translateX: -halfTouchSize }],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View
        style={{
          width: fish.size,
          height: fish.size,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ translateX: swimX }, { translateY: swimY }, { scale: hitScale }],
        }}
      >
        <View style={[styles.fishGlow, { backgroundColor: fish.color }]} />
        <View style={[styles.fishTail, { borderRightColor: fish.color }]} />
        <LinearGradient
          colors={["#FFFFFF", fish.color, "#061B2D"]}
          style={[
            styles.fishBody,
            active && (hitState?.hit ? styles.fishHit : styles.fishMiss),
          ]}
        >
          <View style={styles.fishStripeOne} />
          <View style={styles.fishStripeTwo} />
          <MaterialCommunityIcons
            name={fishIcon as keyof typeof MaterialCommunityIcons.glyphMap}
            size={Math.max(30, fish.size * 0.58)}
            color="#FFFFFF"
          />
          <View style={styles.fishEye} />
        </LinearGradient>
        {active && (
          <View
            style={[
              styles.impactBurst,
              hitState?.hit ? styles.impactBurstHit : styles.impactBurstMiss,
            ]}
          />
        )}
        <View style={styles.fishMultiplierBadge}>
          <Text style={styles.fishMultiplierText}>{fish.multiplier}x</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/* ─── Reef Backdrop ─── */
function FishingReefBackdrop() {
  return (
    <View style={StyleSheet.absoluteFillObject}>
      <LinearGradient
        colors={["#082B5F", "#077E8F", "#0A4D5D", "#07172F"]}
        style={styles.reefWaterLayer}
      />
      <View style={styles.lightRayOne} />
      <View style={styles.lightRayTwo} />
      <View style={styles.shipwreckBody} />
      <View style={styles.shipwreckMast} />
      <TreasureChest />
      <CoralCluster side="left" />
      <CoralCluster side="right" />
      <View style={styles.bubbleTrailA}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.bubbleDot,
              { left: i * 17, top: 42 - i * 12, opacity: 0.28 + i * 0.12 },
            ]}
          />
        ))}
      </View>
      <View style={styles.bubbleTrailB}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[
              styles.bubbleDotSmall,
              { left: i * 14, top: i * 9, opacity: 0.25 + i * 0.08 },
            ]}
          />
        ))}
      </View>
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
    <View
      style={[
        styles.coralCluster,
        side === "left" ? styles.coralLeft : styles.coralRight,
      ]}
    >
      <View style={[styles.coralStem, { backgroundColor: "#FF4F8B", height: 86, left: 10 }]} />
      <View style={[styles.coralStem, { backgroundColor: "#9B5CFF", height: 64, left: 34, transform: [{ rotate: "18deg" }] }]} />
      <View style={[styles.coralStem, { backgroundColor: "#35D07F", height: 76, left: 58, transform: [{ rotate: "-16deg" }] }]} />
      <View style={styles.anemoneOne} />
      <View style={styles.anemoneTwo} />
    </View>
  );
}

/* ─── Fishing Table Card (Lobby) ─── */
function FishingTableCard({
  table,
  onJoin,
}: {
  table: FishingTable;
  onJoin: () => void;
}) {
  const full = table.seats_taken >= table.max_players;
  return (
    <View style={styles.tableCard}>
      <LinearGradient
        colors={["rgba(0,229,255,0.16)", "rgba(4,14,31,0.96)"]}
        style={styles.tableCardInner}
      >
        <View style={styles.tableCardHeader}>
          <View>
            <Text style={styles.tableName}>{table.name}</Text>
            <Text style={styles.tableMeta}>
              {table.seats_taken}/{table.max_players} seated • Min{" "}
              {table.min_gc_shot.toLocaleString()} GC
            </Text>
          </View>
          <View style={[styles.tableStatusPill, full && styles.tableStatusFull]}>
            <Text style={styles.tableStatusText}>{full ? "FULL" : "OPEN"}</Text>
          </View>
        </View>
        <View style={styles.tableSeatsRow}>
          {Array.from({ length: table.max_players }).map((_, index) => {
            const player = table.players[index];
            return (
              <View
                key={`${table.room_id}-seat-${index}`}
                style={[styles.tableSeat, player && styles.tableSeatOccupied]}
              >
                <Ionicons
                  name={player ? "person" : "add"}
                  size={18}
                  color={player ? "#08080A" : "#7CFFFA"}
                />
                <Text
                  style={[
                    styles.tableSeatText,
                    player && styles.tableSeatTextOccupied,
                  ]}
                  numberOfLines={1}
                >
                  {player ? player.name.split(" ")[0] : `Seat ${index + 1}`}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={styles.tableFooterRow}>
          <View>
            <Text style={styles.fishingJackpotLabel}>REEF POT</Text>
            <Text style={styles.tablePot}>
              {table.jackpot_meter.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </Text>
          </View>
          <Pressable
            testID={`join-${table.room_id}`}
            disabled={full}
            onPress={onJoin}
            style={[styles.joinTableButton, full && styles.disabledButton]}
          >
            <Text style={styles.joinTableButtonText}>
              {full ? "Full" : "Join Table"}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </View>
  );
}

/* ─── Main Fishing Game Component ─── */
export default function FullScreenFishingGame({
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
  const currentBalance =
    currency === "gc" ? wallet.gold_coins : wallet.sweeps_coins;
  const [arenaSize, setArenaSize] = useState({ width: 0, height: 0 });
  const [projectiles, setProjectiles] = useState<Projectile[]>([]);

  const handleShoot = (fishId: string) => {
    const targetFish = room?.fish.find((f) => f.fish_id === fishId);
    if (targetFish && arenaSize.width > 0 && arenaSize.height > 0) {
      const pid = `proj_${Date.now()}`;
      const cannonX = arenaSize.width / 2;
      const cannonY = arenaSize.height - 78;
      const fishX = (targetFish.x / 100) * arenaSize.width;
      const fishY = (targetFish.y / 100) * arenaSize.height;
      setProjectiles((prev) => [
        ...prev,
        { id: pid, startX: cannonX, startY: cannonY, endX: fishX, endY: fishY },
      ]);
      setTimeout(() => {
        setProjectiles((prev) => prev.filter((p) => p.id !== pid));
      }, 480);
    }
    shootFish(fishId);
  };

  /* ─── TABLE LOBBY ─── */
  if (!room) {
    return (
      <SafeAreaView style={styles.fishingSafe}>
        <LinearGradient
          colors={["#041B3D", "#063B61", "#03111F"]}
          style={[
            styles.fishingScreen,
            {
              paddingTop: Math.max(insets.top + 8, 24),
              paddingBottom: Math.max(insets.bottom + 8, 14),
            },
          ]}
        >
          <View style={styles.bubbleOne} />
          <View style={styles.bubbleTwo} />
          <View style={styles.fishingTopBar}>
            <Pressable
              testID="fishing-back"
              onPress={onBack}
              style={styles.roundGlassButton}
            >
              <Ionicons name="chevron-back" size={24} color="#BFFBFF" />
            </Pressable>
            <View style={styles.fishingTitleWrap}>
              <Text style={styles.fishingTitle}>Fishing Tables</Text>
              <Text style={styles.fishingSubtitle}>
                Choose a live table • 4 players max
              </Text>
            </View>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
          <View style={styles.fishingWalletRow}>
            <View style={styles.fishingWalletPill}>
              <Ionicons name="ellipse" size={13} color="#FFD700" />
              <Text style={styles.fishingWalletText}>
                {wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </Text>
            </View>
            <View style={styles.fishingWalletPill}>
              <Ionicons name="diamond" size={15} color="#00E5FF" />
              <Text style={styles.fishingWalletText}>
                {wallet.sweeps_coins.toFixed(2)}
              </Text>
            </View>
          </View>
          <Pressable
            testID="quick-join-fishing"
            onPress={() => joinTable("")}
            style={({ pressed }) => [
              styles.quickJoinFishing,
              pressed && { opacity: 0.78 },
            ]}
          >
            <MaterialCommunityIcons name="seat" size={22} color="#08080A" />
            <Text style={styles.quickJoinFishingText}>Quick Join Open Table</Text>
          </Pressable>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.fishingTablesList}
          >
            {tables.length === 0 ? (
              <ActivityIndicator
                color="#00E5FF"
                size="large"
                style={{ marginTop: 80 }}
              />
            ) : (
              tables.map((table) => (
                <FishingTableCard
                  key={table.room_id}
                  table={table}
                  onJoin={() => joinTable(table.room_id)}
                />
              ))
            )}
          </ScrollView>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  /* ─── GAME ARENA ─── */
  return (
    <SafeAreaView style={styles.fishingSafe}>
      <LinearGradient
        colors={["#041B3D", "#063B61", "#072D45", "#03111F"]}
        style={[
          styles.fishingScreen,
          {
            paddingTop: Math.max(insets.top + 8, 24),
            paddingBottom: Math.max(insets.bottom + 8, 14),
          },
        ]}
      >
        <View style={styles.bubbleOne} />
        <View style={styles.bubbleTwo} />

        {/* Top Bar */}
        <View style={styles.fishingTopBar}>
          <Pressable
            testID="fishing-back"
            onPress={onBack}
            style={styles.roundGlassButton}
          >
            <Ionicons name="chevron-back" size={24} color="#BFFBFF" />
          </Pressable>
          <View style={styles.fishingTitleWrap}>
            <Text style={styles.fishingTitle}>Fishing Royale</Text>
            <Text style={styles.fishingSubtitle}>
              {room.name || "Joining live reef..."}
            </Text>
          </View>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        {/* Wallet */}
        <View style={styles.fishingWalletRow}>
          <View style={styles.fishingWalletPill}>
            <Ionicons name="ellipse" size={13} color="#FFD700" />
            <Text style={styles.fishingWalletText}>
              {wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </Text>
          </View>
          <View style={styles.fishingWalletPill}>
            <Ionicons name="diamond" size={15} color="#00E5FF" />
            <Text style={styles.fishingWalletText}>
              {wallet.sweeps_coins.toFixed(2)}
            </Text>
          </View>
          <View style={styles.fishingJackpot}>
            <Text style={styles.fishingJackpotLabel}>REEF POT</Text>
            <Text style={styles.fishingJackpotValue}>
              {(room.jackpot_meter || 50000).toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </Text>
          </View>
        </View>

        {/* Arena */}
        <View
          style={styles.fishingArena}
          onLayout={(e) =>
            setArenaSize({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }
        >
          <FishingReefBackdrop />
          {(room.fish || []).map((fish) => (
            <FishTarget
              key={fish.fish_id}
              fish={fish}
              busy={busy}
              hitState={hitState}
              onPress={() => handleShoot(fish.fish_id)}
            />
          ))}
          {/* Cannon projectiles */}
          {arenaSize.width > 0 &&
            projectiles.map((p) => (
              <ProjectileBullet
                key={p.id}
                startX={p.startX}
                startY={p.startY}
                endX={p.endX}
                endY={p.endY}
              />
            ))}
          <View style={styles.fishingCrosshair}>
            <View style={styles.crosshairRing} />
            <View style={styles.crosshairVertical} />
            <View style={styles.crosshairHorizontal} />
          </View>
          {celebration && (
            <CelebrationOverlay
              celebration={celebration}
              scale={celebrateScale}
              opacity={celebrateOpacity}
            />
          )}
          <View style={styles.fishingMessagePlate}>
            <Text testID="fishing-message" style={styles.fishingMessageText}>
              {message}
            </Text>
          </View>
        </View>

        {/* Live Crew Leaderboard */}
        <View style={styles.fishingLeaderboard}>
          <Text style={styles.fishingSectionLabel}>LIVE CREW</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.playerChipsRow}
          >
            {(room.players || []).map((player, index) => (
              <View key={player.user_id} style={styles.playerChip}>
                <Text style={styles.playerRank}>#{index + 1}</Text>
                <Text style={styles.playerNameMini} numberOfLines={1}>
                  {player.name}
                </Text>
                <Text style={styles.playerScoreMini}>
                  {player.score.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Controls */}
        <View style={styles.fishingControls}>
          <View style={styles.fishingCurrencySwitch}>
            <Pressable
              testID="fishing-gc"
              onPress={() => setCurrency("gc")}
              style={[
                styles.fishingCurrencyButton,
                currency === "gc" && styles.fullCoinToggleActiveGold,
              ]}
            >
              <Text
                style={[
                  styles.fullCoinToggleText,
                  currency === "gc" && styles.fullCoinToggleTextActive,
                ]}
              >
                GC
              </Text>
            </Pressable>
            <Pressable
              testID="fishing-sc"
              onPress={() => setCurrency("sc")}
              style={[
                styles.fishingCurrencyButton,
                currency === "sc" && styles.fullCoinToggleActiveBlue,
              ]}
            >
              <Text
                style={[
                  styles.fullCoinToggleText,
                  currency === "sc" && styles.fullCoinToggleTextActive,
                ]}
              >
                SC
              </Text>
            </Pressable>
          </View>
          <View style={styles.cannonDeck}>
            <View style={styles.fishingBalanceBox}>
              <Text style={styles.panelLabel}>BALANCE</Text>
              <Text style={styles.panelValue}>
                {currentBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </Text>
            </View>
            <Pressable
              testID="fishing-bet-minus"
              onPress={() =>
                setBet(
                  String(
                    Math.max(
                      currency === "gc" ? 10 : 0.1,
                      Number(bet) - (currency === "gc" ? 25 : 0.25)
                    )
                  )
                )
              }
              style={styles.levelButton}
            >
              <Text style={styles.levelButtonText}>−</Text>
            </Pressable>
            <View style={styles.cannonCenter}>
              <Ionicons name="radio-button-on" size={42} color="#FFD700" />
              <TextInput
                testID="fishing-bet-input"
                value={bet}
                onChangeText={setBet}
                keyboardType="decimal-pad"
                style={styles.fishingBetInput}
              />
            </View>
            <Pressable
              testID="fishing-bet-plus"
              onPress={() =>
                setBet(String(Number(bet) + (currency === "gc" ? 25 : 0.25)))
              }
              style={styles.levelButton}
            >
              <Text style={styles.levelButtonText}>+</Text>
            </Pressable>
            <View style={styles.fishingBalanceBox}>
              <Text style={styles.panelLabel}>TAP FISH</Text>
              <Text style={styles.panelValue}>{busy ? "..." : "FIRE"}</Text>
            </View>
          </View>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  /* ─── Shared ─── */
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  disabledButton: { backgroundColor: "#5B5B66" },
  panelLabel: { color: "#FFD700", fontSize: 9, fontWeight: "900", letterSpacing: 1.3, textAlign: "center" },
  panelValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", marginTop: 3, textAlign: "center" },
  levelButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#14213D", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center" },
  levelButtonText: { color: "#FFFFFF", fontSize: 32, fontWeight: "900", lineHeight: 34 },
  roundGlassButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(8,8,10,0.72)", borderWidth: 1, borderColor: "rgba(255,215,0,0.38)", alignItems: "center", justifyContent: "center" },
  fullCoinToggleActiveGold: { backgroundColor: "#FFD700" },
  fullCoinToggleActiveBlue: { backgroundColor: "#00E5FF" },
  fullCoinToggleText: { color: "#9CA3AF", fontWeight: "900", fontSize: 15 },
  fullCoinToggleTextActive: { color: "#06070A" },
  /* ─── Bullet ─── */
  bullet: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#FFD700",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  /* ─── Fishing Layout ─── */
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
  fishingArena: { flex: 1, minHeight: 400, borderRadius: 24, backgroundColor: "rgba(0,31,66,0.72)", borderWidth: 3, borderColor: "#00E5FF", overflow: "hidden" },
  /* ─── Reef Backdrop ─── */
  reefWaterLayer: { ...StyleSheet.absoluteFillObject },
  lightRayOne: { position: "absolute", width: 86, height: 560, top: -80, left: 58, backgroundColor: "rgba(188,255,255,0.16)", transform: [{ rotate: "18deg" }], borderRadius: 60 },
  lightRayTwo: { position: "absolute", width: 58, height: 500, top: -40, right: 70, backgroundColor: "rgba(188,255,255,0.10)", transform: [{ rotate: "-20deg" }], borderRadius: 50 },
  shipwreckBody: { position: "absolute", left: -36, top: 148, width: 148, height: 44, borderRadius: 18, backgroundColor: "rgba(62,34,16,0.48)", transform: [{ rotate: "-24deg" }], borderWidth: 1, borderColor: "rgba(255,217,127,0.20)" },
  shipwreckMast: { position: "absolute", left: 74, top: 96, width: 7, height: 118, borderRadius: 5, backgroundColor: "rgba(97,55,26,0.56)", transform: [{ rotate: "-26deg" }] },
  treasureChestWrap: { position: "absolute", top: 34, alignSelf: "center", width: 102, height: 82, alignItems: "center" },
  chestLid: { width: 84, height: 30, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderColor: "#FFECA6" },
  chestBase: { width: 98, height: 42, borderRadius: 10, borderWidth: 2, borderColor: "#FFECA6", alignItems: "center", justifyContent: "center" },
  chestLock: { width: 16, height: 20, borderRadius: 5, backgroundColor: "#FFD700", borderWidth: 1, borderColor: "#5A2600" },
  chestText: { color: "#FFD700", fontSize: 10, fontWeight: "900", marginTop: 2 },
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
  /* ─── Fish ─── */
  fishingLoader: { marginTop: 160 },
  fishGlow: { position: "absolute", width: "125%", height: "125%", borderRadius: 999, opacity: 0.24 },
  fishTail: { position: "absolute", left: -8, width: 0, height: 0, borderTopWidth: 14, borderBottomWidth: 14, borderRightWidth: 22, borderTopColor: "transparent", borderBottomColor: "transparent" },
  fishBody: { width: "100%", height: "82%", borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "rgba(255,255,255,0.82)" },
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
  /* ─── Arena Overlays ─── */
  fishingMessagePlate: { position: "absolute", left: 14, right: 14, bottom: 14, minHeight: 44, borderRadius: 16, backgroundColor: "rgba(4,14,31,0.84)", borderWidth: 1, borderColor: "rgba(124,255,250,0.4)", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  fishingMessageText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900", textAlign: "center" },
  fishingCrosshair: { position: "absolute", alignSelf: "center", bottom: 68, width: 58, height: 58, alignItems: "center", justifyContent: "center", opacity: 0.86 },
  crosshairRing: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, borderColor: "rgba(255,255,255,0.84)" },
  crosshairVertical: { position: "absolute", width: 3, height: 58, backgroundColor: "rgba(255,255,255,0.84)" },
  crosshairHorizontal: { position: "absolute", width: 58, height: 3, backgroundColor: "rgba(255,255,255,0.84)" },
  /* ─── Leaderboard ─── */
  fishingLeaderboard: { minHeight: 84, marginTop: 8, borderRadius: 18, backgroundColor: "rgba(4,14,31,0.82)", borderWidth: 1, borderColor: "rgba(124,255,250,0.2)", padding: 10 },
  fishingSectionLabel: { color: "#7CFFFA", fontWeight: "900", fontSize: 11, letterSpacing: 1.4, marginBottom: 7 },
  playerChipsRow: { gap: 8, paddingRight: 8 },
  playerChip: { width: 112, minHeight: 44, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", paddingHorizontal: 9, paddingVertical: 6 },
  playerRank: { color: "#FFD700", fontSize: 10, fontWeight: "900" },
  playerNameMini: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  playerScoreMini: { color: "#7CFFFA", fontSize: 12, fontWeight: "900" },
  /* ─── Controls ─── */
  fishingControls: { paddingTop: 8 },
  fishingCurrencySwitch: { flexDirection: "row", borderRadius: 999, backgroundColor: "rgba(4,14,31,0.9)", borderWidth: 1, borderColor: "rgba(124,255,250,0.24)", padding: 4, marginBottom: 7 },
  fishingCurrencyButton: { flex: 1, height: 38, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  cannonDeck: { minHeight: 78, borderRadius: 22, backgroundColor: "rgba(4,14,31,0.95)", borderWidth: 1, borderColor: "rgba(124,255,250,0.32)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, gap: 4 },
  fishingBalanceBox: { width: 70, alignItems: "center" },
  cannonCenter: { width: 88, alignItems: "center", justifyContent: "center" },
  fishingBetInput: { width: 76, height: 28, color: "#FFFFFF", fontSize: 20, fontWeight: "900", textAlign: "center", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.22)" },
  /* ─── Table Lobby ─── */
  fishingTablesList: { paddingTop: 12, paddingBottom: 24, gap: 12 },
  quickJoinFishing: { minHeight: 50, borderRadius: 999, backgroundColor: "#00E5FF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 10, borderWidth: 2, borderColor: "#FFFFFF" },
  quickJoinFishingText: { color: "#08080A", fontSize: 15, fontWeight: "900" },
  tableCard: { borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: "rgba(124,255,250,0.28)" },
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
});
