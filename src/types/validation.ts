import type { CoordinationRecord, LocationData, Peer, Snapshot } from './models';
function object(value: unknown): value is object { return value !== null && typeof value === 'object'; }
function text(value: unknown): value is string { return typeof value === 'string'; }
function optionalNumber(value: unknown) { return value === undefined || (typeof value === 'number' && Number.isFinite(value)); }
export function validLocation(value: unknown): value is LocationData {
  if (!object(value)) return false;
  const p = value as LocationData;
  return Number.isFinite(p.latitude) && Math.abs(p.latitude) <= 90 && Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180 && Number.isFinite(p.timestamp) && optionalNumber(p.altitude) && optionalNumber(p.accuracy) && (p.accuracy === undefined || p.accuracy >= 0);
}
export function validRecord(value: unknown): value is CoordinationRecord {
  if (!object(value)) return false;
  const r = value as CoordinationRecord;
  if (!text(r.id) || !text(r.ownerId) || !text(r.neighbourhoodId) || !text(r.title) || !text(r.description) || typeof r.demo !== 'boolean') return false;
  if (!Number.isInteger(r.version) || r.version < 1 || !Number.isFinite(r.createdAt) || !Number.isFinite(r.updatedAt) || !optionalNumber(r.expiresAt)) return false;
  if (!['request','sos','path','shelter','hazard'].includes(r.kind) || !['normal','high','critical'].includes(r.urgency)) return false;
  if (!['OPEN','ACCEPTED','IN_PROGRESS','RESOLVED','CANCELLED','EXPIRED','UNEXPLORED','EXPLORING','CLEAR','BLOCKED','HAZARDOUS','ABORTED'].includes(r.status) || !['QUEUED','TRANSMITTED','ACKNOWLEDGED','UNCONFIRMED','FAILED'].includes(r.delivery)) return false;
  if (!object(r.place) || !text(r.place.name) || (r.place.coordinates !== undefined && !validLocation(r.place.coordinates))) return false;
  if (!Array.isArray(r.history) || !r.history.every(h => object(h) && text(h.text) && text(h.actorId) && Number.isFinite(h.at))) return false;
  if (!Array.isArray(r.responses) || !r.responses.every(v => object(v) && text(v.id) && text(v.deviceId) && text(v.alias) && Number.isFinite(v.at) && ['offered','accepted','delivered'].includes(v.status))) return false;
  if (!Array.isArray(r.acknowledgements) || !r.acknowledgements.every(text)) return false;
  if (r.kind === 'request' && (!['medical','food'].includes(r.category ?? '') || !['request','offer'].includes(r.mode ?? '') || !Number.isInteger(r.quantity) || (r.quantity ?? 0) < 1 || !text(r.unit))) return false;
  if (r.kind === 'shelter' && (!Number.isInteger(r.capacity) || !Number.isInteger(r.occupancy) || (r.capacity ?? 0) < 1 || (r.occupancy ?? -1) < 0 || (r.occupancy ?? 0) > (r.capacity ?? 0))) return false;
  if (r.track !== undefined && (!Array.isArray(r.track) || !r.track.every(validLocation))) return false;
  return true;
}
function validPeer(value: unknown): value is Peer {
  if (!object(value)) return false;
  const p = value as Peer;
  return text(p.id) && text(p.alias) && text(p.neighbourhoodId) && typeof p.direct === 'boolean' && typeof p.available === 'boolean' && (p.rssi === null || Number.isFinite(p.rssi)) && (p.location === undefined || validLocation(p.location));
}
export function validSnapshot(value: unknown): value is Snapshot {
  if (!object(value)) return false;
  const s = value as Snapshot;
  if (s.schema !== 1 || !object(s.identity) || !text(s.identity.id) || !text(s.identity.alias) || !text(s.identity.neighbourhoodId) || typeof s.identity.onboarded !== 'boolean') return false;
  if (!object(s.preferences) || !['mock','ble','websocket'].includes(s.preferences.transport) || (s.preferences.relayEndpoint !== undefined && (typeof s.preferences.relayEndpoint !== 'string' || s.preferences.relayEndpoint.length > 200)) || (s.preferences.cloudSync !== undefined && typeof s.preferences.cloudSync !== 'boolean')) return false;
  if (![s.preferences.sound, s.preferences.vibration, s.preferences.shareLocation, s.preferences.notifications, s.preferences.lowPower].every(v => typeof v === 'boolean')) return false;
  return Array.isArray(s.records) && s.records.every(validRecord) && Array.isArray(s.peers) && s.peers.every(validPeer)
    && Array.isArray(s.landmarks) && s.landmarks.every(l => object(l) && text(l.id) && text(l.name) && text(l.neighbourhoodId) && validLocation(l.coordinates))
    && Array.isArray(s.neighbourhoods) && s.neighbourhoods.every(n => object(n) && text(n.id) && text(n.name))
    && Array.isArray(s.events) && s.events.every(e => object(e) && text(e.id) && text(e.text) && Number.isFinite(e.at) && Array.isArray(e.nodeIds) && e.nodeIds.every(text))
    && Array.isArray(s.outbox) && s.outbox.every(m => object(m) && text(m.id) && text(m.senderId) && m.type === 'record' && Number.isFinite(m.createdAt) && (m.hopCount === undefined || (typeof m.hopCount === 'number' && Number.isInteger(m.hopCount) && m.hopCount >= 0 && m.hopCount <= 32)) && (m.cloudSync === undefined || typeof m.cloudSync === 'boolean') && validRecord(m.payload))
    && Array.isArray(s.seenMessages) && s.seenMessages.every(text) && text(s.demoRevision) && text(s.demoSession);
}
