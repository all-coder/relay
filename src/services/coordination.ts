import { commit, data, newId } from '@/store/app';
import { publish } from '@/mesh';
import type { BusinessStatus, CoordinationRecord, Place, RecordKind, Urgency } from '@/types/models';
import { terminalStatuses } from '@/types/models';
import { playConfirmationSound, vibrateConfirmation } from './feedback';
export interface NewRecord { kind: RecordKind; title: string; description: string; neighbourhoodId: string; urgency: Urgency; place: Place; category?: 'medical' | 'food'; mode?: 'request' | 'offer'; quantity?: number; unit?: string; capacity?: number; occupancy?: number; supplies?: string; fromId?: string; toId?: string }
async function ensureNeighbourhood(value: string): Promise<string> {
  const name = value.trim();
  if (!name) throw new Error('Select or enter a neighbourhood.');
  const existing = data().neighbourhoods.find(n => n.id === name || n.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  const id = newId();
  await commit(s => ({ ...s, neighbourhoods: [...s.neighbourhoods, { id, name, demo: false }] }));
  return id;
}
export function buildRecord(input: NewRecord): CoordinationRecord {
  if (!input.title.trim() || !input.neighbourhoodId.trim() || !input.place.name.trim()) throw new Error('Enter a name, neighbourhood and location.');
  if (input.kind === 'request' && (!input.quantity || input.quantity < 1 || input.quantity > 9999 || !Number.isInteger(input.quantity) || !input.unit?.trim())) throw new Error('Enter a whole quantity from 1 to 9999 and a unit.');
  if (input.kind === 'shelter' && (!Number.isInteger(input.capacity) || (input.capacity ?? 0) < 1 || !Number.isInteger(input.occupancy) || (input.occupancy ?? -1) < 0 || (input.occupancy ?? 0) > (input.capacity ?? 0))) throw new Error('Occupancy must be a whole number between zero and capacity.');
  const now = Date.now();
  return { ...input, title: input.title.trim(), id: newId(), ownerId: data().identity.id, createdAt: now, updatedAt: now, version: 1, demo: false, status: input.kind === 'path' ? 'EXPLORING' : 'OPEN', delivery: 'QUEUED', history: [{ at: now, actorId: data().identity.id, text: 'Created locally' }], responses: [], acknowledgements: [], beaconMuted: false, ...(input.kind === 'request' ? { expiresAt: now + 86400000 } : {}), ...(input.kind === 'path' ? { startedAt: now, track: [] } : {}) };
}
export async function createRecord(input: NewRecord): Promise<string> {
  const record = buildRecord(input);
  record.neighbourhoodId = await ensureNeighbourhood(input.neighbourhoodId);
  await publish(record); vibrateConfirmation(); void playConfirmationSound(); return record.id;
}
export function getRecord(id: string) { const record = data().records.find(r => r.id === id); if (!record) throw new Error('This record is no longer available.'); return record; }
export async function updateRecord(id: string, changes: Partial<CoordinationRecord>, text: string) {
  if (changes.neighbourhoodId !== undefined) changes = { ...changes, neighbourhoodId: await ensureNeighbourhood(changes.neighbourhoodId) };
  const record = getRecord(id); const now = Date.now();
  await publish({ ...record, ...changes, id: record.id, ownerId: record.ownerId, kind: record.kind, demo: record.demo, createdAt: record.createdAt, version: record.version + 1, updatedAt: now, delivery: 'QUEUED', acknowledgements: [], history: [...record.history, { at: now, actorId: data().identity.id, text }] });
}
export async function offerAssistance(id: string) {
  const record = getRecord(id); const identity = data().identity;
  if (record.ownerId === identity.id || terminalStatuses.includes(record.status) || record.responses.some(r => r.deviceId === identity.id)) return;
  await updateRecord(id, { responses: [...record.responses, { id: newId(), deviceId: identity.id, alias: identity.alias, at: Date.now(), status: 'offered' }] }, 'Assistance offered; delivery not confirmed');
}
export async function acceptResponder(id: string, responseId: string) {
  const record = getRecord(id);
  if (record.ownerId !== data().identity.id || record.status !== 'OPEN') throw new Error('Only the owner can accept a response on an open record.');
  if (!record.responses.some(r => r.id === responseId && r.status === 'offered')) throw new Error('Response unavailable.');
  await updateRecord(id, { status: 'ACCEPTED', responses: record.responses.map(r => r.id === responseId ? { ...r, status: 'accepted' } : r) }, 'Owner accepted assistance');
}
export async function transitionRecord(id: string, next: BusinessStatus) {
  const record = getRecord(id); const me = data().identity.id;
  const owner = record.ownerId === me;
  const responder = record.responses.some(r => r.deviceId === me && r.status === 'accepted');
  if (terminalStatuses.includes(record.status)) return;
  if (next === 'CANCELLED' && !owner) throw new Error('Only the owner can cancel.');
  if (next === 'IN_PROGRESS' && (!(owner || responder) || record.status !== 'ACCEPTED')) throw new Error('Accept assistance first.');
  if (next === 'RESOLVED' && (!owner || (record.kind === 'request' && record.status !== 'IN_PROGRESS'))) throw new Error('Only the owner can confirm completion after delivery is in progress.');
  if (!['CANCELLED','IN_PROGRESS','RESOLVED'].includes(next)) throw new Error('Unsupported transition.');
  await updateRecord(id, { status: next, responses: next === 'RESOLVED' ? record.responses.map(r => r.status === 'accepted' ? { ...r, status: 'delivered' } : r) : record.responses }, next === 'RESOLVED' ? 'Owner confirmed completion' : next.replaceAll('_', ' '));
  vibrateConfirmation(); void playConfirmationSound();
}
export async function expireRequests() {
  const now = Date.now();
  const expired = data().records.filter(r => r.kind === 'request' && r.expiresAt && r.expiresAt <= now && !terminalStatuses.includes(r.status));
  if (!expired.length) return;
  await commit(s => ({ ...s, records: s.records.map(r => expired.some(e => e.id === r.id) ? { ...r, status: 'EXPIRED', delivery: 'UNCONFIRMED', acknowledgements: [], version: r.version + 1, updatedAt: now, history: [...r.history, { at: now, actorId: s.identity.id, text: 'Request expired locally' }] } : r), outbox: s.outbox.filter(m => !expired.some(e => e.id === m.payload.id)) }));
}
