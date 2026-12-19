export type Urgency = 'normal' | 'high' | 'critical';
export type BusinessStatus = 'OPEN' | 'ACCEPTED' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED' | 'EXPIRED' | 'UNEXPLORED' | 'EXPLORING' | 'CLEAR' | 'BLOCKED' | 'HAZARDOUS' | 'ABORTED';
export type Delivery = 'QUEUED' | 'TRANSMITTED' | 'ACKNOWLEDGED' | 'UNCONFIRMED' | 'FAILED';
export type RecordKind = 'request' | 'sos' | 'path' | 'shelter' | 'hazard';
export interface LocationData { latitude: number; longitude: number; altitude?: number; accuracy?: number; timestamp: number; simulated?: boolean }
export interface Place { name: string; landmarkId?: string; coordinates?: LocationData }
export interface HistoryEntry { at: number; actorId: string; text: string }
export interface Response { id: string; deviceId: string; alias: string; at: number; status: 'offered' | 'accepted' | 'delivered' }
export interface CoordinationRecord {
  id: string; kind: RecordKind; ownerId: string; neighbourhoodId: string; title: string; description: string;
  createdAt: number; updatedAt: number; version: number; demo: boolean; urgency: Urgency;
  status: BusinessStatus; delivery: Delivery; place: Place; history: HistoryEntry[]; responses: Response[];
  category?: 'medical' | 'food'; mode?: 'request' | 'offer'; quantity?: number; unit?: string;
  expiresAt?: number; acknowledgements: string[]; beaconMuted?: boolean;
  fromId?: string; toId?: string; track?: LocationData[]; startedAt?: number;
  capacity?: number; occupancy?: number; supplies?: string;
}
export interface Neighbourhood { id: string; name: string; demo: boolean }
export interface Landmark { id: string; name: string; neighbourhoodId: string; coordinates: LocationData; demo: boolean }
export interface DeviceIdentity { id: string; alias: string; neighbourhoodId: string; onboarded: boolean }
export interface Preferences { sound: boolean; vibration: boolean; shareLocation: boolean; notifications: boolean; lowPower: boolean; transport: 'mock' | 'ble' | 'websocket'; relayEndpoint?: string; cloudSync?: boolean }
export interface Peer { id: string; alias: string; neighbourhoodId: string; direct: boolean; available: boolean; rssi: number | null; location?: LocationData; demo: boolean }
export interface NetworkEvent { id: string; at: number; text: string; nodeIds: string[]; demo: boolean }
export interface MeshMessage { id: string; senderId: string; recipientId?: string; type: 'record'; createdAt: number; expiresAt?: number; priority: Urgency; hopCount?: number; cloudSync?: boolean; payload: CoordinationRecord }
export interface DemoData { neighbourhoods: Neighbourhood[]; landmarks: Landmark[]; peers: Peer[]; records: CoordinationRecord[]; events: NetworkEvent[]; outbox: MeshMessage[] }
export interface Snapshot extends DemoData { schema: 1; identity: DeviceIdentity; preferences: Preferences; seenMessages: string[]; demoRevision: string; demoSession: string }
export const terminalStatuses: BusinessStatus[] = ['RESOLVED', 'CANCELLED', 'EXPIRED'];
