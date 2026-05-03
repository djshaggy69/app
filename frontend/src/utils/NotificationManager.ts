import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// Show notifications as banners even when app is foregrounded
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let _permissionsRequested = false;

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  if (_permissionsRequested) return false;
  _permissionsRequested = true;
  try {
    // Android 13+ requires an explicit channel
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("casino-purchases", {
        name: "Purchase Confirmations",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FFD700",
        sound: true,
      });
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === "granted") return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted";
  } catch {
    return false;
  }
}

export async function sendPurchaseNotification(
  packageName: string,
  goldCoins: number
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "🎰 Purchase Confirmed!",
        body: `${goldCoins.toLocaleString()} GC from "${packageName}" added to your wallet!`,
        sound: true,
        data: { type: "purchase_confirmed", goldCoins, packageName },
      },
      trigger: null, // fire immediately
    });
  } catch {}
}
