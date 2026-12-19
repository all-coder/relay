import type { DeviceIdentity, MeshMessage, Peer } from '@/types/models';
import type { Acknowledgement, MeshError, MeshStatus, MeshTransport, SignalData } from '../interface';

function channel<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    emit(value: T) { listeners.forEach(callback => callback(value)); },
    on(callback: (value: T) => void) { listeners.add(callback); return () => { listeners.delete(callback); }; },
  };
}

function isPeer(value: unknown): value is Peer {
  if (!value || typeof value !== 'object') return false;
  const peer = value as Peer;
  return typeof peer.id === 'string'
    && typeof peer.alias === 'string'
    && typeof peer.neighbourhoodId === 'string'
    && typeof peer.direct === 'boolean'
    && typeof peer.available === 'boolean'
    && (peer.rssi === null || Number.isFinite(peer.rssi))
    && typeof peer.demo === 'boolean';
}

export class WebSocketTransport implements MeshTransport {
  private socket: WebSocket | undefined;
  private running = false;
  private generation = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectDelay = 1000;
  private peers: Peer[] = [];
  private status: MeshStatus;
  private readonly messages = channel<MeshMessage>();
  private readonly peerEvents = channel<Peer[]>();
  private readonly signals = channel<SignalData>();
  private readonly acks = channel<Acknowledgement>();
  private readonly statuses = channel<MeshStatus>();
  private readonly errors = channel<MeshError>();

  onMessage = this.messages.on;
  onPeerUpdate = this.peerEvents.on;
  onSignalUpdate = this.signals.on;
  onAcknowledgement = this.acks.on;
  onStatusChanged = this.statuses.on;
  onError = this.errors.on;

  constructor(
    private readonly endpoint: string,
    private readonly identity: DeviceIdentity,
    private readonly fallbackReason?: string,
  ) {
    this.status = {
      mode: 'websocket',
      available: true,
      connected: false,
      discovering: false,
      lastSync: null,
      capabilities: { proximity: false, acknowledgement: true },
      ...(fallbackReason ? { reason: fallbackReason } : {}),
    };
  }

  async initialize() {
    let url: URL;
    try { url = new URL(this.endpoint); }
    catch { throw new Error('Enter a valid WebSocket URL, such as ws://10.0.2.2:8781.'); }
    if (!['ws:', 'wss:'].includes(url.protocol) || !url.host) throw new Error('The relay endpoint must use ws:// or wss://.');
  }

  async start() {
    if (this.running && this.status.connected) return;
    this.running = true;
    await this.connect();
  }

  async stop() {
    this.running = false;
    this.generation++;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = this.socket;
    this.socket = undefined;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Transport stopped');
    this.peers = [];
    this.peerEvents.emit([]);
    this.setStatus({ ...this.status, connected: false, discovering: false });
  }

  async broadcast(message: MeshMessage) {
    this.send({ type: 'record', message });
    this.touchSync();
  }

  async sendTo(peerId: string, message: MeshMessage) {
    if (!this.peers.some(peer => peer.id === peerId && peer.available)) throw new Error('That peer is not currently available on this relay.');
    this.send({ type: 'record', message: { ...message, recipientId: peerId } });
    this.touchSync();
  }

  async acknowledge(messageId: string) {
    this.send({ type: 'ack', messageId });
    this.touchSync();
  }

  async getPeers() { return [...this.peers]; }
  async getStatus() { return { ...this.status }; }

  async startDiscovery() {
    this.send({ type: 'discover' });
    this.setStatus({ ...this.status, discovering: true });
  }

  async stopDiscovery() {
    if (this.status.connected) this.send({ type: 'stop-discovery' });
    this.setStatus({ ...this.status, discovering: false });
  }

  async startProximityScan(_peerId: string) {
    throw new Error('The network-port relay cannot measure BLE signal strength. Use BLE on a supported device.');
  }

  async stopProximityScan() {}

  private async connect(): Promise<void> {
    const generation = ++this.generation;
    return new Promise((resolve, reject) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (timeout) clearTimeout(timeout);
        if (error) reject(error);
        else resolve();
      };
      let socket: WebSocket;
      try { socket = new WebSocket(this.endpoint); }
      catch (error) {
        const reason = error instanceof Error ? error.message : 'Unable to open the relay socket.';
        this.setStatus({ ...this.status, connected: false, reason });
        this.emitError('CONNECT_FAILED', reason);
        this.scheduleReconnect();
        finish(new Error(reason));
        return;
      }

      this.socket = socket;
      timeout = setTimeout(() => {
        if (generation !== this.generation) return;
        socket.close();
        finish(new Error(`Could not connect to relay at ${this.endpoint}.`));
      }, 7000);

      socket.onopen = () => {
        if (generation !== this.generation) return socket.close();
        try {
          socket.send(JSON.stringify({
            type: 'hello',
            role: 'client',
            peer: {
              id: this.identity.id,
              alias: this.identity.alias,
              neighbourhoodId: this.identity.neighbourhoodId,
            },
          }));
        } catch (error) {
          const reason = error instanceof Error ? error.message : 'Could not register with relay.';
          this.emitError('REGISTER_FAILED', reason);
          finish(new Error(reason));
        }
      };

      socket.onmessage = event => {
        if (generation !== this.generation) return;
        this.handlePacket(event.data, finish);
      };

      socket.onerror = () => {
        if (generation !== this.generation) return;
        const reason = `Could not connect to relay at ${this.endpoint}.`;
        this.setStatus({ ...this.status, connected: false, reason });
        this.emitError('SOCKET_ERROR', reason);
        finish(new Error(reason));
      };

      socket.onclose = event => {
        if (generation !== this.generation) return;
        this.socket = undefined;
        this.peers = [];
        this.peerEvents.emit([]);
        const reason = event.reason || 'Relay disconnected; reconnecting.';
        this.setStatus({ ...this.status, connected: false, discovering: false, reason });
        finish(new Error(reason));
        this.scheduleReconnect();
      };
    });
  }

  private handlePacket(raw: unknown, finish: (error?: Error) => void) {
    let packet: Record<string, unknown>;
    try {
      if (typeof raw !== 'string' || raw.length > 65536) throw new Error('Invalid relay packet.');
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid relay packet.');
      packet = parsed as Record<string, unknown>;
    } catch (error) {
      this.emitError('INVALID_PACKET', error instanceof Error ? error.message : 'Invalid relay packet.');
      return;
    }

    switch (packet.type) {
      case 'ready': {
        if (!Array.isArray(packet.peers) || !packet.peers.every(isPeer)) {
          this.emitError('INVALID_PEERS', 'Relay sent an invalid peer list.');
          return;
        }
        this.peers = packet.peers;
        this.peerEvents.emit([...this.peers]);
        this.reconnectDelay = 1000;
        this.setStatus({ ...this.status, available: true, connected: true, reason: this.fallbackReason });
        finish();
        return;
      }
      case 'peers': {
        if (!Array.isArray(packet.peers) || !packet.peers.every(isPeer)) {
          this.emitError('INVALID_PEERS', 'Relay sent an invalid peer list.');
          return;
        }
        this.peers = packet.peers;
        this.peerEvents.emit([...this.peers]);
        return;
      }
      case 'record': {
        if (!packet.message || typeof packet.message !== 'object') {
          this.emitError('INVALID_RECORD', 'Relay sent an invalid record envelope.');
          return;
        }
        this.touchSync();
        this.messages.emit(packet.message as MeshMessage);
        return;
      }
      case 'ack': {
        if (typeof packet.messageId !== 'string' || typeof packet.peerId !== 'string') {
          this.emitError('INVALID_ACK', 'Relay sent an invalid receipt.');
          return;
        }
        this.touchSync();
        this.acks.emit({ messageId: packet.messageId, peerId: packet.peerId, simulated: true });
        return;
      }
      case 'error': {
        const code = typeof packet.code === 'string' ? packet.code : 'RELAY_ERROR';
        const message = typeof packet.message === 'string' ? packet.message : 'Relay rejected a packet.';
        this.emitError(code, message);
        finish(new Error(message));
        return;
      }
      default:
        this.emitError('UNKNOWN_PACKET', 'Relay sent an unknown packet type.');
    }
  }

  private send(packet: Record<string, unknown>) {
    if (!this.status.connected || !this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error('Relay is disconnected. The record remains queued on this device.');
    }
    this.socket.send(JSON.stringify(packet));
  }

  private touchSync() {
    this.setStatus({ ...this.status, lastSync: Date.now() });
  }

  private setStatus(status: MeshStatus) {
    this.status = status;
    this.statuses.emit({ ...status });
  }

  private emitError(code: string, message: string) {
    this.errors.emit({ code, message });
  }

  private scheduleReconnect() {
    if (!this.running || this.reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 15000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (!this.running) return;
      void this.connect().catch(() => {});
    }, delay);
  }
}
