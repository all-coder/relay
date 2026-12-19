import type { Acknowledgement, MeshError, MeshStatus, MeshTransport, SignalData } from '../interface';
import type { MeshMessage, Peer } from '@/types/models';
// Each channel is deliberately small; subscriptions always return an unsubscribe function.
function channel<T>() {
  const listeners = new Set<(value: T) => void>();
  return { emit(value: T) { listeners.forEach(callback => callback(value)); }, on(callback: (value: T) => void) { listeners.add(callback); return () => { listeners.delete(callback); }; } };
}
export class MockTransport implements MeshTransport {
  private peers: Peer[] = [];
  private status: MeshStatus = { mode: 'mock', available: true, connected: false, discovering: false, lastSync: null, capabilities: { proximity: true, acknowledgement: true } };
  private messages = channel<MeshMessage>(); private peerEvents = channel<Peer[]>(); private signals = channel<SignalData>();
  private acks = channel<Acknowledgement>(); private statuses = channel<MeshStatus>(); private errors = channel<MeshError>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private scan: ReturnType<typeof setInterval> | undefined; private target: string | undefined;
  private scanGeneration = 0;
  onMessage = this.messages.on; onPeerUpdate = this.peerEvents.on; onSignalUpdate = this.signals.on;
  onAcknowledgement = this.acks.on; onStatusChanged = this.statuses.on; onError = this.errors.on;
  async initialize() {}
  async start() { this.status = { ...this.status, connected: true }; this.statuses.emit(this.status); }
  async stop() {
    await this.stopProximityScan(); this.timers.forEach(clearTimeout); this.timers.clear();
    this.status = { ...this.status, connected: false, discovering: false }; this.statuses.emit(this.status);
  }
  async broadcast(message: MeshMessage) {
    if (!this.status.connected) throw new Error('Mock transport disconnected. Record remains queued.');
    this.status = { ...this.status, lastSync: Date.now() }; this.statuses.emit(this.status);
    const peer = this.peers.find(p => p.direct && p.available && p.id !== message.senderId && (!message.recipientId || p.id === message.recipientId));
    if (peer) {
      const timer = setTimeout(() => { this.timers.delete(timer); this.simulateAcknowledgement(message.id, peer.id); }, 1800);
      this.timers.add(timer);
    }
  }
  async sendTo(peerId: string, message: MeshMessage) {
    if (!this.peers.some(p => p.id === peerId && p.direct && p.available)) throw new Error('Direct mock peer unavailable.');
    await this.broadcast({ ...message, recipientId: peerId });
  }
  async acknowledge(_messageId: string) {
    if (!this.status.connected) throw new Error('Mock disconnected.');
    this.status = { ...this.status, lastSync: Date.now() }; this.statuses.emit(this.status);
  }
  async getPeers() { return this.peers; }
  async getStatus() { return this.status; }
  async startDiscovery() { if (!this.status.connected) throw new Error('Connect mock transport first.'); this.status = { ...this.status, discovering: true }; this.statuses.emit(this.status); }
  async stopDiscovery() { this.status = { ...this.status, discovering: false }; this.statuses.emit(this.status); }
  async startProximityScan(peerId: string) {
    const stopping = this.stopProximityScan(); const generation = this.scanGeneration;
    await stopping;
    if (generation !== this.scanGeneration) return;
    if (!this.status.connected || !this.peers.some(p => p.id === peerId && p.direct && p.available)) throw new Error('No direct mock signal from this device.');
    this.target = peerId; this.emitSignal(); this.scan = setInterval(() => this.emitSignal(), 1000);
  }
  async stopProximityScan() { this.scanGeneration++; if (this.scan) clearInterval(this.scan); this.scan = undefined; this.target = undefined; }
  private emitSignal() {
    if (!this.target) return;
    const peer = this.peers.find(p => p.id === this.target);
    this.signals.emit({ peerId: this.target, rssi: this.status.connected && peer?.available && peer.direct ? peer.rssi : null, at: Date.now(), simulated: true, direct: peer?.direct ?? false });
  }
  setPeers(peers: Peer[]) { this.peers = peers; this.peerEvents.emit(peers); this.emitSignal(); }
  setSignal(peerId: string, rssi: number | null) { this.setPeers(this.peers.map(p => p.id === peerId ? { ...p, rssi } : p)); }
  simulateIncoming(message: MeshMessage) { if (!this.status.connected) throw new Error('Connect mock transport first.'); this.messages.emit(message); }
  simulateAcknowledgement(messageId: string, peerId: string) {
    if (this.status.connected && this.peers.some(p => p.id === peerId && p.available)) this.acks.emit({ messageId, peerId, simulated: true });
  }
}
