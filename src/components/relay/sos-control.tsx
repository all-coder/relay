import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle } from 'lucide-react-native';
import { activateSOS } from '@/services/sos';
import { useApp } from '@/store/app';
import { Button, Card, Note, colors, mono, ui } from './ui';
export function SOSControl() {
  const [progress, setProgress] = useState(0); const [confirm, setConfirm] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const activated = useRef(false);
  function stop() { if (timer.current) clearInterval(timer.current); timer.current = undefined; setProgress(0); }
  async function activate() { if (activated.current) return; activated.current = true; stop(); try { await activateSOS(); router.push('/sos'); } catch (error) { useApp.getState().notify(String(error)); } finally { activated.current = false; } }
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  return <View style={{ gap: 8 }}><Pressable accessibilityRole="button" accessibilityLabel="SOS. Hold for two seconds, or use the confirmation button below." onPressIn={() => { if (activated.current) return; stop(); const began = Date.now(); timer.current = setInterval(() => { const next = Math.min(1, (Date.now() - began) / 2000); setProgress(next); if (next >= 1) void activate(); }, 40); }} onPressOut={stop} style={{ minHeight: 168, borderRadius: 8, borderWidth: 1, borderColor: colors.red, alignItems: 'center', justifyContent: 'center', backgroundColor: '#160606', overflow: 'hidden', gap: 4 }}>
    <AlertTriangle size={24} color={colors.red} /><Text style={{ color: colors.red, fontSize: 48, fontWeight: '800', letterSpacing: 5 }}>SOS</Text><Text style={{ color: colors.red, fontFamily: mono, fontSize: 11 }}>HOLD 2 SECONDS TO ACTIVATE</Text><View style={{ position: 'absolute', bottom: 0, left: 0, height: 5, width: `${progress * 100}%`, backgroundColor: colors.red }} />
  </Pressable><Button label="Activate SOS with confirmation" onPress={() => setConfirm(true)} />{confirm && <Card><Text style={ui.text}>Activate a local distress signal?</Text><Note>Mock networking only. No emergency service will be contacted.</Note><Button label="Confirm activation" tone="danger" onPress={activate} /><Button label="Go back" onPress={() => setConfirm(false)} /></Card>}</View>;
}
