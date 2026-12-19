import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DarkTheme, Stack, ThemeProvider, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { hydrate, useApp } from '@/store/app';
import { selectTransport, shutdownMesh } from '@/mesh';
import { startSOSBeacon, stopAllAudio, stopAllVibrations, stopSOSBeacon } from '@/services/feedback';
import { stopLocationTracking } from '@/services/location';
import { stopSearch } from '@/services/people';
import { expireRequests } from '@/services/coordination';
import { colors, ui } from '@/theme/tokens';
import '@/global.css';

function Shell() {
  const data = useApp(s => s.data)!;
  const error = useApp(s => s.storageError); const notice = useApp(s => s.notice);
  const segments = useSegments();
  const [foreground, setForeground] = useState(true);
  const active = data.records.find(r => r.kind === 'sos' && r.ownerId === data.identity.id && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status));
  useEffect(() => { if (!data.identity.onboarded && segments[0] !== 'onboarding') router.replace('/onboarding'); }, [data.identity.onboarded, segments]);
  useEffect(() => { void selectTransport().catch(error => useApp.getState().notify(String(error))); }, [data.preferences.transport, data.preferences.relayEndpoint]);
  useEffect(() => () => { void shutdownMesh(); }, []);
  useEffect(() => {
    const suspend = () => { stopAllAudio(); stopAllVibrations(); stopLocationTracking(); void stopSearch(); };
    const subscription = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state !== 'active') suspend(); });
    const visibility = () => { const visible = typeof document === 'undefined' || !document.hidden; setForeground(visible); if (!visible) suspend(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
    return () => { subscription.remove(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility); suspend(); };
  }, []);
  useEffect(() => {
    if (foreground && active && !active.beaconMuted && data.preferences.sound) startSOSBeacon(); else stopSOSBeacon();
    return stopSOSBeacon;
  }, [foreground, active?.id, active?.beaconMuted, data.preferences.sound]);
  useEffect(() => { if (!data.preferences.shareLocation) stopLocationTracking(); }, [data.preferences.shareLocation]);
  useEffect(() => { if (!data.preferences.vibration) stopAllVibrations(); }, [data.preferences.vibration]);
  useEffect(() => {
    const expire = () => { void expireRequests().catch(error => useApp.getState().notify(String(error))); };
    expire(); const timer = setInterval(expire, 60000); return () => clearInterval(timer);
  }, []);
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    {error && <View style={{ padding: 12, borderBottomColor: colors.red, borderBottomWidth: 1 }}><Text accessibilityRole="alert" style={[ui.muted, { color: colors.red }]}>STORAGE ERROR · {error} · Changes may not survive restart.</Text></View>}
    {notice && <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notice" onPress={() => useApp.getState().notify(null)} style={{ minHeight: 48, justifyContent: 'center', padding: 12, backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }}><Text accessibilityLiveRegion="polite" style={ui.muted}>{notice} · Dismiss</Text></Pressable>}
    {active && <Pressable accessibilityRole="button" accessibilityLabel="Open active SOS" onPress={() => router.push('/sos')} style={{ minHeight: 48, justifyContent: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.red }}><Text style={[ui.label, { color: colors.red }]}>● YOUR SOS IS ACTIVE · OPEN CONTROLS →</Text></Pressable>}
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'none' }} />
  </SafeAreaView>;
}
export default function RootLayout() {
  const ready = useApp(s => s.ready);
  useEffect(() => { void hydrate(); }, []);
  return <SafeAreaProvider><ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, border: colors.border, primary: colors.text, text: colors.text } }}><StatusBar style="light" /><View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center' }}><View style={{ flex: 1, width: '100%', maxWidth: 480 }}>{ready ? <Shell /> : <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><Text style={ui.title}>RELAY</Text><Text style={ui.label}>RESTORING LOCAL DATA…</Text></View>}</View></View></ThemeProvider></SafeAreaProvider>;
}
