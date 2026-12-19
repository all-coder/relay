import { useState } from 'react';
import { router } from 'expo-router';
import type { LocationData } from '@/types/models';
import { Schematic } from '@/components/relay/schematic';
import { Button, Label, RecordCard, Screen } from '@/components/relay/ui';
import { useApp } from '@/store/app';
import { getCurrentLocation, getLocationStatus } from '@/services/location';
export default function MapScreen() {
  const [location, setLocation] = useState<LocationData | null>(null);
  const data = useApp(s => s.data)!;
  const unplaced = data.records.filter(r => !r.place.coordinates && !data.landmarks.some(l => l.id === r.place.landmarkId) && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status));
  return <Screen title="Offline Map" eyebrow="LOCAL KNOWLEDGE"><Schematic userLocation={location} /><Button label="Locate this device" onPress={async () => { const point = await getCurrentLocation(); setLocation(point); if (!point) throw new Error(getLocationStatus()); }} /><Button label="Explore a path" onPress={() => router.push('/explore')} /><Button label="Report hazard" onPress={() => router.push('/hazard')} /><Button label="Shelters & resources" onPress={() => router.push('/shelter')} />{unplaced.length > 0 && <Label>UNPLACED REPORTS · NAMED LOCATION ONLY</Label>}{unplaced.map(record => <RecordCard key={record.id} record={record} />)}</Screen>;
}
