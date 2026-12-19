import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useApp } from '@/store/app';
import { acceptResponder, offerAssistance, transitionRecord, updateRecord } from '@/services/coordination';
import { Button, Card, Empty, Label, Note, Screen, Status, ui, age } from '@/components/relay/ui';
export default function RequestDetails() {
  const { id } = useLocalSearchParams<{ id: string }>(); const data = useApp(s => s.data)!;
  const record = data.records.find(r => r.id === id); const [confirmation, setConfirmation] = useState<'RESOLVED' | 'CANCELLED' | null>(null);
  if (!record) return <Screen title="Record unavailable" back><Empty text="The identifier is invalid, or this demo record was cleared." /><Button label="Open Activity" onPress={() => router.replace('/activity')} /></Screen>;
  const owner = record.ownerId === data.identity.id; const responder = record.responses.some(r => r.deviceId === data.identity.id && r.status === 'accepted');
  const terminal = ['RESOLVED','CANCELLED','EXPIRED'].includes(record.status); const fix = record.place.coordinates;
  return <Screen title={record.title} eyebrow={`${record.kind.toUpperCase()}${record.demo ? ' · FICTIONAL SCENARIO' : ''}`} back>
    <View style={ui.between}><Status value={record.urgency} /><Status value={record.status} /></View><Card><Label>COORDINATION</Label>{record.quantity && <Text style={ui.title}>{record.quantity} {record.unit}</Text>}<Note>{record.mode?.toUpperCase()} {record.category?.toUpperCase()}</Note><Text style={ui.text}>{record.description || 'No additional details.'}</Text><Note>Owner: {owner ? `${data.identity.alias} (you)` : data.peers.find(p => p.id === record.ownerId)?.alias ?? record.ownerId}</Note><Note>Updated {age(record.updatedAt)} · Version {record.version}</Note>{record.expiresAt && <Note>Expiry: {new Date(record.expiresAt).toLocaleString()}</Note>}</Card>
    <Card><Label>LOCATION</Label><Text style={ui.text}>{record.place.name}</Text><Note>{data.neighbourhoods.find(n => n.id === record.neighbourhoodId)?.name ?? record.neighbourhoodId}</Note>{fix && <Note>{fix.simulated ? 'SIMULATED GPS' : 'GPS'} · {fix.latitude.toFixed(5)}, {fix.longitude.toFixed(5)}{'\n'}Accuracy: {fix.accuracy ?? 'unknown'} m · Captured {age(fix.timestamp)}</Note>}{record.capacity !== undefined && <Note>Occupancy {record.occupancy} / {record.capacity} · Available {Math.max(0, record.capacity - (record.occupancy ?? 0))}{'\n'}Supplies: {record.supplies || 'Not reported'}</Note>}</Card>
    <Card><Label>NETWORK DELIVERY</Label><Status value={record.delivery} /><Note>{record.acknowledgements.length} transport receipt(s). Receipt is separate from assistance or delivery.</Note></Card>
    {record.kind === 'path' && <><Note>Route reports describe an observation, never guaranteed safe passage.</Note>{record.status === 'EXPLORING' && owner && <Button label="Manage exploration" onPress={() => router.push('/explore')} />}</>}
    {['request','sos'].includes(record.kind) && <>
      <Label>ASSISTANCE</Label>{!record.responses.length && <Note>No offers received.</Note>}{record.responses.map(response => <Card key={response.id}><Text style={ui.text}>{response.alias}{response.deviceId === data.identity.id ? ' (you)' : ''}</Text><Status value={response.status} /><Note>{age(response.at)}</Note>{owner && record.status === 'OPEN' && response.status === 'offered' && <Button label="Accept this assistance" onPress={() => acceptResponder(record.id, response.id)} />}</Card>)}
      {!owner && !terminal && !record.responses.some(r => r.deviceId === data.identity.id) && <Button label={record.mode === 'offer' ? 'Request collection' : 'Offer assistance'} tone="primary" onPress={() => offerAssistance(record.id)} />}
      {!owner && record.kind === 'sos' && !terminal && !record.history.some(h => h.actorId === data.identity.id && h.text === 'Community acknowledgement recorded locally') && <Button label="Acknowledge alert locally" onPress={() => updateRecord(record.id, {}, 'Community acknowledgement recorded locally')} />}
      {record.status === 'ACCEPTED' && (owner || responder) && <Button label="Start delivery / assistance" tone="primary" onPress={() => transitionRecord(record.id, 'IN_PROGRESS')} />}
    </>}
    {owner && !terminal && (record.kind !== 'request' || record.status === 'IN_PROGRESS') && record.kind !== 'path' && <Button label={record.kind === 'request' ? 'Confirm delivery & resolve' : 'Mark resolved'} tone="primary" onPress={() => setConfirmation('RESOLVED')} />}
    {owner && !terminal && record.kind !== 'path' && <Button label="Cancel record" tone="danger" onPress={() => setConfirmation('CANCELLED')} />}
    {confirmation && <Card><Label>{confirmation === 'RESOLVED' ? 'CONFIRM COMPLETION?' : 'CANCEL THIS RECORD?'}</Label><Button label="Confirm" tone="danger" onPress={async () => { await transitionRecord(record.id, confirmation); setConfirmation(null); }} /><Button label="Go back" onPress={() => setConfirmation(null)} /></Card>}
    <Label>RECORD HISTORY</Label>{[...record.history].reverse().map((entry, i) => <View key={`${entry.at}-${i}`} style={{ gap: 4, borderLeftWidth: 1, borderLeftColor: '#303030', paddingLeft: 16 }}><Text style={ui.text}>{entry.text}</Text><Note>{new Date(entry.at).toLocaleString()} · {entry.actorId === data.identity.id ? 'You' : data.peers.find(p => p.id === entry.actorId)?.alias ?? entry.actorId}</Note></View>)}
  </Screen>;
}
