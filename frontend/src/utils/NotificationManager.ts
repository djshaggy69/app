import { Platform } from "react-native";
import Constants from "expo-constants";

let _notifications: any | null = null;
let _handlerSet = false;

function getNotifications() {
  if (Platform.OS === "web") return null;
  if (Constants.appOwnership === "expo") return null; // Expo Go does not support expo-notifications
  if (_notifications) return _notifications;
  try {
    _notifications = require("expo-notifications");
    return _notifications;
  } catch {
    return null;
  }
}

function ensureHandler() {
  const Notifications = getNotifications();
  if (!Notifications || _handlerSet) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    _handlerSet = true;
  } catch {}
}

let _permissionsRequested = false;

export async function requestNotificationPermissions(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;
  if (_permissionsRequested) return false;
  _permissionsRequested = true;
  try {
    ensureHandler();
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
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    ensureHandler();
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
