import { commit, data, useApp } from '@/store/app';
import type { BusinessStatus, LocationData } from '@/types/models';
import { createRecord, getRecord, updateRecord } from './coordination';
import { startLocationTracking, stopLocationTracking } from './location';
let track: LocationData[] = [];
let activeId: string | null = null;
let explorationGeneration = 0;
export async function startExploration(fromId: string, toId: string) {
  const generation = ++explorationGeneration;
  if (fromId === toId) throw new Error('Select different origin and destination.');
  if (data().records.some(r => r.kind === 'path' && r.ownerId === data().identity.id && r.status === 'EXPLORING')) throw new Error('Finish the current exploration first.');
  const from = data().landmarks.find(l => l.id === fromId); const to = data().landmarks.find(l => l.id === toId);
  if (!from || !to) throw new Error('Select known landmarks.');
  const id = await createRecord({ kind: 'path', title: `${from.name} → ${to.name}`, description: 'Route observations are time-specific and do not guarantee safety.', neighbourhoodId: from.neighbourhoodId, urgency: 'normal', place: { name: from.name, landmarkId: from.id }, fromId, toId });
  if (generation !== explorationGeneration) return id;
  await resumeExploration(id); return id;
}
export async function resumeExploration(id: string) {
  const record = getRecord(id);
  if (record.ownerId !== data().identity.id || record.status !== 'EXPLORING') throw new Error('No active local exploration.');
  activeId = id; track = [...(record.track ?? [])];
  await startLocationTracking(point => {
    if (activeId !== id || track.length >= 128) return;
    track.push(point);
    const points = [...track];
    void commit(s => ({ ...s, records: s.records.map(r => r.id === id && r.status === 'EXPLORING' ? { ...r, track: points } : r) })).catch(() => useApp.getState().notify('Route points could not be saved.'));
  });
}
export async function reportExploration(id: string, status: BusinessStatus) {
  const record = getRecord(id);
  if (record.ownerId !== data().identity.id || record.status !== 'EXPLORING' || !['CLEAR','BLOCKED','HAZARDOUS','ABORTED'].includes(status)) throw new Error('Exploration cannot be updated.');
  stopLocationTracking();
  const points = activeId === id ? [...track] : record.track ?? [];
  await updateRecord(id, { status, track: points }, `Route observation: ${status}. Conditions may change.`);
  activeId = null; track = [];
}
export function suspendExploration() { explorationGeneration++; stopLocationTracking(); }
