import React from "react";
import { View, Text, TextInput, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { AppScreen } from "../types";

export function CasinoInput(props: { label: string; value: string; onChangeText: (value: string) => void; secureTextEntry?: boolean; keyboardType?: "default" | "email-address"; autoCapitalize?: "none" | "sentences" }) {
  return (
    <View style={cStyles.inputWrap}>
      <Text style={cStyles.inputLabel}>{props.label}</Text>
      <TextInput
        testID={`${props.label.toLowerCase()}-input`}
        value={props.value}
        onChangeText={props.onChangeText}
        secureTextEntry={props.secureTextEntry}
        keyboardType={props.keyboardType || "default"}
        autoCapitalize={props.autoCapitalize || "sentences"}
        placeholderTextColor="#5B5B66"
        style={cStyles.input}
      />
    </View>
  );
}

export function WalletPill({ label, value, color, icon }: { label: string; value: string; color: string; icon: "ellipse" | "diamond" }) {
  return (
    <View style={cStyles.walletPill}>
      <Ionicons name={icon} size={16} color={color} />
      <View>
        <Text style={cStyles.walletLabel}>{label}</Text>
        <Text style={[cStyles.walletValue, { color }]}>{value}</Text>
      </View>
    </View>
  );
}

export function SectionTitle({ title }: { title: string }) {
  return <Text style={cStyles.sectionTitle}>{title}</Text>;
}

export function RuleItem({ title, body }: { title: string; body: string }) {
  return (
    <View style={cStyles.ruleCard}>
      <Text style={cStyles.ruleTitle}>{title}</Text>
      <Text style={cStyles.ruleBody}>{body}</Text>
    </View>
  );
}

export function AdminMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={cStyles.adminMetric}>
      <Text style={cStyles.walletLabel}>{label}</Text>
      <Text style={cStyles.adminMetricValue}>{value}</Text>
    </View>
  );
}

export function Tab({ id, active, icon, label, onPress }: { id: AppScreen; active: string; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: (id: AppScreen) => void }) {
  const selected = active === id;
  return (
    <Pressable testID={`tab-${id}`} onPress={() => onPress(id)} style={cStyles.tabButton}>
      <Ionicons name={icon} size={21} color={selected ? "#D4AF37" : "#777783"} />
      <Text style={[cStyles.tabText, selected && cStyles.tabActive]}>{label}</Text>
    </Pressable>
  );
}

export function PaylineSummary({ lines, currency }: { lines: { line: number; symbol: string; matches: number; win_amount: number }[]; currency: "gc" | "sc" }) {
  if (!lines.length) {
    return (
      <View style={cStyles.paylinePanel}>
        <Text style={cStyles.paylineTitle}>Paylines</Text>
        <Text style={cStyles.paylineCopy}>Match 3+ from the left on any active line. WILD substitutes for paying symbols.</Text>
      </View>
    );
  }
  return (
    <View style={cStyles.paylinePanel}>
      <Text style={cStyles.paylineTitle}>{lines.length} Winning Line{lines.length > 1 ? "s" : ""}</Text>
      {lines.slice(0, 3).map((line) => (
        <Text key={`${line.line}-${line.symbol}`} style={cStyles.paylineCopy}>Line {line.line}: {line.matches}x {line.symbol} pays {line.win_amount.toLocaleString()} {currency.toUpperCase()}</Text>
      ))}
    </View>
  );
}

import { Animated } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { Celebration } from "../types";

export function CelebrationOverlay({ celebration, scale, opacity }: { celebration: NonNullable<Celebration>; scale: Animated.Value; opacity: Animated.Value }) {
  const colors = celebration.type === "bonus" ? ["#00E5FF", "#D4AF37"] : celebration.type === "jackpot" ? ["#FF1744", "#D4AF37"] : ["#D4AF37", "#FFFFFF"];
  return (
    <Animated.View pointerEvents="none" style={[cStyles.celebrationOverlay, { opacity, transform: [{ scale }] }]}>
      <View style={cStyles.confettiRow}>
        {[0, 1, 2, 3, 4, 5].map((dot) => <View key={dot} style={[cStyles.confettiDot, { backgroundColor: colors[dot % 2] }]} />)}
      </View>
      <LinearGradient colors={["rgba(8,8,10,0.94)", "rgba(80,12,16,0.9)"]} style={cStyles.celebrationCard}>
        <Text style={cStyles.celebrationTitle}>{celebration.title}</Text>
        <Text style={cStyles.celebrationSubtitle}>{celebration.subtitle}</Text>
      </LinearGradient>
      <View style={cStyles.confettiRowBottom}>
        {[0, 1, 2, 3, 4, 5, 6].map((dot) => <View key={dot} style={[cStyles.confettiDotSmall, { backgroundColor: colors[(dot + 1) % 2] }]} />)}
      </View>
    </Animated.View>
  );
}

const cStyles = StyleSheet.create({
  inputWrap: { marginBottom: 14 },
  inputLabel: { color: "#A1A1AA", fontSize: 12, fontWeight: "900", letterSpacing: 2, marginBottom: 8 },
  input: { minHeight: 54, borderRadius: 16, backgroundColor: "#141419", borderWidth: 1, borderColor: "#27272A", color: "#FFFFFF", paddingHorizontal: 16, fontSize: 16 },
  walletPill: { flex: 1, minHeight: 62, borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", padding: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  walletLabel: { color: "#A1A1AA", fontSize: 11, fontWeight: "800" },
  walletValue: { fontSize: 16, fontWeight: "900", marginTop: 3 },
  sectionTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "900", marginBottom: 14 },
  ruleCard: { borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.18)", padding: 16, marginBottom: 12 },
  ruleTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  ruleBody: { color: "#A1A1AA", lineHeight: 22, marginTop: 8 },
  adminMetric: { width: "48%", minHeight: 78, borderRadius: 18, backgroundColor: "#141419", borderWidth: 1, borderColor: "rgba(212,175,55,0.2)", padding: 14, justifyContent: "center" },
  adminMetricValue: { color: "#D4AF37", fontSize: 22, fontWeight: "900", marginTop: 6 },
  tabButton: { minWidth: 58, minHeight: 58, alignItems: "center", justifyContent: "center", gap: 4 },
  tabText: { color: "#777783", fontSize: 11, fontWeight: "800" },
  tabActive: { color: "#D4AF37" },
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
});
