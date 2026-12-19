import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useApp } from '@/store/app';
import { reportExploration, resumeExploration, startExploration, suspendExploration } from '@/services/exploration';
import { getLocationStatus } from '@/services/location';
import { Button, Card, Choices, Empty, Label, Note, Screen, ui } from '@/components/relay/ui';
import { Schematic } from '@/components/relay/schematic';
export default function ExploreScreen() {
  const data = useApp(s => s.data)!; const [from, setFrom] = useState(data.landmarks[0]?.id ?? ''); const [to, setTo] = useState(data.landmarks[1]?.id ?? '');
  const [now, setNow] = useState(Date.now()); const active = data.records.find(r => r.kind === 'path' && r.ownerId === data.identity.id && r.status === 'EXPLORING');
  useFocusEffect(useCallback(() => { if (!active) return; setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [active?.id]));
  useFocusEffect(useCallback(() => () => suspendExploration(), []));
  const seconds = Math.max(0, Math.floor((now - (active?.startedAt ?? now)) / 1000));
  const values = data.landmarks.map(l => ({ value: l.id, label: l.name }));
  return <Screen title="Explore Path" eyebrow="OBSERVE & REPORT" back>{active ? <>
    <Card><Label>EXPLORATION ACTIVE</Label><Text style={ui.text}>{active.title}</Text><Text style={ui.title}>{Math.floor(seconds / 60).toString().padStart(2, '0')}:{(seconds % 60).toString().padStart(2,'0')}</Text><Note>GPS: {getLocationStatus()}</Note><Note>GPS collection stops when this screen loses focus. You can still report an outcome after reopening.</Note></Card>
    <Button label="Resume optional GPS collection" onPress={() => resumeExploration(active.id)} /><Note>{active.track?.length ?? 0} locally saved GPS points (maximum 128).</Note><Schematic /><Label>REPORT OBSERVED CONDITIONS</Label><Button label="Reported clear at this time" onPress={() => reportExploration(active.id, 'CLEAR')} /><Button label="Path blocked" tone="danger" onPress={() => reportExploration(active.id, 'BLOCKED')} /><Button label="Hazard detected" onPress={() => reportExploration(active.id, 'HAZARDOUS')} /><Button label="Abort exploration" onPress={() => reportExploration(active.id, 'ABORTED')} />
  </> : values.length ? <><Label>ORIGIN</Label><Choices values={values} selected={from} onSelect={setFrom} /><Label>DESTINATION</Label><Choices values={values} selected={to} onSelect={setTo} /><Label>KNOWN ROUTES</Label><Choices values={data.records.filter(r => r.kind === 'path' && r.fromId && r.toId).map(r => ({ value: r.id, label: r.title }))} selected="" onSelect={id => { const route = data.records.find(r => r.id === id); if (route?.fromId && route.toId) { setFrom(route.fromId); setTo(route.toId); } }} /><Schematic /><Note>Preview is a local landmark graph. No turn-by-turn navigation or pathfinding. Location tracking is optional and controlled in Settings.</Note><Button label="Start exploration" tone="primary" onPress={() => startExploration(from, to)} /></> : <Empty text="No local landmarks available. Seed the fictional scenario to explore its known routes." />}<Note>A community-reported clear path is not guaranteed safe. Check the time of every observation.</Note></Screen>;
}
