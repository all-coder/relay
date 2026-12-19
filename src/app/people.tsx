import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { data as currentData, demoEnabled, useApp } from '@/store/app';
import { mockTransport, useMesh } from '@/mesh';
import { startSearch, stopSearch } from '@/services/people';
import { signalCategory, startProximityBeeping, stopProximityBeeping } from '@/services/feedback';
import { Button, Card, Choices, Empty, Label, Note, Screen, colors, ui, age } from '@/components/relay/ui';
export default function PeopleScreen() {
  const data = useApp(s => s.data)!; const signal = useMesh(s => s.signal); const network = useMesh(s => s.status);
  const [target, setTarget] = useState(data.peers.find(p => p.direct && p.available)?.id ?? ''); const [searching, setSearching] = useState(false);
  const [sound, setSound] = useState(data.preferences.sound); const [vibration, setVibration] = useState(data.preferences.vibration);
  const [now, setNow] = useState(Date.now()); const [smooth, setSmooth] = useState<number | null>(null); const [trend, setTrend] = useState('Waiting for signal'); const previous = useRef<number | null>(null);
  const peer = data.peers.find(p => p.id === target);
  useFocusEffect(useCallback(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(timer); setSearching(false); void stopSearch(); }; }, []));
  const rssi = searching && network?.connected && signal?.peerId === target && signal.direct && now - signal.at < 3000 ? signal.rssi : null;
  useEffect(() => {
    if (rssi === null) { setSmooth(null); previous.current = null; setTrend('Signal unavailable'); return; }
    const value = previous.current === null ? rssi : Math.round(previous.current * .6 + rssi * .4);
    setTrend(previous.current === null ? 'First observation' : value > previous.current + 1 ? 'Signal strengthening' : value < previous.current - 1 ? 'Signal weakening' : 'Signal steady');
    previous.current = value; setSmooth(value);
  }, [rssi, signal?.at]);
  useEffect(() => { if (searching) startProximityBeeping(smooth, sound, vibration); return stopProximityBeeping; }, [searching, smooth, sound, vibration, data.preferences.sound, data.preferences.vibration]);
  async function stop() { setSearching(false); previous.current = null; setSmooth(null); await stopSearch(); }
  return <Screen title="Find People" eyebrow="PARTICIPATING DEVICES ONLY" back>
    {!data.peers.length ? <Empty text="No participating devices known. Seed demo data to use simulated discovery." /> : <>
      <Choices values={data.peers.map(p => ({ value: p.id, label: `${p.alias}${p.direct ? '' : ' · indirect'}` }))} selected={target} onSelect={id => { void stop().then(() => setTarget(id)); }} />
      {peer && <Card><Label>{peer.alias.toUpperCase()}</Label><Note>{peer.direct ? 'Direct device' : 'Indirect observation: no proximity signal'} · {peer.available ? 'Available in simulation' : 'Unavailable'}</Note>{peer.location ? <Note>{peer.location.simulated ? 'SIMULATED SHARED POSITION' : 'SHARED GPS'}{'\n'}{peer.location.latitude.toFixed(5)}, {peer.location.longitude.toFixed(5)}{'\n'}{age(peer.location.timestamp)} · Accuracy {peer.location.accuracy ?? 'unknown'} m</Note> : <Note>No shared location.</Note>}</Card>}
      <View style={{ alignItems: 'center' }}><Svg width={240} height={200} viewBox="0 0 240 200">{[35,65,90].map((radius, i) => <Circle key={radius} cx={120} cy={100} r={radius} fill="none" stroke={smooth !== null && smooth > -90 + i * 17 ? colors.text : colors.border} strokeWidth={1.5} />)}<SvgText x={120} y={104} fill={colors.text} fontSize={13} textAnchor="middle">{smooth === null ? '—' : `${smooth} dBm`}</SvgText></Svg></View>
      <Card><Label>{network?.mode === 'mock' ? 'SIMULATED RSSI' : 'DIRECT SIGNAL'}</Label><Text accessibilityLiveRegion="polite" style={ui.title}>{searching ? signalCategory(smooth) : 'Search stopped'}</Text><Note>{trend}</Note><View style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, height: 16, backgroundColor: smooth !== null && i < (smooth + 100) / 5 ? colors.text : colors.border }} />)}</View></Card>
      <Note>Signal indicator only. No direction or precise distance can be inferred from RSSI. A stronger signal does not prove the person is closer.</Note>
      <Button label={`Sound ${sound ? 'on' : 'off'}`} onPress={() => { if (!currentData().preferences.sound && !sound) throw new Error('Enable sound in Settings first.'); setSound(!sound); }} /><Button label={`Vibration ${vibration ? 'on' : 'off'}`} onPress={() => { if (!currentData().preferences.vibration && !vibration) throw new Error('Enable vibration in Settings first.'); setVibration(!vibration); }} />
      {network?.capabilities.proximity === false && <Note>Proximity search requires BLE. The network-port simulator does not provide radio signal strength.</Note>}
      <Button label={searching ? 'Stop search' : 'Start proximity search'} tone="primary" disabled={!peer || network?.capabilities.proximity === false} onPress={async () => { if (searching) await stop(); else { await startSearch(target); setSearching(true); } }} />
      {demoEnabled && network?.mode === 'mock' && <Card><Label>DEVELOPER · SYNTHETIC SIGNAL</Label><Choices values={[-95,-78,-61,-45].map(value => ({ value: String(value), label: `${value} dBm` })).concat({ value: 'lost', label: 'Signal lost' })} selected={signal?.rssi === null ? 'lost' : String(signal?.rssi)} onSelect={value => mockTransport.setSignal(target, value === 'lost' ? null : Number(value))} /></Card>}
    </>}
  </Screen>;
}
