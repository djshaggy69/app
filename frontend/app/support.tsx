import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, Pressable, Linking } from "react-native";

const SUPPORT_EMAIL = "flatmountaincasino@gmail.com";

export default function SupportPage() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Support</Text>
        <Text style={styles.subtitle}>Flat-Mountain Casino</Text>

        <View style={styles.card}>
          <Text style={styles.body}>Need help with purchases, gameplay, or account access? We’re here to help.</Text>
          <Text style={styles.heading}>Contact</Text>
          <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
            <Text style={styles.link}>{SUPPORT_EMAIL}</Text>
          </Pressable>
          <Text style={styles.body}>Please include your account email, device type, and issue details for faster assistance.</Text>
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
  body: { color: "#D4D4D8", fontSize: 13, lineHeight: 20, marginBottom: 8 },
  link: { color: "#9AE6FF", fontSize: 13, fontWeight: "600" },
});