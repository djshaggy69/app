import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";

export default function TermsPage() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Terms of Service</Text>
        <Text style={styles.subtitle}>Flat-Mountain Casino</Text>

        <View style={styles.card}>
          <Text style={styles.body}>
            By using this application, you agree to follow all applicable laws and the game rules displayed in-app.
          </Text>

          <Text style={styles.heading}>Virtual Currencies</Text>
          <Text style={styles.body}>• All virtual currencies have no cash value unless explicitly eligible for redemption.</Text>
          <Text style={styles.body}>• Players must meet eligibility requirements for sweeps redemption.</Text>

          <Text style={styles.heading}>Refund & Dispute Policy</Text>
          <Text style={styles.body}>
            Virtual coin purchases are final. We do not provide refunds except where required by law. If you believe a
            charge was made in error, contact support immediately.
          </Text>

          <Text style={styles.heading}>Cancellation Policy</Text>
          <Text style={styles.body}>Digital items are delivered instantly and cannot be canceled after purchase.</Text>

          <Text style={styles.heading}>Legal Restrictions</Text>
          <Text style={styles.body}>
            Must be 18+ (or the legal age in your jurisdiction). Participation is void where prohibited. Sweeps
            eligibility may be restricted in certain states or regions.
          </Text>

          <Text style={styles.heading}>Promotions</Text>
          <Text style={styles.body}>
            Promotions and bonuses are subject to change, may be limited per account, and are void where prohibited.
            Abuse of promotions may result in forfeiture.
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
  body: { color: "#D4D4D8", fontSize: 13, lineHeight: 20, marginBottom: 6 },
});