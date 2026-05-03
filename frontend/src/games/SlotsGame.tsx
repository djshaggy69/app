import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  SafeAreaView,
  StyleSheet,
  TextInput,
  Modal,
  ScrollView,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Animated } from "react-native";
import { CelebrationOverlay } from "../components/SharedComponents";
import type { Wallet, WinningLine, Celebration } from "../types";

/* ─── Jackpot Tile ─── */
function JackpotTile({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={[styles.jackpotTileMine, { backgroundColor: color }]}>
      <Text style={styles.jackpotTileLabel}>{label}</Text>
      <Text style={styles.jackpotTileValue}>{value}</Text>
    </View>
  );
}

/* ─── Paytable Data ─── */
const PAYTABLE_DATA = [
  { key: "SEVEN",     icon: "numeric-7-box",    color: "#FF2E2E", label: "SEVEN",     x3: 20,  x4: 100, x5: 750 },
  { key: "WILD",      icon: "star-four-points", color: "#9B5CFF", label: "WILD",      x3: 12,  x4: 60,  x5: 300 },
  { key: "CROWN",     icon: "crown",            color: "#FFD700", label: "CROWN",     x3: 10,  x4: 45,  x5: 180 },
  { key: "DIAMOND",   icon: "diamond-stone",    color: "#00E5FF", label: "DIAMOND",   x3: 8,   x4: 35,  x5: 120 },
  { key: "BAR",       icon: "gold",             color: "#FFB000", label: "BAR",       x3: 5,   x4: 22,  x5: 80  },
  { key: "BELL",      icon: "bell-ring",        color: "#FFDD75", label: "BELL",      x3: 4,   x4: 16,  x5: 50  },
  { key: "CHERRY",    icon: "fruit-cherries",   color: "#FF3B6B", label: "CHERRY",    x3: 3,   x4: 10,  x5: 30  },
  { key: "HORSESHOE", icon: "horseshoe",        color: "#35D07F", label: "HORSESHOE", x3: 2,   x4: 6,   x5: 18  },
] as const;

/* ─── Paytable Modal ─── */
function PaytableModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <LinearGradient colors={["#090315", "#210B2F", "#100612"]} style={styles.ptContainer}>
        <SafeAreaView>
          <View style={styles.ptHeader}>
            <View style={{ flex: 1 }} />
            <Text style={styles.ptTitle}>PAYTABLE</Text>
            <Pressable testID="slot-info-close" onPress={onClose} style={styles.ptClose} hitSlop={12}>
              <Ionicons name="close" size={24} color="#FFE9A3" />
            </Pressable>
          </View>
          <Text style={styles.ptSubtitle}>GOLD MINE ROYALE</Text>
        </SafeAreaView>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.ptScroll}>
          {/* Column headers */}
          <View style={styles.ptColHeader}>
            <View style={styles.ptSymbolCol}><Text style={styles.ptColLabel}>SYMBOL</Text></View>
            <View style={styles.ptMultiCol}><Text style={styles.ptColLabel}>3×</Text></View>
            <View style={styles.ptMultiCol}><Text style={styles.ptColLabel}>4×</Text></View>
            <View style={styles.ptMultiColBig}><Text style={styles.ptColLabel}>5×</Text></View>
          </View>

          {/* Symbol rows */}
          {PAYTABLE_DATA.map((item, index) => (
            <View key={item.key} style={[styles.ptRow, index % 2 === 0 ? styles.ptRowEven : styles.ptRowOdd]}>
              <View style={styles.ptSymbolCol}>
                <View style={[styles.ptIconBadge, { backgroundColor: item.color + "22", borderColor: item.color + "66" }]}>
                  <MaterialCommunityIcons name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap} size={22} color={item.color} />
                </View>
                <Text style={[styles.ptSymbolName, { color: item.color }]}>{item.label}</Text>
              </View>
              <View style={styles.ptMultiCol}><Text style={styles.ptMultiVal}>{item.x3}×</Text></View>
              <View style={styles.ptMultiCol}><Text style={styles.ptMultiVal}>{item.x4}×</Text></View>
              <View style={styles.ptMultiColBig}><Text style={[styles.ptMultiVal, styles.ptMultiValBig]}>{item.x5}×</Text></View>
            </View>
          ))}

          {/* Special symbols */}
          <Text style={styles.ptSectionTitle}>SPECIAL SYMBOLS</Text>
          <View style={styles.ptSpecialCard}>
            <View style={styles.ptSpecialRow}>
              <MaterialCommunityIcons name="star-four-points" size={28} color="#9B5CFF" />
              <View style={styles.ptSpecialText}>
                <Text style={styles.ptSpecialLabel}>WILD — Universal Substitute</Text>
                <Text style={styles.ptSpecialBody}>Replaces any symbol on a payline to complete winning combinations.</Text>
              </View>
            </View>
          </View>
          <View style={styles.ptSpecialCard}>
            <View style={styles.ptSpecialRow}>
              <MaterialCommunityIcons name="crown" size={28} color="#FFD700" />
              <View style={styles.ptSpecialText}>
                <Text style={styles.ptSpecialLabel}>CROWN — Scatter (Free Spins)</Text>
                <Text style={styles.ptSpecialBody}>3 or more CROWN symbols anywhere on the reels triggers FREE SPINS with a 2× multiplier on all wins!</Text>
              </View>
            </View>
          </View>

          {/* Game rules */}
          <Text style={styles.ptSectionTitle}>GAME RULES</Text>
          {[
            { icon: "view-grid",       text: "5×3 reel grid — 10 fixed paylines every spin" },
            { icon: "autorenew",       text: "Wins pay left to right starting from reel 1" },
            { icon: "star-shooting",   text: "Free Spins: all wins paid at 2× multiplier" },
            { icon: "trophy",          text: "JACKPOT: 5 SEVEN or WILD on one payline" },
            { icon: "cash-multiple",   text: "Multipliers apply to your bet amount per payline" },
          ].map((rule, i) => (
            <View key={i} style={styles.ptRuleRow}>
              <MaterialCommunityIcons name={rule.icon as keyof typeof MaterialCommunityIcons.glyphMap} size={18} color="#FFD700" />
              <Text style={styles.ptRuleText}>{rule.text}</Text>
            </View>
          ))}

          {/* Payline badge */}
          <View style={styles.ptPaylineBadge}>
            <Text style={styles.ptPaylineNum}>10</Text>
            <Text style={styles.ptPaylineLabel}>FIXED PAYLINES</Text>
          </View>
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

/* ─── Symbol Cell ─── */
function GoldMineSymbol({
  symbol,
  active,
  spinning,
  rowIndex,
  colIndex,
}: {
  symbol: string;
  active: boolean;
  spinning: boolean;
  rowIndex: number;
  colIndex: number;
}) {
  const iconMap: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> =
    {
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
    <LinearGradient
      testID={`full-symbol-${rowIndex}-${colIndex}`}
      colors={active ? ["#FFF7C2", "#FFD700"] : ["#09103A", "#02051C"]}
      style={[
        styles.goldSymbolTile,
        active && styles.goldSymbolTileWin,
        spinning && styles.slotCellSpin,
      ]}
    >
      <MaterialCommunityIcons
        name={iconMap[symbol] || "diamond-stone"}
        size={33}
        color={active ? "#421B00" : colors[symbol] || "#FFD700"}
      />
    </LinearGradient>
  );
}

/* ─── Full Screen Slots Game ─── */
export default function FullScreenSlotGame({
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
      <LinearGradient
        colors={["#090315", "#210B2F", "#6B1F3B", "#100612"]}
        style={[
          styles.fullSlotScreen,
          {
            paddingTop: Math.max(insets.top + 8, 24),
            paddingBottom: Math.max(insets.bottom + 8, 14),
          },
        ]}
      >
        <View style={styles.mineGlowOne} />
        <View style={styles.mineGlowTwo} />

        {/* Top Bar */}
        <View style={styles.fullTopBar}>
          <Pressable
            testID="slot-back"
            onPress={onBack}
            style={styles.roundGlassButton}
          >
            <Ionicons name="chevron-back" size={24} color="#FFE9A3" />
          </Pressable>
          <View style={styles.fullWalletStrip}>
            <View style={styles.fullWalletPill}>
              <Ionicons name="ellipse" size={13} color="#FFD700" />
              <Text testID="full-wallet-gc" style={styles.fullWalletText}>
                {wallet.gold_coins.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </Text>
            </View>
            <View style={styles.fullWalletPill}>
              <Ionicons name="diamond" size={15} color="#00E5FF" />
              <Text testID="full-wallet-sc" style={styles.fullWalletText}>
                {wallet.sweeps_coins.toFixed(2)}
              </Text>
            </View>
          </View>
          <Pressable
            testID="slot-info"
            onPress={() => setShowInfo(true)}
            style={styles.roundGlassButton}
          >
            <Ionicons name="information" size={22} color="#FFE9A3" />
          </Pressable>
        </View>

        {/* Promo Banner */}
        {promoVisible && (
          <View style={styles.promoBannerMine}>
            <MaterialCommunityIcons name="gift" size={22} color="#FFD700" />
            <View style={styles.promoTextWrap}>
              <Text style={styles.promoTitle}>Mountain Bonus Code</Text>
              <Text style={styles.promoCopy}>
                Daily drops can unlock Coins, Free Spins, and mine boosts.
              </Text>
            </View>
            <Pressable
              testID="promo-close"
              onPress={() => setPromoVisible(false)}
              hitSlop={12}
              style={styles.promoCloseButton}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        )}

        {/* Jackpot Ribbon */}
        <View style={styles.jackpotRibbonMine}>
          <JackpotTile
            label="GRAND"
            value={jackpotMeter.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            color="#AA1018"
          />
          <JackpotTile label="MAJOR" value="50,000" color="#034EA2" />
          <JackpotTile label="MINOR" value="10,000" color="#006B3F" />
        </View>

        {/* Hero Title Area */}
        <View style={styles.mineHeroArea}>
          <View style={styles.mountainPeakLeft} />
          <View style={styles.mountainPeakRight} />
          <LinearGradient
            colors={["#FFF4B8", "#D4AF37", "#7A3F08"]}
            style={styles.titleCoin}
          >
            <Text style={styles.titleCoinTop}>FLAT-MOUNTAIN</Text>
            <Text style={styles.titleCoinMain}>GOLD MINE</Text>
            <Text style={styles.titleCoinBottom}>FREE SPIN COMBO</Text>
          </LinearGradient>
        </View>

        {/* Bonus Banner */}
        {bonusActive && (
          <View style={styles.fullBonusBanner}>
            <MaterialCommunityIcons
              name="star-four-points"
              size={20}
              color="#08080A"
            />
            <Text style={styles.fullBonusText}>
              {freeSpinsRemaining} FREE SPINS • {bonusMultiplier}X WINS
            </Text>
          </View>
        )}

        {/* Reel Frame */}
        <View style={styles.ornateReelFrame}>
          <View style={styles.goldRailTop} />
          <View testID="full-reel-grid" style={styles.fullSlotGrid}>
            {slotGrid.map((row, rowIndex) => (
              <View key={`full-row-${rowIndex}`} style={styles.fullSlotGridRow}>
                {row.map((symbol, colIndex) => {
                  const active = winningLines.some(
                    (line) =>
                      colIndex < line.matches &&
                      line.pattern[colIndex] === rowIndex
                  );
                  return (
                    <GoldMineSymbol
                      key={`${rowIndex}-${colIndex}-${symbol}`}
                      symbol={symbol}
                      active={active}
                      spinning={spinning}
                      rowIndex={rowIndex}
                      colIndex={colIndex}
                    />
                  );
                })}
              </View>
            ))}
          </View>
          <View style={styles.reelMessagePlate}>
            <Text
              testID="full-reel-message"
              style={styles.reelMessageText}
            >
              {bonusActive ? "FREE SPIN ROUND" : message || "HAVE FUN!"}
            </Text>
          </View>
          <View style={styles.goldRailBottom} />
          {celebration && (
            <CelebrationOverlay
              celebration={celebration}
              scale={celebrateScale}
              opacity={celebrateOpacity}
            />
          )}
        </View>

        {/* Paytable Modal — full screen slide-up */}
        <PaytableModal visible={showInfo} onClose={() => setShowInfo(false)} />

        {/* Controls */}
        <View style={styles.fullControlsDeck}>
          <View style={styles.fullControlTopRow}>
            <Pressable
              testID="full-gc-switch"
              onPress={() => setCurrency("gc")}
              style={[
                styles.fullCoinToggle,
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
              testID="full-sc-switch"
              onPress={() => setCurrency("sc")}
              style={[
                styles.fullCoinToggle,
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

          <View style={styles.playLevelPanel}>
            <View style={styles.balancePanelMini}>
              <Text style={styles.panelLabel}>BALANCE</Text>
              <Text testID="full-balance-value" style={styles.panelValue}>
                {currentBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </Text>
            </View>
            <Pressable
              testID="full-bet-minus"
              onPress={() =>
                setBet(
                  String(
                    Math.max(
                      currency === "gc" ? 1 : 0.1,
                      Number(bet) - (currency === "gc" ? 50 : 0.5)
                    )
                  )
                )
              }
              style={styles.levelButton}
            >
              <Text style={styles.levelButtonText}>−</Text>
            </Pressable>
            <View style={styles.playLevelCenter}>
              <Text style={styles.panelLabel}>PLAY LEVEL</Text>
              <TextInput
                testID="full-bet-input"
                value={bet}
                onChangeText={setBet}
                keyboardType="decimal-pad"
                style={styles.fullBetInput}
              />
            </View>
            <Pressable
              testID="full-bet-plus"
              onPress={() =>
                setBet(String(Number(bet) + (currency === "gc" ? 50 : 0.5)))
              }
              style={styles.levelButton}
            >
              <Text style={styles.levelButtonText}>+</Text>
            </Pressable>
            <View style={styles.winPanelMini}>
              <Text style={styles.panelLabel}>LINES</Text>
              <Text style={styles.panelValue}>10</Text>
            </View>
          </View>

          <View style={styles.spinControlRow}>
            <Pressable
              testID="full-auto"
              onPress={toggleAutoSpin}
              style={[
                styles.sideSpinButton,
                autoSpin && styles.sideSpinButtonActive,
              ]}
            >
              <MaterialCommunityIcons
                name="autorenew"
                size={32}
                color={autoSpin ? "#08080A" : "#FFFFFF"}
              />
              <Text
                style={[
                  styles.sideSpinLabel,
                  autoSpin && styles.sideSpinLabelActive,
                ]}
              >
                AUTO
              </Text>
            </Pressable>
            <Pressable
              testID="spin-button"
              disabled={spinning}
              onPress={spin}
              style={({ pressed }) => [
                styles.giantSpinButton,
                pressed && { opacity: 0.88 },
                spinning && { opacity: 0.6 },
              ]}
            >
              <LinearGradient
                colors={["#1A2646", "#050914"]}
                style={styles.giantSpinInner}
              >
                <MaterialCommunityIcons
                  name={spinning ? "timer-sand" : "refresh"}
                  size={58}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </Pressable>
            <Pressable
              testID="full-fast"
              onPress={toggleTurboMode}
              style={[
                styles.sideSpinButton,
                turboMode && styles.sideSpinButtonActiveBlue,
              ]}
            >
              <MaterialCommunityIcons
                name="fast-forward"
                size={34}
                color={turboMode ? "#08080A" : "#FFFFFF"}
              />
              <Text
                style={[
                  styles.sideSpinLabel,
                  turboMode && styles.sideSpinLabelActive,
                ]}
              >
                FAST
              </Text>
            </Pressable>
          </View>

          <Text style={styles.fullFooterTicker}>
            Gold Mine Royale •{" "}
            {bonusActive
              ? "Bonus round active"
              : "3+ CROWN scatters unlock Free Spins"}
          </Text>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fullSlotSafe: { flex: 1, backgroundColor: "#090315" },
  fullSlotScreen: { flex: 1, paddingHorizontal: 10, overflow: "hidden" },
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
  titleCoin: { width: 230, minHeight: 84, borderRadius: 48, borderWidth: 4, borderColor: "#FFECA6", alignItems: "center", justifyContent: "center" },
  titleCoinTop: { color: "#5A2600", fontSize: 11, fontWeight: "900", letterSpacing: 1.8 },
  titleCoinMain: { color: "#5A2600", fontSize: 25, fontWeight: "900", letterSpacing: 1.2, textAlign: "center" },
  titleCoinBottom: { color: "#006B73", fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  fullBonusBanner: { minHeight: 36, borderRadius: 999, backgroundColor: "#FFD700", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 5, borderWidth: 2, borderColor: "#FFF7C2" },
  fullBonusText: { color: "#08080A", fontSize: 12, fontWeight: "900", letterSpacing: 1.1 },
  ornateReelFrame: { borderRadius: 16, backgroundColor: "#031048", borderWidth: 3, borderColor: "#FFD700", paddingHorizontal: 5, paddingVertical: 5, zIndex: 5 },
  goldRailTop: { height: 10, borderRadius: 10, backgroundColor: "#D4AF37", marginBottom: 4 },
  goldRailBottom: { height: 10, borderRadius: 10, backgroundColor: "#D4AF37", marginTop: 4 },
  fullSlotGrid: { backgroundColor: "#020935", borderLeftWidth: 2, borderRightWidth: 2, borderColor: "#B8860B" },
  fullSlotGridRow: { flexDirection: "row", minHeight: 72 },
  goldSymbolTile: { flex: 1, minHeight: 68, marginHorizontal: 2, marginVertical: 2, borderRadius: 8, borderWidth: 1.5, borderColor: "#B8860B", alignItems: "center", justifyContent: "center" },
  goldSymbolTileWin: { borderColor: "#FFFFFF", transform: [{ scale: 1.03 }] },
  slotCellSpin: { opacity: 0.82 },
  reelMessagePlate: { minHeight: 36, marginTop: 4, borderRadius: 12, backgroundColor: "#571174", borderWidth: 2, borderColor: "#D4AF37", alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  reelMessageText: { color: "#FFEAA0", fontWeight: "900", textAlign: "center", fontSize: 13, letterSpacing: 0.6 },
  slotInfoOverlay: { position: "absolute", left: 14, right: 14, top: 54, zIndex: 30, alignItems: "center" },
  slotInfoCard: { width: "100%", borderRadius: 20, backgroundColor: "rgba(8,8,20,0.96)", borderWidth: 2, borderColor: "#FFD700", padding: 16 },
  slotInfoHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  slotInfoTitle: { color: "#FFD700", fontWeight: "900", fontSize: 20 },
  slotInfoText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 22 },
  fullControlsDeck: { flex: 1, justifyContent: "flex-end", paddingTop: 8, zIndex: 10 },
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
  sideSpinButton: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#101B35", borderWidth: 2, borderColor: "rgba(255,255,255,0.48)", alignItems: "center", justifyContent: "center" },
  sideSpinButtonActive: { backgroundColor: "#FFD700", borderColor: "#FFF7C2" },
  sideSpinButtonActiveBlue: { backgroundColor: "#00E5FF", borderColor: "#FFFFFF" },
  sideSpinLabel: { color: "#FFFFFF", fontSize: 8, fontWeight: "900", marginTop: -2, letterSpacing: 0.5 },
  sideSpinLabelActive: { color: "#08080A" },
  giantSpinButton: { width: 92, height: 92, borderRadius: 46, alignItems: "center", justifyContent: "center" },
  giantSpinInner: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  fullFooterTicker: { color: "#7CFFFA", textAlign: "center", fontSize: 12, fontWeight: "900", letterSpacing: 0.6, marginBottom: 2 },
  // ─── Paytable Modal ───
  ptContainer: { flex: 1 },
  ptHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2 },
  ptTitle: { flex: 2, color: "#FFD700", fontSize: 20, fontWeight: "900", letterSpacing: 2.5, textAlign: "center" },
  ptClose: { flex: 1, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(8,8,10,0.72)", borderWidth: 1, borderColor: "rgba(255,215,0,0.38)", alignItems: "center", justifyContent: "center", alignSelf: "flex-end" },
  ptSubtitle: { color: "#A78BFA", fontSize: 12, fontWeight: "900", letterSpacing: 1.5, textAlign: "center", marginBottom: 12 },
  ptScroll: { paddingHorizontal: 14, paddingBottom: 48 },
  ptColHeader: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1.5, borderBottomColor: "#D4AF37", marginBottom: 2 },
  ptColLabel: { color: "#FFD700", fontSize: 11, fontWeight: "900", letterSpacing: 1.2, textAlign: "center" },
  ptSymbolCol: { flex: 2.6, flexDirection: "row", alignItems: "center", gap: 7 },
  ptMultiCol: { flex: 1, alignItems: "center" },
  ptMultiColBig: { flex: 1.2, alignItems: "center" },
  ptRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, borderRadius: 8, paddingHorizontal: 4, marginVertical: 1 },
  ptRowEven: { backgroundColor: "rgba(255,255,255,0.03)" },
  ptRowOdd: { backgroundColor: "rgba(255,215,0,0.04)" },
  ptIconBadge: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  ptSymbolName: { fontSize: 10, fontWeight: "900", letterSpacing: 0.4 },
  ptMultiVal: { color: "#E0E0E0", fontSize: 13, fontWeight: "700", textAlign: "center" },
  ptMultiValBig: { color: "#FFD700", fontSize: 16, fontWeight: "900" },
  ptSectionTitle: { color: "#FFD700", fontSize: 12, fontWeight: "900", letterSpacing: 1.8, marginTop: 20, marginBottom: 10, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: "rgba(255,215,0,0.28)" },
  ptSpecialCard: { borderRadius: 12, backgroundColor: "rgba(255,215,0,0.05)", borderWidth: 1, borderColor: "rgba(255,215,0,0.18)", padding: 12, marginBottom: 8 },
  ptSpecialRow: { flexDirection: "row", alignItems: "flex-start" },
  ptSpecialText: { flex: 1, marginLeft: 10 },
  ptSpecialLabel: { color: "#FFFFFF", fontSize: 13, fontWeight: "900", marginBottom: 4 },
  ptSpecialBody: { color: "#C7CAD8", fontSize: 12, lineHeight: 18 },
  ptRuleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 7, backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 8, padding: 10 },
  ptRuleText: { color: "#E0E0E0", fontSize: 12, fontWeight: "600", flex: 1, lineHeight: 18 },
  ptPaylineBadge: { marginTop: 20, alignSelf: "center", borderRadius: 18, backgroundColor: "#D4AF37", paddingHorizontal: 32, paddingVertical: 12, alignItems: "center" },
  ptPaylineNum: { color: "#08080A", fontSize: 38, fontWeight: "900", lineHeight: 42 },
  ptPaylineLabel: { color: "#08080A", fontSize: 11, fontWeight: "900", letterSpacing: 1.5 },
  // ─── Legacy (kept for safety) ───
  slotInfoOverlay: { position: "absolute", left: 14, right: 14, top: 54, zIndex: 30, alignItems: "center" },
  slotInfoCard: { width: "100%", borderRadius: 20, backgroundColor: "rgba(8,8,20,0.96)", borderWidth: 2, borderColor: "#FFD700", padding: 16 },
  slotInfoHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  slotInfoTitle: { color: "#FFD700", fontWeight: "900", fontSize: 20 },
  slotInfoText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 22 },
});
