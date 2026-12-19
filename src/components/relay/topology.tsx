import { View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { useApp } from '@/store/app';
import { useMesh } from '@/mesh';
import { colors, Note } from './ui';
export function Topology() {
  const data = useApp(s => s.data)!; const status = useMesh(s => s.status); const connected = status?.connected;
  const positions = data.peers.map((peer, i) => ({ peer, x: 160 + Math.cos(i / Math.max(1, data.peers.length) * Math.PI * 2 - Math.PI / 2) * 112, y: 140 + Math.sin(i / Math.max(1, data.peers.length) * Math.PI * 2 - Math.PI / 2) * 104 }));
  const description = status?.mode === 'websocket'
    ? 'Lines show direct connections to this node. Indirect peers are reached through other nodes; this is a network simulation, not BLE.'
    : 'Topology is schematic. Lines show available direct mock links. Indirect nodes have no inferred link.';
  return <View><Svg width="100%" height={280} viewBox="0 0 320 280">{positions.filter(p => p.peer.direct && p.peer.available && connected).map(p => <Line key={p.peer.id} x1={160} y1={140} x2={p.x} y2={p.y} stroke={colors.secondary} />)}{positions.map((p, i) => <ViewNode key={p.peer.id} x={p.x} y={p.y} label={`D${i + 1}`} active={!!connected && p.peer.available} />)}<ViewNode x={160} y={140} label="YOU" active /></Svg><Note>{description}</Note></View>;
}
function ViewNode({ x, y, label, active }: { x: number; y: number; label: string; active: boolean }) { return <><Circle cx={x} cy={y} r={19} fill={colors.bg} stroke={active ? colors.text : colors.border} /><SvgText x={x} y={y + 4} textAnchor="middle" fontSize={10} fill={active ? colors.text : colors.muted}>{label}</SvgText></>; }
