import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { commit, demoEnabled, newId, useApp } from '@/store/app';
import { getBatteryLevel, isLowPowerMode } from '@/services/battery';
import { requestLocationPermission, getLocationStatus } from '@/services/location';
import { requestNotificationPermission } from '@/services/notifications';
import { Button, Card, Choices, Field, Label, Note, Screen, ui } from '@/components/relay/ui';
import type { Preferences } from '@/types/models';
export function PreferencesForm({ onboarding = false }: { onboarding?: boolean }) {
  const data = useApp(s => s.data)!; const [alias, setAlias] = useState(data.identity.alias === 'Local device' ? '' : data.identity.alias);
  const [neighbourhood, setNeighbourhood] = useState(data.identity.neighbourhoodId); const [custom, setCustom] = useState(''); const [battery, setBattery] = useState<number | null>(null); const [lowPower, setLowPower] = useState<boolean | null>(null); const [permission, setPermission] = useState('Not requested');
  const [relayEndpoint, setRelayEndpoint] = useState(data.preferences.relayEndpoint ?? '');
  useEffect(() => { let mounted = true; void Promise.all([getBatteryLevel(), isLowPowerMode()]).then(([level, power]) => { if (mounted) { setBattery(level); setLowPower(power); } }); return () => { mounted = false; }; }, []);
  async function preference(key: 'sound' | 'vibration' | 'lowPower' | 'shareLocation' | 'notifications' | 'cloudSync') {
    const value = key === 'cloudSync' ? data.preferences.cloudSync !== true : !data.preferences[key];
    if (key === 'notifications' && value && !(await requestNotificationPermission())) return;
    if (key === 'shareLocation' && value) { const granted = demoEnabled || await requestLocationPermission(); setPermission(getLocationStatus()); if (!granted) return; }
    await commit(s => ({ ...s, preferences: { ...s.preferences, [key]: value } }));
  }
  return <Screen title={onboarding ? 'Ready when it matters.' : 'Settings'} eyebrow={onboarding ? 'RELAY / DEVICE SETUP' : 'LOCAL DEVICE'} back={!onboarding}>
    {onboarding && <Note>Coordinate needs, supplies and route observations offline. This frontend uses simulated networking. No account or internet sign-in.</Note>}
    <Field label="DEVICE ALIAS" value={alias} onChangeText={setAlias} /><Label>NEIGHBOURHOOD</Label><Choices values={data.neighbourhoods.map(n => ({ value: n.id, label: n.name }))} selected={neighbourhood} onSelect={value => { setNeighbourhood(value); setCustom(''); }} /><Field label="OR ENTER YOUR NEIGHBOURHOOD" value={custom} onChangeText={setCustom} />{neighbourhood && <Note>Selected: {data.neighbourhoods.find(n => n.id === neighbourhood)?.name ?? neighbourhood}</Note>}
    <Card><Label>PERMISSIONS & PREFERENCES</Label><Note>Location is optional and shared only when enabled. GPS denial never prevents local SOS activation. Exploration tracks location only in the foreground.</Note><Button label={`Location sharing: ${data.preferences.shareLocation ? 'on' : 'off'}`} onPress={() => preference('shareLocation')} /><Note>{demoEnabled ? 'Demo mode uses deterministic simulated coordinates.' : `Location: ${permission}`}</Note><Note>Notifications are local alerts for incoming community records. No remote push service is used.</Note><Button label={`Notifications: ${data.preferences.notifications ? 'on' : 'off'}`} onPress={() => preference('notifications')} />{!onboarding && <><Button label={`Cloud ledger sharing: ${data.preferences.cloudSync ? 'on' : 'off'}`} onPress={() => preference('cloudSync')} /><Note>When enabled, new records may be copied to the shared ledger by an online relay gateway. Record details and any included location are uploaded. Off by default; turning it off does not retract already queued or synced records.</Note></>}<Button label={`Sound: ${data.preferences.sound ? 'on' : 'off'}`} onPress={() => preference('sound')} /><Button label={`Vibration: ${data.preferences.vibration ? 'on' : 'off'}`} onPress={() => preference('vibration')} /><Button label={`Low power preference: ${data.preferences.lowPower ? 'on' : 'off'}`} onPress={() => preference('lowPower')} /><Note>Low power reduces requested GPS frequency. Hardware and OS behavior varies.</Note></Card>
    <Button label={onboarding ? 'Enter RELAY' : 'Save identity'} tone="primary" onPress={async () => {
      if (!alias.trim() || (!custom.trim() && !neighbourhood)) throw new Error('Enter an alias and neighbourhood.');
      const existing = data.neighbourhoods.find(n => n.name.toLowerCase() === custom.trim().toLowerCase()); const id = custom.trim() ? existing?.id ?? newId() : neighbourhood;
      await commit(s => ({ ...s, identity: { ...s.identity, alias: alias.trim(), neighbourhoodId: id, onboarded: true }, neighbourhoods: custom.trim() && !existing ? [...s.neighbourhoods, { id, name: custom.trim(), demo: false }] : s.neighbourhoods }));
      if (onboarding) router.replace('/'); else useApp.getState().notify('Device identity saved.');
    }} />
    {!onboarding && <><Card><Label>DEVICE IDENTITY</Label><Text selectable style={ui.muted}>{data.identity.id}</Text><Note>Battery {battery === null ? 'unavailable' : `${battery}%`} · OS low power {lowPower === null ? 'unavailable' : lowPower ? 'on' : 'off'}</Note><Note>Demo fixtures: {demoEnabled ? 'enabled' : 'disabled'} · {data.records.filter(r => r.demo).length} tagged records</Note></Card><Label>TRANSPORT</Label><Choices values={[{ value: 'mock', label: 'Mock simulation' }, { value: 'ble', label: 'BLE preferred · network fallback' }, { value: 'websocket', label: 'WebSocket node' }]} selected={data.preferences.transport} onSelect={value => { void commit(s => ({ ...s, preferences: { ...s.preferences, transport: value as Preferences['transport'] } })).catch(error => useApp.getState().notify(String(error))); }} />{data.preferences.transport === 'ble' ? <Note>Physical BLE support is not included in this upload yet. Until the native BLE module is added, this option uses the configured WebSocket node and reports that fallback.</Note> : data.preferences.transport === 'websocket' ? <Note>Each emulator or device connects to one simulator node. Android emulators can use 10.0.2.2 to reach a host-published port.</Note> : <Note>Mock mode is local simulation only. It does not send data to other devices.</Note>}{data.preferences.transport !== 'mock' && <><Field label="WEBSOCKET NODE URL" value={relayEndpoint} onChangeText={setRelayEndpoint} /><Button label="Save WebSocket node URL" onPress={async () => {
      const value = relayEndpoint.trim();
      if (value) {
        let url: URL;
        try { url = new URL(value); } catch { throw new Error('Enter a valid WebSocket URL.'); }
        if (!['ws:', 'wss:'].includes(url.protocol) || !url.host) throw new Error('The node URL must use ws:// or wss://.');
      }
      await commit(s => ({ ...s, preferences: { ...s.preferences, relayEndpoint: value } }));
      useApp.getState().notify('WebSocket node URL saved.');
    }} /><Note>Browser default: ws://localhost:8787 · Android emulator default: ws://10.0.2.2:8787. For multi-node demo use ports 8781–8784; Docker ports bind to localhost only.</Note></>}{demoEnabled && <Button label="Open developer simulation controls" onPress={() => router.push('/mesh')} />}<Note>Network mode uses the local simulator only. It does not provide BLE proximity, internet delivery, authentication or emergency-service contact.</Note></>}
  </Screen>;
}
