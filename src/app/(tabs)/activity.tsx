import { useState } from 'react';
import { useApp } from '@/store/app';
import { Choices, Empty, Label, Note, RecordCard, Screen, Card, age } from '@/components/relay/ui';
export default function ActivityScreen() {
  const data = useApp(s => s.data)!; const [filter, setFilter] = useState('All');
  const records = data.records.filter(r => filter === 'All' || (filter === 'Urgent' && r.urgency !== 'normal' && !['RESOLVED','CANCELLED','EXPIRED'].includes(r.status)) || (filter === 'Mine' && (r.ownerId === data.identity.id || r.responses.some(v => v.deviceId === data.identity.id))) || (filter === 'Open' && r.status === 'OPEN') || (filter === 'In Progress' && ['ACCEPTED','IN_PROGRESS','EXPLORING'].includes(r.status)) || (filter === 'Resolved' && r.status === 'RESOLVED')).sort((a,b) => b.updatedAt - a.updatedAt);
  return <Screen title="Community Activity" eyebrow="COORDINATION FEED"><Choices values={['All','Urgent','Mine','Open','In Progress','Resolved'].map(value => ({ value, label: value }))} selected={filter} onSelect={setFilter} /><Label>{records.length} LOCAL RECORDS</Label>{records.map(record => <RecordCard key={record.id} record={record} />)}{!records.length && <Empty text="No matching records. Create a request from Home or choose another filter." />}<Label>RECENT COORDINATION UPDATES</Label>{data.records.flatMap(r => r.history.slice(-2).map(h => ({ ...h, title: r.title, key: `${r.id}-${h.at}-${h.text}` }))).sort((a,b) => b.at - a.at).slice(0, 12).map(h => <Card key={h.key}><Note>{h.title} · {age(h.at)}</Note><Note>{h.text}</Note></Card>)}</Screen>;
}
