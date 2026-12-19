import { create } from 'zustand';
import * as Crypto from 'expo-crypto';
import config from '@/data/demo/generated.json';
import { readSnapshot, writeSnapshot } from '@/storage/storage';
import type { Snapshot, DemoData } from '@/types/models';
import { validSnapshot } from '@/types/validation';

export const demoEnabled = __DEV__ && config.enabled;
export const newId = () => Crypto.randomUUID();
export function emptySnapshot(): Snapshot {
  return { schema: 1, identity: { id: newId(), alias: 'Local device', neighbourhoodId: '', onboarded: false }, preferences: { sound: false, vibration: true, shareLocation: false, notifications: false, lowPower: false, transport: 'mock', relayEndpoint: '', cloudSync: false }, records: [], peers: [], landmarks: [], neighbourhoods: [], events: [], outbox: [], seenMessages: [], demoRevision: '', demoSession: '' };
}
interface AppState { data: Snapshot | null; ready: boolean; storageError: string | null; notice: string | null; replace: (data: Snapshot) => void; notify: (notice: string | null) => void }
export const useApp = create<AppState>(set => ({ data: null, ready: false, storageError: null, notice: null, replace: data => set({ data }), notify: notice => set({ notice }) }));
export function data(): Snapshot { const value = useApp.getState().data; if (!value) throw new Error('Local data is still loading.'); return value; }
let pending: Promise<void> = Promise.resolve();
let blocked = false;
let hydrating: Promise<void> | undefined;
export function save(): Promise<void> {
  const snapshot = JSON.stringify(data());
  pending = pending.catch(() => {}).then(async () => {
    if (blocked) throw new Error('Stored data could not be restored. Reload after resolving storage access.');
    try { await writeSnapshot(snapshot); useApp.setState({ storageError: null }); }
    catch (error) { useApp.setState({ storageError: error instanceof Error ? error.message : 'Storage failed. Changes are only in memory.' }); throw error; }
  });
  return pending;
}
export async function commit(update: (current: Snapshot) => Snapshot): Promise<void> { useApp.getState().replace(update(data())); await save(); }
export function hydrate(): Promise<void> {
  hydrating ??= restore();
  return hydrating;
}
async function restore(): Promise<void> {
  if (useApp.getState().ready) return;
  try {
    const raw = await readSnapshot();
    const stored: unknown = raw ? JSON.parse(raw) : emptySnapshot();
    if (!validSnapshot(stored)) throw new Error('Unsupported or damaged local storage. Existing data was preserved.');
    let state: Snapshot = stored;
    if (!demoEnabled) {
      const records = state.records.filter(r => !r.demo);
      // Keep a local copy of places explicitly referenced by genuine user work.
      const referencedLandmarks = new Set(records.flatMap(r => [r.place.landmarkId, r.fromId, r.toId]));
      const landmarks = state.landmarks.filter(l => !l.demo || referencedLandmarks.has(l.id)).map(l => ({ ...l, demo: false }));
      const referencedNeighbourhoods = new Set([state.identity.neighbourhoodId, ...records.map(r => r.neighbourhoodId), ...landmarks.map(l => l.neighbourhoodId)]);
      state = { ...state, records, peers: state.peers.filter(r => !r.demo), landmarks, neighbourhoods: state.neighbourhoods.filter(r => !r.demo || referencedNeighbourhoods.has(r.id)).map(n => ({ ...n, demo: false })), events: state.events.filter(r => !r.demo), outbox: state.outbox.filter(m => !m.payload.demo), demoRevision: '' };
    } else if (state.demoRevision !== config.revision && config.data) {
      const fixture = config.data as unknown as DemoData;
      const merge = <T extends { id: string }>(old: T[], incoming: T[]): T[] => [...old, ...incoming.filter(item => !old.some(existing => existing.id === item.id))];
      state = { ...state, records: merge(state.records, fixture.records), peers: merge(state.peers, fixture.peers), landmarks: merge(state.landmarks, fixture.landmarks), neighbourhoods: merge(state.neighbourhoods, fixture.neighbourhoods), events: merge(state.events, fixture.events), outbox: merge(state.outbox, fixture.outbox), demoRevision: config.revision, preferences: { ...state.preferences, transport: 'mock' } };
    }
    if (demoEnabled && state.demoSession !== config.session) state = { ...state, demoSession: config.session, preferences: { ...state.preferences, transport: 'mock' } };
    useApp.setState({ data: state }); await save();
  } catch (error) {
    blocked = true;
    useApp.setState({ data: useApp.getState().data ?? emptySnapshot(), storageError: error instanceof Error ? error.message : 'Local storage unavailable.' });
  } finally { useApp.setState({ ready: true }); }
}
