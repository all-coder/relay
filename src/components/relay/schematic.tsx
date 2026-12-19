import { useMemo, useRef, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { router } from 'expo-router';
import { useApp } from '@/store/app';
import type { LocationData } from '@/types/models';
import { Button, Card, Choices, Empty, Label, Note, Status, colors, ui, age } from './ui';
export function Schematic({ onSelectLandmark, userLocation }: { onSelectLandmark?: (id: string) => void; userLocation?: LocationData | null }) {
  const data = useApp(s => s.data)!;
  const [zoom, setZoom] = useState(1); const [pan, setPan] = useState({ x: 0, y: 0 }); const [selected, setSelected] = useState<string | null>(null);
  const [browse, setBrowse] = useState(false);
  const start = useRef({ x: 0, y: 0 }); const current = useRef(pan); current.current = pan;
  const responder = useMemo(() => PanResponder.create({ onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 8, onPanResponderGrant: () => { start.current = current.current; }, onPanResponderMove: (_, g) => setPan({ x: Math.max(-240, Math.min(240, start.current.x - g.dx)), y: Math.max(-240, Math.min(240, start.current.y - g.dy)) }) }), []);
  const coordinates = [
    ...data.landmarks.map(l => l.coordinates),
    ...data.records.flatMap(r => r.place.coordinates ? [r.place.coordinates] : []),
    ...data.records.flatMap(r => r.track ?? []),
    ...data.peers.flatMap(p => p.location ? [p.location] : []),
    ...(userLocation ? [userLocation] : []),
  ];
  if (!coordinates.length) return <Empty text="No local landmarks loaded. Seed the fictional scenario to explore its schematic. Manual locations can still be attached to requests." />;
  const west = Math.min(...coordinates.map(p => p.longitude)); const east = Math.max(...coordinates.map(p => p.longitude));
  const south = Math.min(...coordinates.map(p => p.latitude)); const north = Math.max(...coordinates.map(p => p.latitude));
  const project = (point: LocationData) => ({ x: 44 + (point.longitude - west) / (east - west || .01) * 232, y: 56 + (north - point.latitude) / (north - south || .01) * 240 });
  const paths = data.records.filter(r => r.kind === 'path').sort((a, b) => a.updatedAt - b.updatedAt);
  const record = data.records.find(r => r.id === selected); const landmark = data.landmarks.find(l => l.id === selected);
  return <View style={{ gap: 12 }}><View style={ui.between}><Label>LOCAL SCHEMATIC · NO BASEMAP</Label><Note>{zoom.toFixed(1)}×</Note></View>
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface }} {...responder.panHandlers}>
      <Svg width="100%" height={352} viewBox={`${pan.x + 160 - 160 / zoom} ${pan.y + 176 - 176 / zoom} ${320 / zoom} ${352 / zoom}`}>
        {[80,160,240].map(x => <Line key={`x${x}`} x1={x} x2={x} y1={0} y2={352} stroke="#171717" />)}
        {[88,176,264].map(y => <Line key={`y${y}`} x1={0} x2={320} y1={y} y2={y} stroke="#171717" />)}
        {paths.map(path => { const from = data.landmarks.find(l => l.id === path.fromId); const to = data.landmarks.find(l => l.id === path.toId); if (!from || !to) return null; const a = project(from.coordinates); const b = project(to.coordinates); const color = path.status === 'CLEAR' ? colors.green : ['BLOCKED','HAZARDOUS'].includes(path.status) ? colors.red : colors.muted; return <Line key={path.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={3} strokeDasharray={path.status === 'CLEAR' ? undefined : '5 5'} onPress={() => setSelected(path.id)} />; })}
        {paths.filter(path => (path.track?.length ?? 0) > 1).map(path => <Polyline key={`track-${path.id}`} points={path.track!.map(point => { const p = project(point); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke={path.status === 'CLEAR' ? colors.green : colors.amber} strokeWidth={2} onPress={() => setSelected(path.id)} />)}
        {data.landmarks.map((place, i) => { const p = project(place.coordinates); return <G key={place.id} onPress={() => { setSelected(place.id); onSelectLandmark?.(place.id); }} accessibilityLabel={place.name} accessibilityRole="button"><Circle cx={p.x} cy={p.y} r={24} fill="transparent" /><Rect x={p.x - 13} y={p.y - 13} width={26} height={26} rx={4} fill={colors.bg} stroke={selected === place.id ? colors.text : colors.secondary} /><SvgText x={p.x} y={p.y + 4} textAnchor="middle" fill={colors.text} fontSize={11}>{String.fromCharCode(65 + i)}</SvgText><SvgText x={p.x} y={p.y + 30} textAnchor="middle" fill={colors.secondary} fontSize={8}>{place.name}</SvgText></G>; })}
        {data.records.filter(r => ['sos','hazard','shelter','request'].includes(r.kind) && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status)).map((r, index) => { const coordinate = r.place.coordinates ?? data.landmarks.find(l => l.id === r.place.landmarkId)?.coordinates; if (!coordinate) return null; const p = project(coordinate); const offset = (index % 3 - 1) * 14; const color = r.kind === 'sos' ? colors.red : r.kind === 'hazard' ? colors.amber : colors.text; return <G key={r.id} onPress={() => setSelected(r.id)} accessibilityLabel={r.title} accessibilityRole="button"><Circle cx={p.x + offset} cy={p.y - 20} r={24} fill="transparent" /><Circle cx={p.x + offset} cy={p.y - 20} r={9} fill={colors.bg} stroke={color} /><SvgText x={p.x + offset} y={p.y - 17} fill={color} fontSize={8} textAnchor="middle">{r.kind === 'sos' ? '!' : r.kind === 'hazard' ? '×' : r.kind === 'shelter' ? 'S' : 'R'}</SvgText></G>; })}
        {data.peers.filter(p => p.location).map(peer => { const p = project(peer.location!); return <Circle key={peer.id} cx={p.x + 15} cy={p.y + 12} r={3} fill={peer.available ? colors.secondary : colors.border} />; })}
        {userLocation && (() => { const p = project(userLocation); return <G><Circle cx={p.x} cy={p.y} r={6} fill={colors.text} stroke={colors.bg} /><SvgText x={p.x} y={p.y - 12} fill={colors.text} fontSize={9} textAnchor="middle">YOU</SvgText></G>; })()}
      </Svg>
    </View><View style={ui.row}><Button label="Zoom +" disabled={zoom >= 2.5} onPress={() => setZoom(Math.min(2.5, zoom + .25))} /><Button label="Zoom −" disabled={zoom <= .75} onPress={() => setZoom(Math.max(.75, zoom - .25))} /><Button label="Reset view" onPress={() => { setPan({ x: 0, y: 0 }); setZoom(1); }} /></View>
    <Button label={browse ? 'Close map item list' : 'Browse map items'} onPress={() => setBrowse(!browse)} />
    {browse && <Choices values={[...data.landmarks.map(l => ({ value: l.id, label: l.name })), ...data.records.filter(r => r.kind === 'path' || r.place.coordinates || r.place.landmarkId).map(r => ({ value: r.id, label: `${r.kind}: ${r.title}` }))]} selected={selected ?? ''} onSelect={id => { setSelected(id); if (data.landmarks.some(l => l.id === id)) onSelectLandmark?.(id); }} />}
    {record && <Card><Label>{record.kind} · {age(record.updatedAt)}</Label><Text style={ui.text}>{record.title}</Text><Status value={record.status} /><Button label="Open details" onPress={() => router.push({ pathname: '/request/[id]', params: { id: record.id } })} /></Card>}
    {landmark && <Card><Label>LANDMARK {landmark.coordinates.simulated ? '· SIMULATED GPS' : ''}</Label><Text style={ui.text}>{landmark.name}</Text><Note>{data.neighbourhoods.find(n => n.id === landmark.neighbourhoodId)?.name ?? landmark.neighbourhoodId}</Note><Note>{landmark.coordinates.latitude.toFixed(5)}, {landmark.coordinates.longitude.toFixed(5)} · {age(landmark.coordinates.timestamp)}</Note></Card>}
    <Note>Solid green: reported clear · Dashed: unverified / exploring · Red: blocked / hazardous · ! SOS · × Hazard · S Shelter · R Supplies · Small dots: shared device positions. Drag to pan.</Note>
    <Note>Marker offsets separate overlapping records. This diagram provides no bearing, terrain or navigation. Clear reports do not guarantee safety.</Note>
  </View>;
}
