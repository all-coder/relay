import { useState } from 'react';
import { Text } from 'react-native';
import { useApp } from '@/store/app';
import { useMesh } from '@/mesh';
import { cancelSOS, muteSOSBeacon, resolveSOS, unmuteSOSBeacon } from '@/services/sos';
import { SOSControl } from '@/components/relay/sos-control';
import { Button, Card, Label, Note, Screen, Status, colors, ui } from '@/components/relay/ui';
export default function SOSScreen() {
  const data = useApp(s => s.data)!; const [confirm, setConfirm] = useState<'cancel' | 'resolve' | null>(null);
  const network = useMesh(s => s.status);
  const active = data.records.find(r => r.kind === 'sos' && r.ownerId === data.identity.id && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status));
  const fix = active?.place.coordinates;
  return <Screen title="SOS" eyebrow="EMERGENCY CONTROLS" back>{!active ? <><Note>Activate a local distress signal. Mock transmissions do not reach emergency services.</Note><SOSControl /></> : <>
    <Text style={[ui.title, { color: colors.red, fontSize: 32 }]}>Distress signal active</Text><Note>{network?.mode === 'mock' ? 'SIMULATED MESH BROADCAST' : network?.connected && network.mode === 'websocket' ? 'SIMULATED WEBSOCKET ROUTE' : network?.connected ? `${network.mode.toUpperCase()} TRANSPORT` : 'LOCAL ALERT / TRANSPORT UNAVAILABLE'} · No emergency services contacted.</Note>
    <Card><Label>LOCAL RECORD</Label><Status value={active.status} /><Label>TRANSMISSION</Label><Status value={active.delivery} /><Note>Receipts confirm device reception only, not human assistance or rescue.</Note></Card>
    <Card><Label>LOCATION</Label><Text style={ui.text}>{active.place.name}</Text>{fix ? <Note>{fix.latitude.toFixed(5)}, {fix.longitude.toFixed(5)}{'\n'}Altitude {fix.altitude === undefined ? 'unavailable' : `${fix.altitude.toFixed(0)} m`} · Accuracy {fix.accuracy === undefined ? 'unknown' : `${fix.accuracy.toFixed(0)} m`}{fix.simulated ? '\nSIMULATED COORDINATES' : ''}</Note> : <Note>No fix. Signal remains active. Use a landmark in Settings or share location when available.</Note>}</Card>
    <Card><Label>{network?.mode === 'mock' ? 'SIMULATED RECEIPTS' : 'TRANSPORT RECEIPTS'}</Label><Text style={ui.title}>{active.acknowledgements.length.toString().padStart(2,'0')}</Text><Label>HELPERS COMMITTED</Label><Text style={ui.title}>{active.responses.filter(r => r.status === 'accepted').length.toString().padStart(2,'0')}</Text><Note>{active.responses.length} offers · Review offers through Activity.</Note></Card>
    <Button label={active.beaconMuted ? 'Unmute audible beacon' : 'Mute audible beacon'} onPress={active.beaconMuted ? unmuteSOSBeacon : muteSOSBeacon} /><Note>{data.preferences.sound ? 'Sound enabled in preferences.' : 'Sound is off in Settings. Visual SOS stays active.'}</Note>
    <Button label="Resolve emergency" onPress={() => setConfirm('resolve')} /><Button label="Cancel emergency" tone="danger" onPress={() => setConfirm('cancel')} />
    {confirm && <Card><Label>{confirm === 'cancel' ? 'CANCEL THIS SOS?' : 'CONFIRM ASSISTANCE COMPLETE?'}</Label><Note>The update may remain queued while disconnected.</Note><Button label="Confirm" tone="danger" onPress={async () => { if (confirm === 'cancel') await cancelSOS(); else await resolveSOS(); setConfirm(null); }} /><Button label="Keep active" onPress={() => setConfirm(null)} /></Card>}
  </>}</Screen>;
}
