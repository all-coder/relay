import { useState } from 'react';
import { View } from 'react-native';
import type { Place } from '@/types/models';
import { demoEnabled, useApp } from '@/store/app';
import { getCurrentLocation, getLocationStatus, requestLocationPermission } from '@/services/location';
import { Button, Choices, Field, Label, Note } from './ui';
import { Schematic } from './schematic';
export function LocationPicker({ value, onChange }: { value: Place; onChange: (value: Place) => void }) {
  const landmarks = useApp(s => s.data?.landmarks ?? []); const [map, setMap] = useState(false);
  return <View style={{ gap: 12 }}><Label>DROP-OFF / COLLECTION LOCATION</Label><Choices values={landmarks.map(l => ({ label: l.name, value: l.id }))} selected={value.landmarkId ?? ''} onSelect={id => { const point = landmarks.find(l => l.id === id); if (point) onChange({ name: point.name, landmarkId: point.id, coordinates: point.coordinates }); }} />
    <Field label="LANDMARK OR LOCATION NAME" value={value.name} onChangeText={name => onChange({ name })} />
    <Button label="Use current location" onPress={async () => { if (!useApp.getState().data?.preferences.shareLocation) throw new Error('Enable location sharing in Settings first.'); if (!demoEnabled) await requestLocationPermission(); const fix = await getCurrentLocation(); if (fix) onChange({ name: fix.simulated ? 'Simulated position' : 'Current GPS position', coordinates: fix }); else throw new Error(getLocationStatus()); }} />
    <Button label={map ? 'Close map picker' : 'Select from schematic map'} onPress={() => setMap(!map)} />
    {map && <Schematic onSelectLandmark={id => { const point = landmarks.find(l => l.id === id); if (point) { onChange({ name: point.name, landmarkId: point.id, coordinates: point.coordinates }); setMap(false); } }} />}
    {value.coordinates && <Note>{value.coordinates.simulated ? 'SIMULATED' : 'GPS'} · {value.coordinates.latitude.toFixed(5)}, {value.coordinates.longitude.toFixed(5)} · Accuracy {value.coordinates.accuracy ?? 'unknown'} m</Note>}
  </View>;
}
