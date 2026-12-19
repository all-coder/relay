import { data } from '@/store/app';
import { buildRecord, transitionRecord, updateRecord } from './coordination';
import { publish } from '@/mesh';
import { getCurrentLocation } from './location';
import { vibrateEmergency } from './feedback';
let activating = false;
export function getActiveSOS() { return data().records.find(r => r.kind === 'sos' && r.ownerId === data().identity.id && !['CANCELLED','RESOLVED','EXPIRED'].includes(r.status)); }
export async function activateSOS(): Promise<string | undefined> {
  const active = getActiveSOS(); if (active) return active.id; if (activating) return;
  activating = true;
  try {
    const record = buildRecord({ kind: 'sos', title: 'Emergency assistance needed', description: 'Local distress signal. No emergency services contacted.', neighbourhoodId: data().identity.neighbourhoodId || 'local', urgency: 'critical', place: { name: 'Location not yet available' } });
    await publish(record); vibrateEmergency();
    void getCurrentLocation().then(async fix => {
      const current = getActiveSOS();
      if (fix && current?.id === record.id && data().preferences.shareLocation) await updateRecord(record.id, { place: { name: fix.simulated ? 'Simulated position' : 'GPS position', coordinates: fix } }, 'Location attached');
    }).catch(() => {});
    return record.id;
  } finally { activating = false; }
}
export async function cancelSOS() { const record = getActiveSOS(); if (record) await transitionRecord(record.id, 'CANCELLED'); }
export async function resolveSOS() { const record = getActiveSOS(); if (record) await transitionRecord(record.id, 'RESOLVED'); }
export async function muteSOSBeacon() { const record = getActiveSOS(); if (record) await updateRecord(record.id, { beaconMuted: true }, 'Audible beacon muted locally'); }
export async function unmuteSOSBeacon() { const record = getActiveSOS(); if (record) await updateRecord(record.id, { beaconMuted: false }, 'Audible beacon enabled locally'); }
