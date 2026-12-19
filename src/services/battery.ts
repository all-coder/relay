import { Platform } from 'react-native';
import * as Battery from 'expo-battery';
export async function getBatteryLevel(): Promise<number | null> {
  if (Platform.OS === 'web') return null;
  try { const level = await Battery.getBatteryLevelAsync(); return level >= 0 ? Math.round(level * 100) : null; } catch { return null; }
}
export async function isLowPowerMode(): Promise<boolean | null> { if (Platform.OS === 'web') return null; try { return await Battery.isLowPowerModeEnabledAsync(); } catch { return null; } }
export function subscribeToBatteryUpdates(callback: (level: number | null) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  try { const subscription = Battery.addBatteryLevelListener(event => callback(event.batteryLevel < 0 ? null : Math.round(event.batteryLevel * 100))); return () => subscription.remove(); } catch { return () => {}; }
}
