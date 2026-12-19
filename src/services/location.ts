import * as Location from 'expo-location';
import { data, demoEnabled } from '@/store/app';
import type { LocationData } from '@/types/models';
let lastFix: LocationData | null = null;
let status = 'Not requested';
let subscription: Location.LocationSubscription | undefined;
let trackingGeneration = 0;
function convert(value: Location.LocationObject): LocationData {
  return { latitude: value.coords.latitude, longitude: value.coords.longitude, altitude: value.coords.altitude ?? undefined, accuracy: value.coords.accuracy ?? undefined, timestamp: value.timestamp };
}
export async function requestLocationPermission(): Promise<boolean> {
  try { const result = await Location.requestForegroundPermissionsAsync(); status = result.granted ? 'Permission granted' : 'Permission denied'; return result.granted; }
  catch { status = 'Location unsupported'; return false; }
}
export function getLocationStatus() { return status; }
export async function getLastKnownLocation(): Promise<LocationData | null> {
  if (!data().preferences.shareLocation) return null;
  if (lastFix) return lastFix;
  try { const value = await Location.getLastKnownPositionAsync(); return value ? convert(value) : null; } catch { return null; }
}
export async function getCurrentLocation(): Promise<LocationData | null> {
  if (!data().preferences.shareLocation) { status = 'Location sharing is off'; return null; }
  if (demoEnabled) {
    const coordinates = data().landmarks[0]?.coordinates;
    lastFix = coordinates ? { ...coordinates, timestamp: Date.now(), simulated: true } : null;
    status = lastFix ? 'Simulated location' : 'No demo position'; return lastFix;
  }
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let noFixReason = 'No fix within 6 seconds';
  try {
    const fix = (async () => {
      if (!(await Location.getForegroundPermissionsAsync()).granted) { noFixReason = 'Location permission required'; return null; }
      if (!data().preferences.shareLocation) return null;
      return convert(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    })();
    lastFix = await Promise.race([fix, new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 6000); })]);
    if (!data().preferences.shareLocation) { lastFix = null; status = 'Location sharing is off'; return null; }
    status = lastFix ? 'Location available' : noFixReason; return lastFix;
  } catch { status = 'Location unavailable'; return null; }
  finally { if (timeout) clearTimeout(timeout); }
}
export async function startLocationTracking(callback: (point: LocationData) => void): Promise<void> {
  stopLocationTracking(); const generation = trackingGeneration;
  if (!data().preferences.shareLocation) { status = 'Location sharing is off'; return; }
  if (demoEnabled) { const point = await getCurrentLocation(); if (point && generation === trackingGeneration) callback(point); return; }
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) { status = 'Permission required'; return; }
    if (generation !== trackingGeneration || !data().preferences.shareLocation) return;
    const value = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: data().preferences.lowPower ? 15000 : 5000, distanceInterval: 10 }, point => {
      if (generation !== trackingGeneration || !data().preferences.shareLocation) return;
      lastFix = convert(point); status = 'Tracking in foreground'; callback(lastFix);
    }, () => { status = 'GPS tracking unavailable'; });
    if (generation !== trackingGeneration) value.remove(); else subscription = value;
  } catch { status = 'Tracking unavailable'; }
}
export function stopLocationTracking() { trackingGeneration++; if (subscription) { subscription.remove(); status = 'Tracking paused'; } subscription = undefined; }
