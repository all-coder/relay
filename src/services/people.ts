import { getTransport, useMesh } from '@/mesh';
import { stopProximityBeeping } from './feedback';
export async function startSearch(peerId: string) { await getTransport().startProximityScan(peerId); }
export async function stopSearch() { stopProximityBeeping(); useMesh.setState({ signal: null }); await getTransport().stopProximityScan(); }
