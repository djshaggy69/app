import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  View,
  Text,
  Pressable,
  Image,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Easing,
  useWindowDimensions,
  GestureResponderEvent,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Ellipse,
  Path,
  Polygon,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CelebrationOverlay } from "../components/SharedComponents";
import { FISH_SPRITES, FISH_VARIANTS, REEF_BG } from "../utils/FishSprites";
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

const FISH_TYPE_LABELS: Record<string, string> = {
  minnow: "Baby Fish",
  angler: "Reef Fish",
  turtle: "Sea Turtle",
  shark: "Reef Shark",
  whale: "Reef Crab Boss",
};

const FISH_SPRITE_MAP: Record<string, keyof typeof FISH_SPRITES> = {
  minnow: "MINNOW",
  angler: "ANGLER",
  turtle: "TURTLE",
  shark: "SHARK",
  whale: "CRAB_BOSS",
};

const FISH_SPRITE_SCALE: Record<string, number> = {
  minnow: 1.1,
  angler: 1.25,
  turtle: 1.25,
  shark: 1.4,
  whale: 1.6,
};

function hashCode(value: string) {
  return value.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
}

function shiftColor(hex: string, amount: number) {
  const raw = hex.replace("#", "");
  if (raw.length !== 6) return hex;
  const num = parseInt(raw, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function FishArt({
  type,
  size,
  baseColor,
}: {
  type: string;
  size: number;
  baseColor: string;
}) {
  const light = shiftColor(baseColor, 36);
  const mid = baseColor;
  const dark = shiftColor(baseColor, -34);
  const highlight = "#FFFFFF";

  const bodyFill = "url(#fish-body)";
  const finFill = "url(#fish-fin)";
  const shellFill = "url(#turtle-shell)";
  const reefFill = "url(#reef-core)";

  return (
    <Svg width={size} height={size * 0.7} viewBox="0 0 120 80">
      <Defs>
        <SvgLinearGradient id="fish-body" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} stopOpacity="0.95" />
          <Stop offset="0.55" stopColor={mid} stopOpacity="0.92" />
          <Stop offset="1" stopColor={dark} stopOpacity="0.9" />
        </SvgLinearGradient>
        <SvgLinearGradient id="fish-fin" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={highlight} stopOpacity="0.6" />
          <Stop offset="1" stopColor={dark} stopOpacity="0.9" />
        </SvgLinearGradient>
        <SvgLinearGradient id="turtle-shell" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} stopOpacity="0.9" />
          <Stop offset="0.6" stopColor={mid} stopOpacity="0.92" />
          <Stop offset="1" stopColor={dark} stopOpacity="0.95" />
        </SvgLinearGradient>
        <SvgLinearGradient id="reef-core" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} stopOpacity="0.9" />
          <Stop offset="0.5" stopColor={mid} stopOpacity="0.95" />
          <Stop offset="1" stopColor={dark} stopOpacity="0.95" />
        </SvgLinearGradient>
      </Defs>

      {type === "turtle" ? (
        <>
          <Ellipse cx="60" cy="40" rx="28" ry="20" fill={shellFill} />
          <Ellipse cx="60" cy="40" rx="18" ry="12" fill="none" stroke={dark} strokeWidth="2" opacity="0.7" />
          <Ellipse cx="33" cy="40" rx="12" ry="7" fill={finFill} opacity="0.85" />
          <Ellipse cx="87" cy="40" rx="12" ry="7" fill={finFill} opacity="0.85" />
          <Ellipse cx="60" cy="16" rx="8" ry="6" fill={finFill} opacity="0.9" />
          <Circle cx="63" cy="16" r="2.4" fill="#0B1220" />
        </>
      ) : type === "shark" ? (
        <>
          <Path
            d="M5 40 Q32 12 72 20 Q102 26 115 40 Q102 54 72 60 Q32 68 5 40 Z"
            fill={bodyFill}
          />
          <Polygon points="52,18 72,2 82,22" fill={dark} opacity="0.92" />
          <Polygon points="18,40 2,28 2,52" fill={dark} opacity="0.92" />
          <Circle cx="82" cy="36" r="3.2" fill={highlight} />
          <Circle cx="83" cy="36" r="1.6" fill="#0B1220" />
        </>
      ) : type === "whale" ? (
        <>
          <Ellipse cx="60" cy="42" rx="22" ry="16" fill={reefFill} />
          <Circle cx="44" cy="28" r="6" fill={light} />
          <Circle cx="76" cy="28" r="6" fill={light} />
          <Polygon points="22,32 6,22 10,44" fill={dark} opacity="0.9" />
          <Polygon points="98,32 114,22 110,44" fill={dark} opacity="0.9" />
          <Circle cx="54" cy="40" r="2.4" fill="#0B1220" />
          <Circle cx="66" cy="40" r="2.4" fill="#0B1220" />
        </>
      ) : (
        <>
          <Ellipse cx="58" cy="40" rx="32" ry="18" fill={bodyFill} />
          <Polygon points="24,40 6,28 6,52" fill={finFill} opacity="0.9" />
          <Polygon points="52,18 70,6 74,22" fill={finFill} opacity="0.8" />
          <Polygon points="52,62 70,74 74,58" fill={finFill} opacity="0.75" />
          {type === "angler" && (
            <>
              <Path d="M44 26 Q52 32 48 40" stroke={highlight} strokeWidth="3" opacity="0.5" />
              <Path d="M44 46 Q52 52 48 60" stroke={highlight} strokeWidth="3" opacity="0.35" />
            </>
          )}
          <Circle cx="72" cy="36" r="4" fill={highlight} />
          <Circle cx="73" cy="36" r="2" fill="#0B1220" />
        </>
      )}
    </Svg>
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
  onPress: (event: GestureResponderEvent) => void;
}) {
  const active = hitState?.fishId === fish.fish_id;
  const swimTrack = useRef(new Animated.Value(0)).current;
  const swimY = useRef(new Animated.Value(0)).current;
  const swimRotate = useRef(new Animated.Value(0)).current;
  const hitScale = useRef(new Animated.Value(1)).current;
  const fishIdRef = useRef<string | null>(null);
  const baseColor = fish.type === "whale" ? "#F97316" : fish.color || "#7DD3FC";
  const fishLabel = FISH_TYPE_LABELS[fish.type] || fish.name || "Reef Fish";
  const spriteKey = FISH_SPRITE_MAP[fish.type];
  const spriteScale = FISH_SPRITE_SCALE[fish.type] ?? 1.2;
  const spriteSize = Math.max(44, fish.size * spriteScale);
  const { width } = useWindowDimensions();
  const variantSprites = FISH_VARIANTS[fish.type as keyof typeof FISH_VARIANTS];
  const variantSprite = variantSprites?.length
    ? variantSprites[Math.abs(hashCode(fish.fish_id || fish.name || fish.type)) % variantSprites.length]
    : null;
  const spriteSource = variantSprite ? { uri: variantSprite } : spriteKey ? { uri: FISH_SPRITES[spriteKey] } : null;

  // Continuous swimming animation (full back-and-forth across the lane)
  useEffect(() => {
    const speed = Math.max(0.45, Math.min(1.45, fish.speed || 0.95));
    const dir = fish.direction < 0 ? -1 : 1;
    const screenWidth = width || 360;
    const minX = Math.max(18, spriteSize * 0.6);
    const maxX = Math.max(minX + 120, screenWidth - spriteSize * 0.6);
    const start = Math.min(Math.max((fish.x / 100) * screenWidth, minX), maxX);
    const dur = Math.round(6000 / speed);
    const isNewFish = fishIdRef.current !== fish.fish_id;
    fishIdRef.current = fish.fish_id;
    if (isNewFish) {
      swimTrack.setValue(start);
    }
    const currentValue = typeof (swimTrack as any).__getValue === "function"
      ? (swimTrack as any).__getValue()
      : start;
    let firstTarget = dir > 0 ? maxX : minX;
    if (Math.abs(currentValue - firstTarget) < 2) {
      firstTarget = firstTarget === maxX ? minX : maxX;
    }
    const secondTarget = firstTarget === maxX ? minX : maxX;
    const xLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swimTrack, { toValue: firstTarget, duration: dur, easing: Easing.linear, useNativeDriver: false }),
        Animated.timing(swimTrack, { toValue: secondTarget, duration: dur, easing: Easing.linear, useNativeDriver: false }),
      ])
    );
    const yLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swimY, { toValue: 6, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(swimY, { toValue: -6, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const rotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swimRotate, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(swimRotate, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    xLoop.start();
    yLoop.start();
    rotLoop.start();
    return () => {
      xLoop.stop();
      yLoop.stop();
      rotLoop.stop();
    };
  }, [fish.fish_id, fish.speed, fish.direction, spriteSize, width]);

  // Hit scale pulse animation
  useEffect(() => {
    Animated.spring(hitScale, {
      toValue: active ? 1.06 : 1,
      speed: active ? 40 : 18,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  }, [active]);

  const touchSize = spriteSize + 28;
  const halfTouchSize = touchSize / 2;
  const rotate = swimRotate.interpolate({ inputRange: [0, 1], outputRange: ["-2deg", "2deg"] });

  return (
    <Animated.View
      style={{
        position: "absolute",
        left: swimTrack,
        top: `${fish.y}%`,
        width: touchSize,
        height: touchSize,
        transform: [{ translateX: -halfTouchSize }],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Pressable
        testID={`fish-${fish.fish_id}`}
        disabled={busy}
        onPress={onPress}
        style={{ width: touchSize, height: touchSize, alignItems: "center", justifyContent: "center" }}
      >
        <Animated.View
          style={{
            width: spriteSize,
            height: spriteSize,
            alignItems: "center",
            justifyContent: "center",
            transform: [
              { translateY: swimY },
              { rotate },
              { scale: hitScale },
              { scaleX: fish.direction < 0 ? -1 : 1 },
            ],
          }}
        >
        <View style={[styles.fishGlow, { backgroundColor: baseColor }]} />
        <View style={styles.fishShadow} />
        {spriteSource ? (
          <Image source={spriteSource} style={[styles.fishSprite, { width: spriteSize, height: spriteSize }]} resizeMode="contain" />
        ) : (
          <FishArt type={fish.type} size={fish.size} baseColor={baseColor} />
        )}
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
        <View style={styles.fishLabelPill}>
          <Text style={styles.fishLabelText}>{fishLabel}</Text>
        </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/* ─── Reef Backdrop ─── */
function FishingReefBackdrop() {
  const drift = useRef(new Animated.Value(0)).current;
  const caustics = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 6800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 6800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(caustics, { toValue: 1, duration: 5200, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(caustics, { toValue: 0, duration: 5200, easing: Easing.linear, useNativeDriver: true }),
      ])
    ).start();
  }, [caustics, drift]);

  const driftY = drift.interpolate({ inputRange: [0, 1], outputRange: [-8, 8] });
  const causticX = caustics.interpolate({ inputRange: [0, 1], outputRange: [-50, 50] });

  return (
    <View style={StyleSheet.absoluteFillObject}>
      <Image source={{ uri: REEF_BG }} style={styles.reefPhoto} resizeMode="cover" />
      <Animated.View style={[styles.reefWaterLayer, { transform: [{ translateY: driftY }] }]}>
        <LinearGradient
          colors={["#041B3D", "#0B5E74", "#0B384D", "#061129"]}
          style={StyleSheet.absoluteFillObject}
        />
        <LinearGradient
          colors={["rgba(140,220,255,0.22)", "rgba(7,23,47,0.05)"]}
          style={styles.reefDepthOverlay}
        />
      </Animated.View>
      <Animated.View style={[styles.causticsLayer, { transform: [{ translateX: causticX }] }]} />
      <View style={styles.reefVignette} />
      <ReefSilhouette />
      <BubbleColumn left={26} delay={0} scale={0.9} />
      <BubbleColumn left={260} delay={800} scale={1.1} />
      <BubbleColumn left={170} delay={1400} scale={0.75} />
      <View style={styles.seaFloorGlow} />
    </View>
  );
}

function BubbleColumn({ left, delay, scale }: { left: number; delay: number; scale: number }) {
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(float, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    ).start();
  }, [delay, float]);

  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [28, -120] });
  const opacity = float.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 0.55, 0.45, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.bubbleColumn, { left, opacity, transform: [{ translateY }, { scale }] }]}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={[styles.bubbleDot, { top: i * 22 + 10, left: (i % 2) * 8 }]} />
      ))}
    </Animated.View>
  );
}

function ReefSilhouette() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 200" style={styles.reefSilhouette}>
      <Defs>
        <SvgLinearGradient id="reef-grad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#041226" stopOpacity="0.9" />
          <Stop offset="1" stopColor="#062B33" stopOpacity="0.9" />
        </SvgLinearGradient>
      </Defs>
      <Path
        d="M0 128 Q40 94 80 128 Q118 156 160 126 Q198 98 238 126 Q278 154 320 124 Q340 112 360 126 L360 200 L0 200 Z"
        fill="url(#reef-grad)"
        opacity="0.9"
      />
      <Path
        d="M0 148 Q52 132 92 150 Q126 168 168 148 Q206 130 248 150 Q286 168 360 152 L360 200 L0 200 Z"
        fill="#052735"
        opacity="0.8"
      />
    </Svg>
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
  const [arenaOffset, setArenaOffset] = useState({ x: 0, y: 0 });
  const arenaRef = useRef<View>(null);
  const [projectiles, setProjectiles] = useState<Projectile[]>([]);

  const handleShoot = (fishId: string, event?: GestureResponderEvent) => {
    const targetFish = room?.fish.find((f) => f.fish_id === fishId);
    if (targetFish && arenaSize.width > 0 && arenaSize.height > 0) {
      const pid = `proj_${Date.now()}`;
      const cannonX = arenaSize.width / 2;
      const cannonY = arenaSize.height - 78;
      let fishX = (targetFish.x / 100) * arenaSize.width;
      let fishY = (targetFish.y / 100) * arenaSize.height;
      if (event) {
        const { pageX, pageY } = event.nativeEvent;
        const localX = pageX - arenaOffset.x;
        const localY = pageY - arenaOffset.y;
        if (!Number.isNaN(localX) && !Number.isNaN(localY)) {
          fishX = localX;
          fishY = localY;
        }
      }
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
          ref={arenaRef}
          style={styles.fishingArena}
          onLayout={(e) =>
            {
              setArenaSize({
                width: e.nativeEvent.layout.width,
                height: e.nativeEvent.layout.height,
              });
              setTimeout(() => {
                arenaRef.current?.measureInWindow?.((x, y) => {
                  setArenaOffset({ x, y });
                });
              }, 0);
            }
          }
        >
          <FishingReefBackdrop />
          {(room.fish || []).map((fish) => (
            <FishTarget
              key={fish.fish_id}
              fish={fish}
              busy={busy}
              hitState={hitState}
              onPress={(event) => handleShoot(fish.fish_id, event)}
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
              <Text style={styles.betLabel}>BET ({currency.toUpperCase()})</Text>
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
  fishingArena: { flex: 1, minHeight: 400, borderRadius: 26, backgroundColor: "rgba(2,16,36,0.82)", borderWidth: 2, borderColor: "rgba(0,194,255,0.45)", overflow: "hidden" },
  /* ─── Reef Backdrop ─── */
  reefPhoto: { ...StyleSheet.absoluteFillObject, opacity: 0.48 },
  reefWaterLayer: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  reefDepthOverlay: { ...StyleSheet.absoluteFillObject, opacity: 0.85 },
  causticsLayer: { position: "absolute", top: -10, bottom: -10, left: -60, right: -60, backgroundColor: "rgba(180,255,255,0.08)", opacity: 0.4 },
  reefVignette: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(2,8,18,0.2)" },
  reefSilhouette: { position: "absolute", bottom: -24, left: 0, right: 0, height: 160, opacity: 0.95 },
  bubbleColumn: { position: "absolute", bottom: 18, width: 32, height: 160 },
  bubbleDot: { position: "absolute", width: 10, height: 10, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.6)", backgroundColor: "rgba(124,255,250,0.2)" },
  seaFloorGlow: { position: "absolute", left: -10, right: -10, bottom: -20, height: 110, borderTopLeftRadius: 120, borderTopRightRadius: 120, backgroundColor: "rgba(4,43,51,0.55)" },
  /* ─── Fish ─── */
  fishingLoader: { marginTop: 160 },
  fishGlow: { position: "absolute", width: "140%", height: "140%", borderRadius: 999, opacity: 0.2 },
  fishShadow: { position: "absolute", bottom: -6, width: "85%", height: "30%", borderRadius: 999, backgroundColor: "rgba(1,6,14,0.4)", opacity: 0.6 },
  fishSprite: { alignSelf: "center" },
  impactBurst: { position: "absolute", width: 86, height: 86, borderRadius: 43, borderWidth: 4, opacity: 0.85 },
  impactBurstHit: { borderColor: "#FFD700", backgroundColor: "rgba(255,215,0,0.20)" },
  impactBurstMiss: { borderColor: "#FFFFFF", backgroundColor: "rgba(255,255,255,0.10)" },
  fishMultiplierBadge: { position: "absolute", bottom: -12, minWidth: 34, borderRadius: 999, backgroundColor: "rgba(4,14,31,0.9)", borderWidth: 1, borderColor: "rgba(255,215,0,0.7)", paddingHorizontal: 6, paddingVertical: 2 },
  fishMultiplierText: { color: "#FFD700", fontSize: 10, fontWeight: "900", textAlign: "center" },
  fishLabelPill: { position: "absolute", top: -18, borderRadius: 999, backgroundColor: "rgba(4,14,31,0.82)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", paddingHorizontal: 6, paddingVertical: 2 },
  fishLabelText: { color: "#E0F2FE", fontSize: 9, fontWeight: "800" },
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
  fishingBetInput: { width: 96, height: 44, color: "#FFFFFF", fontSize: 20, fontWeight: "900", lineHeight: 24, textAlign: "center", textAlignVertical: "center", paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(2,10,22,0.6)", marginTop: 4 },
  betLabel: { color: "#FFD700", fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginTop: 4 },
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
