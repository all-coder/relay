import { useState } from 'react';
import { router } from 'expo-router';
import { useApp } from '@/store/app';
import type { CoordinationRecord, Place, Urgency } from '@/types/models';
import { createRecord, updateRecord } from '@/services/coordination';
import { Button, Card, Choices, Field, Label, Note, RecordCard, Screen } from '@/components/relay/ui';
import { LocationPicker } from '@/components/relay/location-picker';
import { NeighbourhoodPicker } from '@/components/relay/neighbourhood-picker';
export function ReportForm({ kind }: { kind: 'shelter' | 'hazard' }) {
  const data = useApp(s => s.data)!; const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState(kind === 'shelter' ? '' : 'Rockfall'); const [description, setDescription] = useState('');
  const [place, setPlace] = useState<Place>({ name: '' }); const [urgency, setUrgency] = useState<Urgency>('high');
  const [neighbourhood, setNeighbourhood] = useState(data.identity.neighbourhoodId); const [capacity, setCapacity] = useState('20'); const [occupancy, setOccupancy] = useState('0'); const [supplies, setSupplies] = useState('');
  function edit(record: CoordinationRecord) { setEditing(record.id); setTitle(record.title); setDescription(record.description); setPlace(record.place); setUrgency(record.urgency); setNeighbourhood(record.neighbourhoodId); setCapacity(String(record.capacity ?? 20)); setOccupancy(String(record.occupancy ?? 0)); setSupplies(record.supplies ?? ''); }
  return <Screen title={kind === 'shelter' ? 'Shelter' : 'Report Hazard'} eyebrow={editing ? 'UPDATE LOCAL OBSERVATION' : 'COMMUNITY OBSERVATIONS'} back>
    {kind === 'hazard' && <Choices values={['Rockfall','Flooding','Unstable slope','Fallen trees','Other hazard'].map(value => ({ value, label: value }))} selected={title} onSelect={setTitle} />}
    <Field label={kind === 'shelter' ? 'SHELTER NAME' : 'HAZARD TYPE'} value={title} onChangeText={setTitle} />
    <NeighbourhoodPicker value={neighbourhood} onChange={setNeighbourhood} />
    <LocationPicker value={place} onChange={setPlace} />
    {kind === 'shelter' ? <><Field label="TOTAL CAPACITY" value={capacity} onChangeText={setCapacity} numeric /><Field label="CURRENT OCCUPANCY" value={occupancy} onChangeText={setOccupancy} numeric /><Field label="AVAILABLE RESOURCES" value={supplies} onChangeText={setSupplies} /></> : <><Label>SEVERITY</Label><Choices values={['normal','high','critical'].map(value => ({ value, label: value.toUpperCase() }))} selected={urgency} onSelect={value => setUrgency(value as Urgency)} /></>}
    <Field label="OBSERVATION NOTES" value={description} onChangeText={setDescription} multiline />
    <Button label={editing ? 'Save updated observation' : `Save & broadcast ${kind}`} tone="primary" onPress={async () => {
      if (!title.trim() || !neighbourhood.trim() || !place.name.trim()) throw new Error('Enter a name, neighbourhood and location.');
      const cap = Number(capacity); const occ = Number(occupancy);
      if (kind === 'shelter' && (!capacity.trim() || !occupancy.trim() || !Number.isInteger(cap) || !Number.isInteger(occ) || cap < 1 || cap > 100000 || occ < 0 || occ > cap)) throw new Error('Enter valid whole capacity and occupancy.');
      const input = { kind, title, description, urgency: kind === 'shelter' ? 'normal' as const : urgency, neighbourhoodId: neighbourhood, place, ...(kind === 'shelter' ? { capacity: cap, occupancy: occ, supplies } : {}) };
      let id = editing;
      if (id) await updateRecord(id, input, 'Local community observation updated'); else id = await createRecord(input);
      router.push({ pathname: '/request/[id]', params: { id } });
    }} />
    {editing && <Button label="Stop editing" onPress={() => { setEditing(null); setTitle(''); }} />}
    <Note>Community observations can become outdated. Availability and route safety are not guaranteed.</Note><Label>KNOWN {kind === 'shelter' ? 'SHELTERS' : 'HAZARDS'}</Label>
    {data.records.filter(r => r.kind === kind && !['CANCELLED','RESOLVED'].includes(r.status)).map(record => <Card key={record.id}><RecordCard record={record} /><Button label="Update local observation" onPress={() => edit(record)} /></Card>)}
  </Screen>;
}
