import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, Pressable, Linking } from "react-native";

const SUPPORT_EMAIL = "flatmountaincasino@gmail.com";

export default function AboutPage() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Flat-Mountain Casino</Text>
        <Text style={styles.subtitle}>Business Website</Text>

        <View style={styles.card}>
          <Text style={styles.heading}>Business Name</Text>
          <Text style={styles.body}>Flat-Mountain Casino</Text>

          <Text style={styles.heading}>Description</Text>
          <Text style={styles.body}>
            Flat-Mountain Casino is a social casino experience featuring multiple games, daily bonuses, and
            dual-currency play. Players can purchase Gold Coins for entertainment play and may receive Sweeps Coins
            for eligible sweepstakes-style gameplay.
          </Text>

          <Text style={styles.heading}>Customer Support</Text>
          <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
            <Text style={styles.link}>{SUPPORT_EMAIL}</Text>
          </Pressable>

          <Text style={styles.heading}>Refund & Dispute Policy</Text>
          <Text style={styles.body}>
            Virtual coin purchases are final. We do not offer refunds except where required by law. If you believe a
            charge was made in error, contact support immediately.
          </Text>

          <Text style={styles.heading}>Cancellation Policy</Text>
          <Text style={styles.body}>
            Digital items are delivered instantly and cannot be canceled after purchase.
          </Text>

          <Text style={styles.heading}>Legal Restrictions</Text>
          <Text style={styles.body}>
            Must be 18+ (or the legal age in your jurisdiction). Participation is void where prohibited. Sweeps
            eligibility may be restricted in certain states or regions.
          </Text>

          <Text style={styles.heading}>Promotions</Text>
          <Text style={styles.body}>
            Promotions and bonuses are subject to change and may be limited per account. Abuse may result in
            forfeiture.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0b0b12" },
  container: { padding: 24 },
  title: { color: "#FFD700", fontSize: 28, fontWeight: "800", marginBottom: 4 },
  subtitle: { color: "#D4D4D8", fontSize: 14, marginBottom: 16 },
  card: { backgroundColor: "#151523", borderRadius: 16, padding: 20, borderWidth: 1, borderColor: "#2F2F44" },
  heading: { color: "#FFD700", fontSize: 14, fontWeight: "700", marginTop: 14, marginBottom: 4 },
  body: { color: "#D4D4D8", fontSize: 13, lineHeight: 20 },
  link: { color: "#9AE6FF", fontSize: 13, fontWeight: "600" },
});