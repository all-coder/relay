import { create } from 'zustand';
import { commit, data, newId, save, useApp } from '@/store/app';
import type { CoordinationRecord, MeshMessage } from '@/types/models';
import { terminalStatuses } from '@/types/models';
import { validRecord } from '@/types/validation';
import type { MeshStatus, MeshTransport, SignalData } from './interface';
import { MockTransport } from './transports/mock';
import { unavailableTransport } from './transports/unavailable';
import { WebSocketTransport } from './transports/websocket';
import { incomingFeedback, vibrateConfirmation } from '@/services/feedback';
import { showLocalNotification } from '@/services/notifications';
import { Platform } from 'react-native';
export const mockTransport = new MockTransport();
export const useMesh = create<{ status: MeshStatus | null; signal: SignalData | null }>(() => ({ status: null, signal: null }));
let transport: MeshTransport = mockTransport;
let subscriptions: (() => void)[] = [];
let sending = false;
let flushRequested = false;
let transportWork: Promise<void> = Promise.resolve();
export function getTransport(): MeshTransport { return transport; }
function notice(error: unknown) { useApp.getState().notify(error instanceof Error ? error.message : 'Transport error.'); }
async function log(text: string, nodeIds: string[] = []) {
  await commit(s => ({ ...s, events: [{ id: newId(), at: Date.now(), text, nodeIds, demo: transport === mockTransport }, ...s.events].slice(0, 150) }));
}
export function selectTransport(mode = data().preferences.transport): Promise<void> {
  transportWork = transportWork.catch(() => {}).then(() => applyTransport(mode));
  return transportWork;
}
async function applyTransport(mode: 'mock' | 'ble' | 'websocket'): Promise<void> {
  subscriptions.forEach(off => off()); subscriptions = []; await transport.stop(); useMesh.setState({ signal: null });
  const identity = data().identity;
  const endpoint = data().preferences.relayEndpoint?.trim()
    || (Platform.OS === 'android' ? 'ws://10.0.2.2:8787' : 'ws://localhost:8787');
  const bleReason = mode === 'ble' ? (await unavailableTransport('ble').getStatus()).reason : undefined;
  transport = mode === 'mock'
    ? mockTransport
    : new WebSocketTransport(endpoint, identity, bleReason ? `${bleReason}; using the configured WebSocket fallback.` : undefined);
  subscriptions = [
    transport.onStatusChanged(status => {
      const wasConnected = useMesh.getState().status?.connected;
      useMesh.setState({ status, ...(status.connected ? {} : { signal: null }) });
      if (status.connected && !wasConnected) void flushOutbox().catch(notice);
    }),
    transport.onPeerUpdate(peers => { void commit(s => ({ ...s, peers })).catch(notice); }),
    transport.onSignalUpdate(signal => useMesh.setState({ signal })),
    transport.onError(error => notice(error.message)),
    transport.onMessage(message => { void receiveMessage(message).catch(notice); }),
    transport.onAcknowledgement(ack => { void receiveAcknowledgement(ack.messageId, ack.peerId).catch(notice); }),
  ];
  useMesh.setState({ status: await transport.getStatus() });
  if (mode === 'mock') mockTransport.setPeers(data().peers);
  try { await transport.initialize(); await transport.start(); } catch (error) { notice(error); }
  useMesh.setState({ status: await transport.getStatus() });
  // Receipts lost during a reload are retried under their original stable message IDs.
  await flushOutbox();
}
export function shutdownMesh(): Promise<void> {
  transportWork = transportWork.catch(() => {}).then(async () => { subscriptions.forEach(off => off()); subscriptions = []; await transport.stop(); });
  return transportWork;
}
export async function publish(record: CoordinationRecord): Promise<void> {
  const message: MeshMessage = { id: newId(), senderId: data().identity.id, type: 'record', createdAt: Date.now(), expiresAt: record.expiresAt, priority: record.urgency, cloudSync: data().preferences.cloudSync === true, payload: record };
  await commit(s => ({ ...s, records: [record, ...s.records.filter(r => r.id !== record.id)], outbox: [...s.outbox.filter(m => m.payload.id !== record.id), message] }));
  await flushOutbox();
}
export async function flushOutbox(): Promise<void> {
  if (sending) { flushRequested = true; return; }
  sending = true;
  try {
    if (!(await transport.getStatus()).connected) return;
    await save();
    const priority = { critical: 0, high: 1, normal: 2 };
    for (const queued of [...data().outbox].sort((a, b) => priority[a.priority] - priority[b.priority] || a.createdAt - b.createdAt)) {
      if (queued.expiresAt && queued.expiresAt <= Date.now()) {
        await commit(s => ({ ...s, outbox: s.outbox.filter(m => m.id !== queued.id), records: s.records.map(r => r.id === queued.payload.id && !terminalStatuses.includes(r.status) ? { ...r, status: 'EXPIRED', delivery: 'UNCONFIRMED' } : r) })); continue;
      }
      try {
        await transport.broadcast(queued);
        await commit(s => ({ ...s, records: s.records.map(r => r.id === queued.payload.id && r.version === queued.payload.version && r.delivery !== 'ACKNOWLEDGED' ? { ...r, delivery: 'TRANSMITTED' } : r) }));
        await log(`${transport === mockTransport ? 'Simulated' : 'Local'} transmission accepted; remote delivery unconfirmed`, [queued.senderId]);
      } catch (error) { notice(error); break; }
    }
  } finally { sending = false; if (flushRequested) { flushRequested = false; void flushOutbox().catch(notice); } }
}
async function receiveAcknowledgement(messageId: string, peerId: string) {
  const message = data().outbox.find(m => m.id === messageId); if (!message) return;
  await commit(s => ({ ...s, outbox: s.outbox.filter(m => m.id !== messageId), records: s.records.map(r => r.id === message.payload.id && r.version === message.payload.version ? { ...r, delivery: 'ACKNOWLEDGED', acknowledgements: [...new Set([...r.acknowledgements, peerId])] } : r) }));
  await log(`${transport === mockTransport ? 'Simulated transport' : 'Transport'} receipt; assistance not confirmed`, [peerId]); vibrateConfirmation();
}
export async function receiveMessage(message: MeshMessage) {
  if (!message || typeof message.id !== 'string' || typeof message.senderId !== 'string' || message.type !== 'record' || !Number.isFinite(message.createdAt) || (message.hopCount !== undefined && (!Number.isInteger(message.hopCount) || message.hopCount < 0 || message.hopCount > 32)) || (message.cloudSync !== undefined && typeof message.cloudSync !== 'boolean') || JSON.stringify(message).length > 65536 || !validRecord(message.payload)) throw new Error('Invalid or oversized incoming record.');
  if (data().seenMessages.includes(message.id)) { await transport.acknowledge(message.id); return; }
  if (message.expiresAt && message.expiresAt < Date.now()) return;
  const record = message.payload;
  const previous = data().records.find(r => r.id === record.id);
  if (previous) {
    const incomingActor = record.history[record.history.length - 1]?.actorId ?? record.ownerId;
    const previousActor = previous.history[previous.history.length - 1]?.actorId ?? previous.ownerId;
    const stale = record.version < previous.version || (record.version === previous.version && incomingActor <= previousActor);
    if (record.kind !== previous.kind || record.ownerId !== previous.ownerId || stale || (terminalStatuses.includes(previous.status) && !terminalStatuses.includes(record.status))) { await transport.acknowledge(message.id); return; }
  }
  await commit(s => ({ ...s, seenMessages: [...s.seenMessages, message.id].slice(-1000), records: [{ ...record, demo: previous?.demo ?? transport === mockTransport, delivery: 'UNCONFIRMED' }, ...s.records.filter(r => r.id !== record.id)] }));
  await log(`Incoming record applied locally${message.hopCount ? ` after ${message.hopCount} network hop${message.hopCount === 1 ? '' : 's'}` : ''}`, [message.senderId]);
  if (!previous && (record.kind === 'sos' || record.kind === 'hazard')) {
    incomingFeedback(record.kind);
    const detail = transport === mockTransport
      ? 'Local simulated community alert.'
      : (await transport.getStatus()).mode === 'websocket'
        ? 'Received through the local WebSocket simulation.'
        : 'Community alert received locally.';
    void showLocalNotification(record.title, detail);
  }
  await transport.acknowledge(message.id);
}
export async function setMockPeerAvailability(id: string, available: boolean) {
  mockTransport.setPeers(data().peers.map(p => p.id === id ? { ...p, available } : p));
  await log(available ? 'Mock peer discovered' : 'Mock peer lost', [id]);
}
export async function simulateIncomingSOS() {
  const peer = data().peers.find(p => p.available); if (!peer) throw new Error('Seed demo peers first.');
  const now = Date.now();
  const record: CoordinationRecord = { id: newId(), ownerId: peer.id, kind: 'sos', neighbourhoodId: peer.neighbourhoodId, title: `Exercise SOS · ${peer.alias}`, description: 'Simulated incoming distress signal.', createdAt: now, updatedAt: now, version: 1, demo: true, urgency: 'critical', status: 'OPEN', delivery: 'UNCONFIRMED', place: { name: 'Shared device position', coordinates: peer.location }, history: [{ at: now, actorId: peer.id, text: 'Mock alert created' }], responses: [], acknowledgements: [], beaconMuted: true };
  mockTransport.simulateIncoming({ id: newId(), senderId: peer.id, type: 'record', createdAt: now, priority: 'critical', payload: record });
}
