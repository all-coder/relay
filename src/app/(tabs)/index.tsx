import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Settings, Cross, Droplets, Route, ScanLine, Radio, type LucideIcon } from 'lucide-react-native';
import { useApp, demoEnabled } from '@/store/app';
import { useMesh } from '@/mesh';
import { getBatteryLevel, subscribeToBatteryUpdates } from '@/services/battery';
import { Button, Card, Empty, Label, Note, RecordCard, Screen, colors, mono, ui, age } from '@/components/relay/ui';
import { SOSControl } from '@/components/relay/sos-control';
const actions: { label: string; hint: string; route: Href; icon: LucideIcon }[] = [
  { label: 'Medical Aid', hint: 'SUPPLIES & CARE', route: '/medical', icon: Cross }, { label: 'Food & Water', hint: 'ESSENTIAL SUPPLIES', route: '/food', icon: Droplets },
  { label: 'Explore Path', hint: 'ROUTE OBSERVATIONS', route: '/explore', icon: Route }, { label: 'Find People', hint: 'PARTICIPATING DEVICES', route: '/people', icon: ScanLine },
];
export default function Home() {
  const data = useApp(s => s.data)!; const status = useMesh(s => s.status);
  const [battery, setBattery] = useState<number | null>(null);
  useEffect(() => { let mounted = true; void getBatteryLevel().then(level => { if (mounted) setBattery(level); }); const off = subscribeToBatteryUpdates(setBattery); return () => { mounted = false; off(); }; }, []);
  const neighbourhood = data.neighbourhoods.find(n => n.id === data.identity.neighbourhoodId)?.name ?? data.identity.neighbourhoodId;
  const alerts = data.records.filter(r => ['request','sos','hazard'].includes(r.kind) && ['high','critical'].includes(r.urgency) && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status)).sort((a,b) => Number(b.kind === 'sos') - Number(a.kind === 'sos') || b.updatedAt - a.updatedAt).slice(0, 3);
  return <Screen title="RELAY" eyebrow="OFFLINE RESPONSE SYSTEM" action={<Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Settings size={22} color={colors.text} /></Pressable>}>
    <View><Text style={ui.text}>{neighbourhood || 'Set your neighbourhood'}</Text><Text style={[ui.label, { letterSpacing: .5 }]}>{data.identity.alias} / {data.identity.id.slice(0, 8).toUpperCase()}</Text></View>
    <Card><View style={ui.between}><View style={ui.row}><Radio color={status?.connected ? colors.green : colors.amber} size={16} /><Label>{status?.connected ? 'MESH ACTIVE' : 'OFFLINE / QUEUED'}</Label></View><Note>{battery === null ? 'Battery —' : `${battery}%`}</Note></View><View style={ui.between}><Note>{data.peers.filter(p => p.direct && p.available && status?.connected).length.toString().padStart(2,'0')} direct peers</Note><Note>{status?.lastSync ? `Sync ${age(status.lastSync)}` : 'No sync yet'}</Note></View><Label>{status?.mode === 'mock' ? `SIMULATED NETWORK${demoEnabled ? ' · DEMO DATA' : ''}` : status?.mode === 'websocket' ? status.reason ?? 'WEBSOCKET NODE · SIMULATED HOPS' : 'INITIALIZING'}</Label></Card>
    <SOSControl />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{actions.map(({ label, hint, route, icon: Icon }) => <Pressable key={label} accessibilityRole="button" onPress={() => router.push(route)} style={({ pressed }) => [{ width: '48%', flexGrow: 1, minHeight: 132, padding: 16, gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, opacity: pressed ? .6 : 1 }]}><Icon size={24} color={colors.text} /><Text style={[ui.text, { fontWeight: '600' }]}>{label}</Text><Text style={{ fontFamily: mono, color: colors.muted, fontSize: 9, letterSpacing: .5 }}>{hint}</Text></Pressable>)}</View>
    <View style={ui.row}><View style={{ flex: 1 }}><Button label="Shelter" onPress={() => router.push('/shelter')} /></View><View style={{ flex: 1 }}><Button label="Report hazard" onPress={() => router.push('/hazard')} /></View></View>
    <View style={ui.between}><Label>PRIORITY ALERTS</Label><Button label="View all" onPress={() => router.push('/activity')} /></View>
    {alerts.map(record => <RecordCard key={record.id} record={record} />)}{!alerts.length && <Empty text="No priority community alerts stored on this device." />}
    <Note>Local coordination. Conditions and community reports may change.</Note>
  </Screen>;
}
