import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra as { EXPO_PUBLIC_BACKEND_URL?: string } | undefined;
export const BACKEND_URL = extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || "";
export const API_URL = `${BACKEND_URL}/api`;
export const TOKEN_KEY = "flat_mountain_session_token";
export const SLOT_POOL = ["SEVEN", "WILD", "CROWN", "DIAMOND", "BAR", "BELL", "CHERRY", "HORSESHOE"];
export const INITIAL_GRID = [
  ["CROWN", "BAR", "DIAMOND", "BELL", "CHERRY"],
  ["SEVEN", "WILD", "CROWN", "DIAMOND", "BAR"],
  ["HORSESHOE", "CHERRY", "BELL", "BAR", "SEVEN"],
];
