import { View } from 'react-native';
import { useApp } from '@/store/app';
import { Choices, Field, Label } from './ui';
export function NeighbourhoodPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const neighbourhoods = useApp(s => s.data!.neighbourhoods);
  const known = neighbourhoods.some(n => n.id === value);
  return <View style={{ gap: 12 }}>
    <Label>NEIGHBOURHOOD</Label>
    <Choices values={neighbourhoods.map(n => ({ value: n.id, label: n.name }))} selected={known ? value : ''} onSelect={onChange} />
    <Field label="OR ENTER A NEIGHBOURHOOD" value={known ? '' : value} onChangeText={onChange} />
  </View>;
}
