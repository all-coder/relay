import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { data, useApp } from '@/store/app';
let configured = false;
function configure() {
  if (configured) return;
  configured = true;
  // Foreground audio/haptics come from feedback.ts, avoiding duplicate or unwanted OS pulses.
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
}
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    configure();
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('relay-local-visual', { name: 'RELAY local alerts', importance: Notifications.AndroidImportance.HIGH, sound: null, enableVibrate: false });
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch { useApp.getState().notify('Notifications unavailable on this device.'); return false; }
}
export async function showLocalNotification(title: string, body: string): Promise<string | null> {
  if (!data().preferences.notifications) return null;
  try {
    configure();
    if (!(await Notifications.getPermissionsAsync()).granted) return null;
    return await Notifications.scheduleNotificationAsync({ content: { title, body, sound: false }, trigger: Platform.OS === 'android' ? { channelId: 'relay-local-visual' } : null });
  } catch { useApp.getState().notify('Local notification could not be shown.'); return null; }
}
export async function cancelNotification(id: string) { try { await Notifications.cancelScheduledNotificationAsync(id); } catch {} }
