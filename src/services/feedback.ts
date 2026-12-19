import { createAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Vibration } from 'react-native';
import { data, useApp } from '@/store/app';
let player: ReturnType<typeof createAudioPlayer> | undefined;
let beacon: ReturnType<typeof setInterval> | undefined;
let proximity: ReturnType<typeof setInterval> | undefined;
let audioEnabled = false;
let vibrationEnabled = false;
let audioGeneration = 0;
export function signalCategory(rssi: number | null) { return rssi === null ? 'Signal lost' : rssi >= -50 ? 'Very strong' : rssi >= -65 ? 'Strong' : rssi >= -80 ? 'Moderate' : 'Weak'; }
export function cadence(rssi: number) { return rssi >= -50 ? 300 : rssi >= -65 ? 500 : rssi >= -80 ? 900 : 1500; }
export async function playConfirmationSound() {
  if (!data().preferences.sound) return;
  const generation = audioGeneration;
  try {
    player ??= createAudioPlayer(require('../../assets/audio/pulse.wav'));
    const current = player;
    if (current.isLoaded) await current.seekTo(0);
    if (generation === audioGeneration && data().preferences.sound) current.play();
  } catch { useApp.getState().notify('Audio unavailable or blocked. Visual feedback remains available.'); }
}
export const playWarningSound = playConfirmationSound;
export function vibrateConfirmation() {
  if (data().preferences.vibration) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { try { Vibration.vibrate(60); } catch {} });
}
export function vibrateWarning() {
  if (data().preferences.vibration) { try { Vibration.vibrate([0, 120, 100, 120]); } catch {} }
}
export function vibrateEmergency() {
  if (data().preferences.vibration) { try { Vibration.vibrate([0, 250, 150, 250, 150, 400]); } catch {} }
}
export function incomingFeedback(kind: 'sos' | 'hazard') { if (kind === 'sos') vibrateEmergency(); else vibrateWarning(); void playWarningSound(); }
export function startSOSBeacon() { stopSOSBeacon(); void playConfirmationSound(); beacon = setInterval(() => { void playConfirmationSound(); }, 2500); }
export function stopSOSBeacon() { audioGeneration++; if (beacon) clearInterval(beacon); beacon = undefined; try { player?.pause(); } catch {} }
export function startProximityBeeping(rssi: number | null, sound: boolean, vibration: boolean) {
  stopProximityBeeping(); audioEnabled = sound; vibrationEnabled = vibration;
  if (rssi === null) return;
  const pulse = () => {
    if (audioEnabled) void playConfirmationSound();
    if (vibrationEnabled && data().preferences.vibration) { try { Vibration.vibrate(50); } catch {} }
  };
  pulse(); proximity = setInterval(pulse, cadence(rssi));
}
export const updateProximityBeeping = startProximityBeeping;
export function stopProximityBeeping() { audioGeneration++; if (proximity) clearInterval(proximity); proximity = undefined; try { player?.pause(); Vibration.cancel(); } catch {} }
export const stopProximityVibration = stopProximityBeeping;
export function stopAllVibrations() { try { Vibration.cancel(); } catch {} }
export function stopAllAudio() { stopSOSBeacon(); stopProximityBeeping(); try { player?.remove(); } catch {} player = undefined; }
