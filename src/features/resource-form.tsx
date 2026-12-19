import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Place, Urgency } from '@/types/models';
import { useApp } from '@/store/app';
import { createRecord } from '@/services/coordination';
import { Button, Card, Choices, Field, Label, Note, RecordCard, Screen, ui } from '@/components/relay/ui';
import { LocationPicker } from '@/components/relay/location-picker';
import { NeighbourhoodPicker } from '@/components/relay/neighbourhood-picker';
const medicalItems = ['First aid kit','Bandages','Antiseptic','Prescription medicine','Thermal blanket'];
const foodItems = ['Drinking water','Ready meals','Rice','Infant formula','Water filter'];
export function ResourceForm({ category }: { category: 'medical' | 'food' }) {
  const data = useApp(s => s.data)!;
  const [mode, setMode] = useState('request'); const [title, setTitle] = useState(category === 'medical' ? medicalItems[0] : foodItems[0]);
  const [quantity, setQuantity] = useState(1); const [unit, setUnit] = useState(category === 'medical' ? 'kits' : 'litres');
  const [urgency, setUrgency] = useState<Urgency>('normal'); const [neighbourhoodId, setNeighbourhood] = useState(data.identity.neighbourhoodId);
  const [place, setPlace] = useState<Place>({ name: '' }); const [description, setDescription] = useState('');
  return <Screen title={category === 'medical' ? 'Medical Aid' : 'Food & Water'} eyebrow="COMMUNITY RESOURCES" back>
    <Choices values={[{ value: 'request', label: 'Request supplies' },{ value: 'offer', label: 'Offer supplies' }]} selected={mode} onSelect={setMode} />
    <Label>RESOURCE</Label><Choices values={(category === 'medical' ? medicalItems : foodItems).map(label => ({ value: label, label }))} selected={title} onSelect={setTitle} /><Field label="ITEM NAME / TYPE" value={title} onChangeText={setTitle} />
    <Card><Label>QUANTITY</Label><View style={ui.between}><Button label="−" disabled={quantity <= 1} onPress={() => setQuantity(quantity - 1)} /><Text accessibilityLiveRegion="polite" style={ui.title}>{quantity}</Text><Button label="+" disabled={quantity >= 9999} onPress={() => setQuantity(quantity + 1)} /></View><Field label="UNIT" value={unit} onChangeText={setUnit} /></Card>
    <Label>URGENCY</Label><Choices values={['normal','high','critical'].map(value => ({ value, label: value.toUpperCase() }))} selected={urgency} onSelect={value => setUrgency(value as Urgency)} />
    <NeighbourhoodPicker value={neighbourhoodId} onChange={setNeighbourhood} />
    <LocationPicker value={place} onChange={setPlace} /><Field label="ADDITIONAL DETAILS (OPTIONAL)" value={description} onChangeText={setDescription} multiline />
    <Button label={mode === 'offer' ? 'Save & broadcast offer' : 'Save & broadcast request'} tone="primary" onPress={async () => { const id = await createRecord({ kind: 'request', category, mode: mode as 'request' | 'offer', title, quantity, unit, urgency, neighbourhoodId, place, description }); router.replace({ pathname: '/request/[id]', params: { id } }); }} />
    <Note>Saved locally first. Transmission and receipts are simulated. Requests expire after 24 hours.</Note><Label>RECENT COMMUNITY {category === 'medical' ? 'MEDICAL' : 'FOOD & WATER'}</Label>
    {data.records.filter(r => r.kind === 'request' && r.category === category).slice(0, 4).map(record => <RecordCard key={record.id} record={record} />)}
  </Screen>;
}
