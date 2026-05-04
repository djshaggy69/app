import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";

export default function PrivacyPage() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Privacy Policy</Text>
        <Text style={styles.subtitle}>Flat-Mountain Casino</Text>

        <View style={styles.card}>
          <Text style={styles.body}>
            We respect your privacy. We only collect information required to provide gameplay, wallet, and purchase
            features.
          </Text>
          <Text style={styles.heading}>Information Collected</Text>
          <Text style={styles.body}>• Account data (email, authentication tokens)</Text>
          <Text style={styles.body}>• Wallet and transaction history</Text>
          <Text style={styles.body}>• Gameplay analytics to improve fairness and performance</Text>
          <Text style={styles.body}>• Payment processing data handled securely by Stripe</Text>

          <Text style={styles.heading}>Data Use</Text>
          <Text style={styles.body}>
            We do not sell your personal data. Data is used only to provide and improve the service.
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