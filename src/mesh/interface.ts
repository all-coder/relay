import type { MeshMessage, Peer } from '@/types/models';
export interface MeshStatus { mode: 'mock' | 'ble' | 'websocket'; available: boolean; connected: boolean; discovering: boolean; lastSync: number | null; capabilities: { proximity: boolean; acknowledgement: boolean }; reason?: string }
export interface SignalData { peerId: string; rssi: number | null; at: number; simulated: boolean; direct: boolean }
export interface MeshError { code: string; message: string }
export interface Acknowledgement { messageId: string; peerId: string; simulated: boolean }
export interface MeshTransport {
  initialize(): Promise<void>; start(): Promise<void>; stop(): Promise<void>;
  broadcast(message: MeshMessage): Promise<void>; sendTo(peerId: string, message: MeshMessage): Promise<void>;
  acknowledge(messageId: string): Promise<void>;
  getPeers(): Promise<Peer[]>; getStatus(): Promise<MeshStatus>;
  startDiscovery(): Promise<void>; stopDiscovery(): Promise<void>;
  startProximityScan(peerId: string): Promise<void>; stopProximityScan(): Promise<void>;
  onMessage(callback: (message: MeshMessage) => void): () => void;
  onPeerUpdate(callback: (peers: Peer[]) => void): () => void;
  onSignalUpdate(callback: (signal: SignalData) => void): () => void;
  onAcknowledgement(callback: (ack: Acknowledgement) => void): () => void;
  onStatusChanged(callback: (status: MeshStatus) => void): () => void;
  onError(callback: (error: MeshError) => void): () => void;
}
