# RELAY — Product Requirements & Build Plan

**Platform:** Android-first mobile application + Expo Web  
**Purpose:** Offline, decentralized emergency coordination  
**Scope:** Complete application, local data, GPS, sensory feedback and a simulated mesh; native BLE implementation supplied separately by the networking teammate.

## 1. Product idea

RELAY lets isolated communities coordinate assistance when internet and cellular services are unavailable. Smartphones exchange structured emergency information through a multi-hop network, rather than relying on a conventional chat system or a central server.

Users can request supplies, respond to other people's needs, report routes, broadcast distress and find participating devices. Each device keeps its own local copy of the information it has received.

**Target environment:** Remote, mountainous, cold and disaster-affected regions where connectivity, visibility and battery life can be limited.

**Core principles**
- Offline-first and decentralized; no accounts requiring internet, cloud database or central relay.
- Action-based interface, not direct messaging.
- GPS-assisted, never GPS-dependent.
- Minimal interaction, high contrast, large controls, low visual and battery overhead.
- One shared application for Android and browser; replaceable transport for mock, Docker simulation and BLE.
- Never imply that an alert was received, that rescue is underway or that a route is safe without supporting evidence.

## 2. Scope and priorities

| Priority | Features |
|---|---|
| P0 — core MVP | Onboarding, Home, SOS, Medical Aid, Food & Water, request lifecycle, local persistence, Mesh SDK, mock + WebSocket simulation |
| P1 — original concept | Explore Path, Find People, GPS, offline map, adaptive beeping and vibration, community activity and mesh monitor |
| P2 — proposed extensions | Shelter, standalone hazard reporting, additional power settings and diagnostics |

P0 and P1 together constitute the intended full demo. P2 screens should be added if core workflows are stable; they may be folded into map actions to keep Home simple. Native BLE is a separate integration milestone, not a simulated feature presented as real.

## 3. Feature-to-UI-to-functionality specification

| Feature | UI placement | Required functionality |
|---|---|---|
| SOS | Full-width primary Home action; persistent active-alert banner | Hold to activate, capture location when possible, broadcast, start optional audible beacon, show confirmed acknowledgements, cancel or resolve |
| Medical Aid | Home tile; reusable resource form | Request or offer supplies; quantity, urgency, location; accept, update and resolve requests |
| Food & Water | Home tile; same resource form | Request or offer essentials; quantity/unit, collection or drop-off point, status updates |
| Explore Path | Home tile and Map action | Choose route/landmarks, start exploration, optionally record GPS, report clear/blocked/hazardous/aborted, propagate report |
| Find People | Home tile | Select participating device or SOS sender, view shared location, scan direct BLE proximity, adaptive sound and vibration |
| Shelter (P2) | Map action or Home tile | Report location, capacity, available supplies; update status |
| Hazard (P2) | Map action or Home tile | Mark hazard type and location, add optional details, broadcast report |
| Activity | Bottom navigation | Filter community needs and personal requests; respond, update, resolve, inspect history |
| Map | Bottom navigation | Show local landmarks, recorded routes, alerts, shelters, hazards and shared positions |
| Mesh | Bottom navigation | Show direct peers, observed nodes, status, pending messages and available relay evidence |
| Settings | Header menu | Identity, neighbourhood, permissions, location sharing, sound, vibration, low-power preferences |

### 3.1 SOS

**Flow:** Hold SOS → save alert locally → attempt location fix and broadcast (do not block the alert while waiting for GPS) → optionally sound beacon → receive acknowledgements or offers → resolve/cancel → publish update.

- Hold for a configurable short duration (suggested 2 seconds) with visible progress and accessible alternative confirmation.
- Include sender ID, neighbourhood, urgency, timestamp and coordinates if available.
- If a location fix arrives later, publish an updated SOS location tied to the same alert ID.
- Show queued / transmitted / acknowledged separately from human assistance status.
- Receiving devices show a priority alert with Acknowledge and Offer Help actions; use local notification and distinct sensory feedback where permitted.
- Sender can mute the beacon without cancelling the SOS.
- Cancel/resolve updates should be relayed; a cancellation is not guaranteed to reach disconnected recipients immediately.
- Never announce that emergency services were contacted unless explicitly confirmed.

**Acceptance:** A creates SOS without internet; B receives it, C receives it through B, a confirmation reaches A when connectivity permits; duplicate messages do not duplicate alerts.

### 3.2 Medical Aid and Food & Water

Use one reusable resource request form and detail screen.

- Request/offer mode, category, item, quantity/unit, urgency, neighbourhood, drop-off/collection point; optional notes.
- Location options: current GPS, map marker, manually named landmark.
- Offer Help records a responder and proposed location; distinguish commitment from delivery.
- Request owner or authorized participant confirms completion according to the agreed protocol.
- Show status timeline, responder, age and transmission status.
- Allow multiple offers; prevent duplicate resolution and handle conflicting updates deterministically.

**Acceptance:** A creates a need, C offers help via B, A sees the offer, completion propagates to reachable nodes. Reloading the app retains the request.

### 3.3 Explore Path

- Select origin and destination using landmarks or locally known coordinates.
- Start exploration; show elapsed time and GPS availability.
- Record a lightweight route only while the user explicitly explores; simplify points before transmission.
- Report result: clear at time of observation, blocked, hazardous or aborted.
- Share route/segment ID, outcome, reporter, timestamp and optional track.
- Unknown routes remain unverified; reported clear routes become visible/highlighted, not guaranteed safe.
- Show report age, uncertainty and conflicting reports; allow stale reports to revert to unverified.

**Acceptance:** A reports a route; other reachable devices update the same route without downloading an online map.

### 3.4 Find People

- Search for a participating device, public discovery identifier or distress sender; do not imply detection of people without devices.
- If a shared coordinate exists, display it and its age/accuracy; optionally calculate straight-line distance (not a navigable route).
- When within direct radio range, use RSSI samples to indicate weak/moderate/strong signal and a smoothed trend.
- Pulse audio and vibration more frequently as signal strengthens; stop when signal is lost or search ends.
- Allow sound-only, vibration-only, both or neither; always provide a visual indicator.
- Do not present RSSI as precise distance, bearing or radar position. Relayed messages do not provide direct proximity to the original sender.
- In simulation, provide clearly labelled synthetic signal values and a control to vary them.

**Acceptance:** Changing simulated RSSI changes pulse cadence and visual signal; leaving the screen or pressing Stop releases the scan and feedback resources.

### 3.5 Offline map, shelters and hazards

- Locally stored coordinate/landmark graph rendered via SVG, with pan/zoom and markers.
- If no real basemap is loaded, label it as a schematic or local map; do not fabricate geographic detail.
- GPS points, discovered route geometry, shared resource points, SOS and shelters; locations are optional.
- Legend and timestamps; distinguish reported clear / unknown / blocked / hazard.
- Shelter form: name, location, capacity, availability, observations; report age.
- Hazard form: location/landmark, type, description and time; permit updated reports.
- No external map APIs or tile downloads during operation.

### 3.6 Community activity and mesh monitor

- Activity filters: All, Urgent, Mine, Open, In Progress, Resolved; group by neighbourhood if useful.
- Request card: type, urgency, neighbourhood, summary, status, freshness; one contextual action.
- Mesh monitor: direct peers, discovered/known nodes, pending messages, last successful sync, observed relay history and errors.
- Show unknown statistics as unavailable; topology must be derived from actual simulated/native observations, not fabricated.
- On disconnect, clearly show offline/queued; reconnect and process pending items idempotently.

## 4. UI design and alignment

### 4.1 Visual system

| Token | Value |
|---|---|
| Canvas | #000000 pure black |
| Surface | #0A0A0A |
| Primary text | #FFFFFF |
| Secondary text | #A3A3A3 |
| Divider/border | #303030 |
| Emergency | #FF4444 |
| Warning | #FBBF24 |
| Success | #4ADE80 |
| Primary type | Space Grotesk, locally bundled |
| Technical type | JetBrains Mono, locally bundled |
| Icons | Lucide outlined icons |
| Corner radius | 6–8 dp |
| Screen padding | 16 dp; 8 dp spacing grid |
| Touch target | At least 48 × 48 dp |
| Layout | Android mobile portrait first; responsive width, safe areas |

Use white text and outlined controls, reserving filled or strongly accented components for primary actions and emergencies. Color must not be the only status signal. Use labels with icons; avoid decorative illustrations, gradients, shadows, filler copy and continuous animations. Keep navigation and important actions reachable with one hand. Pure black can reduce display power on OLED/AMOLED; LCD savings are not assumed.

### 4.2 Navigation and component rules

Four persistent tabs on top-level screens: **Home | Map | Activity | Mesh**. Settings is accessed via Home header. Detail/form screens use stack navigation with Back; active SOS remains accessible. Do not keep the bottom bar over a form's submit button or system keyboard.

Components: ScreenHeader, MeshStatusStrip, SOSButton, ActionTile, RequestCard, StatusBadge, LocationPicker, QuantityStepper, UrgencySelector, PrimaryButton, SignalMeter, MapLegend, EmptyState, ErrorState, ActiveSOSBanner.

Use native safe-area insets, accessible labels, scalable text, scrollable content, and bottom CTA padding. For desktop browser testing, center a mobile-width column (suggested max 480 px); allow full width on small screens. No fake system clock or signal icons in Android UI.

### 4.3 Home wireframe

```text
+--------------------------------------+
| RELAY                         [Menu] |
| Neighbourhood A                      |
|--------------------------------------|
| MESH ACTIVE             Battery 82%  |
| 04 direct peers    Last sync 12s ago |
|--------------------------------------|
| +----------------------------------+ |
| |              SOS                 | |
| |         Hold to activate         | |
| +----------------------------------+ |
| +---------------+ +----------------+ |
| | Medical Aid   | | Food & Water   | |
| +---------------+ +----------------+ |
| +---------------+ +----------------+ |
| | Explore Path  | | Find People    | |
| +---------------+ +----------------+ |
| +---------------+ +----------------+ |
| | Shelter*      | | Report Hazard* | |
| +---------------+ +----------------+ |
| Priority alerts                      |
| Medical need / Neighbourhood B       |
| HIGH • Open               [Respond]  |
|--------------------------------------|
|  Home      Map     Activity    Mesh  |
+--------------------------------------+
```

*P2 tiles can instead live on Map. Keep SOS and four original action tiles visible before optional actions. Example values are illustrative.*

### 4.4 Other screen wireframes

```text
SOS                                 RESOURCE REQUEST
+---------------------------+        +---------------------------+
| < SOS ACTIVE              |        | < Medical Aid             |
| ! Distress signal active  |        | [ Request ] [ Offer ]     |
| Location / time / accuracy|        | Item [ First aid kit  v ] |
| Queued / transmitted      |        | Quantity [−] 2 [+]        |
| Acknowledgements: 0       |        | [Normal] [High] [Critical]|
| Helpers: none confirmed   |        | Drop-off / landmark       |
| [Mute beacon]             |        | [GPS] [Map] [Manual]      |
| [Cancel emergency]        |        | Notes (optional)          |
+---------------------------+        | [Broadcast request]       |
                                     +---------------------------+

FIND PEOPLE                         EXPLORE PATH
+---------------------------+        +---------------------------+
| < Find People             |        | < Explore Path            |
| Device [Select]           |        | From [Landmark A]         |
| Last location / age       |        | To   [Landmark D]         |
| Direct signal only        |        | [Start exploration]       |
| [########----] Strong    |        | Elapsed / GPS status      |
| Trend: getting closer     |        | Local route preview       |
| Sound [On] Haptics [On]    |        | [Reported clear]          |
| [Stop search]             |        | [Blocked] [Hazard]        |
+---------------------------+        | [Abort exploration]       |
                                     +---------------------------+

MAP                                 ACTIVITY
+---------------------------+        +---------------------------+
| Map                [+][−] |        | Community activity        |
| A ====== B [SOS!]         |        | All | Urgent | Mine       |
| |        |                |        | Medical • HIGH • OPEN     |
| YOU ---- C ---- D         |        | Neighbourhood B / 2 kits  |
|          X     Shelter    |        | [ Offer help ]            |
| === reported clear        |        |---------------------------|
| --- unverified, X hazard  |        | Food • In progress        |
| [Explore] [Report hazard] |        | [ Details ]               |
| Home Map Activity Mesh    |        | Home Map Activity Mesh    |
+---------------------------+        +---------------------------+

MESH                                REQUEST DETAILS
+---------------------------+        +---------------------------+
| Mesh • Simulation / BLE  |        | < Medical request         |
|       B ----- C           |        | Urgency / owner / age     |
|      /        |           |        | Resource / quantity       |
|   YOU ------- D           |        | Drop-off / GPS accuracy   |
| Direct peers / known nodes|        | Status timeline           |
| Pending / last sync       |        | Responder / location      |
| Recent relay events       |        | [Offer / Update / Resolve]|
| Home Map Activity Mesh    |        +---------------------------+
+---------------------------+
```

Onboarding: a short flow for device alias, neighbourhood, permission explanations and completion. Settings: grouped rows for identity, location sharing, sound/vibration, power mode, transport mode (developer/demo only), diagnostics and permission status.

## 5. Sensory feedback and accessibility

| Trigger | Sound | Haptics |
|---|---|---|
| SOS activated | Optional repeating beacon | Strong confirmation |
| Incoming SOS | Distinct local alert if permitted | Distinct repeat pattern |
| Receipt confirmed | Optional short tone | Short double pulse |
| Find People | Variable-frequency beeps | Variable-frequency pulses |
| Need accepted/resolved | Optional tone | Short confirmation |
| Hazard alert | Optional warning | Warning pattern |
| Connection change | Silent by default | Optional subtle pulse |

For proximity, a suggested starting cadence is weak 1.5s, moderate 0.9s, strong 0.45s between short pulses; smooth fluctuations and cap repetition. These are UX defaults, not calibrated distance thresholds. Use expo-audio, expo-haptics and React Native Vibration; browser feedback depends on hardware/browser and may not work until a user gesture. Native background alarms require separate implementation and testing. Stop timers/audio/vibration on cancellation, screen exit or loss of direct signal. Respect settings, accessibility and platform restrictions.

Provide large type/TalkBack labels, non-color-only states and alternatives to long press, sound or vibration. Do not rely on any single sensory channel.

## 6. Data model and synchronization

Minimum entities: DeviceIdentity, Neighbourhood, Request, Response, SOSAlert, PathReport, Hazard, Shelter, Landmark, Message, Peer, Settings.

Every synchronized record has a stable ID, origin node ID, creation/update time, version and relevant status. Location is nullable and includes latitude, longitude, optional altitude, accuracy and captured timestamp. Use IDs rather than names to reference entities.

Separate two state machines:
- **Business state:** open → accepted → in progress → resolved; cancelled/expired as alternatives.
- **Transmission state:** saved/queued → transmitted → confirmed if supported; failed/retry or unconfirmed otherwise.

Persist incoming/outgoing events before marking them applied. Handle duplicates by message ID; reject invalid/oversized messages; apply deterministic version/conflict rules agreed with the networking teammate. Keep cancellation and resolution events so stale replays do not reopen requests. Do not rely solely on wall clocks for ordering; clocks may differ.

## 7. Networking contract

The frontend owns application logic and defines a shared typed interface. The teammate owns native scanning, advertising, packet encoding/fragmentation, relay protocol, background transport, security and persistent forwarding queues.

```ts
type LocationFix = {
  latitude: number; longitude: number;
  altitude?: number; accuracy?: number; timestamp: number;
};
type MeshMessage = {
  id: string; senderId: string; recipientId?: string;
  type: string; createdAt: number; expiresAt?: number;
  priority: 'normal' | 'urgent' | 'sos';
  payload: unknown; // validate against the message type
};
type Unsubscribe = () => void;

interface MeshTransport {
  initialize(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  broadcast(message: MeshMessage): Promise<void>;
  sendTo(peerId: string, message: MeshMessage): Promise<void>;
  acknowledge(messageId: string): Promise<void>;
  getPeers(): Promise<Peer[]>;
  getStatus(): Promise<MeshStatus>;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  startProximityScan(peerId: string): Promise<void>;
  stopProximityScan(): Promise<void>;
  onMessage(cb: (message: MeshMessage) => void): Unsubscribe;
  onPeerUpdate(cb: (peers: Peer[]) => void): Unsubscribe;
  onSignalUpdate(cb: (signal: SignalData) => void): Unsubscribe;
  onAcknowledgement(cb: (ack: AckData) => void): Unsubscribe;
  onStatusChanged(cb: (status: MeshStatus) => void): Unsubscribe;
  onError(cb: (error: MeshError) => void): Unsubscribe;
}
```

Illustrative interface: define Peer, MeshStatus, SignalData, AckData and MeshError in shared types. A successful broadcast promise means locally accepted for transmission, not end-to-end delivery. Events must identify direct versus indirect peers, report available capability flags and distinguish human response from transport receipt. Native adapter should explicitly return unavailable until implemented; never silently fake BLE. Provide application services such as sos.activate(), requests.create(), requests.accept(), requests.resolve(), exploration.reportResult(), people.startSearch().

Protocol requirements for teammate: unique IDs, deduplication, hop limit, expiry, store-and-forward, acknowledgement messages, priority and retry limits, persistent queues, neighbour rediscovery, privacy/authentication and conflict handling. Acknowledgements can return via any available route; avoid requiring acknowledgements from every node.

## 8. Technology stack and setup

Expo + React Native + TypeScript, Metro (not Vite), Expo Router, StyleSheet, Zustand, SQLite on Android, IndexedDB on web, npm, Git. Native integration via Expo Modules API/Kotlin; no BLE package selected until teammate agrees on protocol. Browser client uses built-in WebSocket, Node simulator uses ws. No Express, ORM, cloud, Tailwind or heavy UI framework.

```bash
npx create-expo-app@latest relay
cd relay
npx expo install react-dom react-native-web @expo/metro-runtime
npx expo install expo-dev-client react-native-svg expo-font expo-audio expo-haptics expo-notifications expo-battery expo-location expo-crypto expo-sqlite
npm install zustand lucide-react-native
mkdir simulator
cd simulator
npm init -y
npm install ws
cd ..
```

Retain template dependencies (expo, react, react-native, expo-router, react-native-safe-area-context, react-native-screens, expo-linking, expo-constants, expo-status-bar, TypeScript and React types, plus version-matched required peers). Use Expo's installer for native packages; commit lockfiles. Node LTS/npm, Git and Docker Compose are local tooling; Android Studio/SDK and Gradle are needed for native builds.

```bash
npx expo start --web          # browser development
npx expo run:android         # local Android development build
docker compose up --build   # after simulator is implemented
```

## 9. Repository layout

```text
relay/
├── app/                     # Expo Router tabs and stack routes
├── assets/                  # fonts and local audio
├── src/
│   ├── components/          # reusable UI
│   ├── theme/               # tokens, typography
│   ├── features/            # sos, requests, paths, people, map, mesh
│   ├── services/            # application actions and GPS/feedback
│   ├── store/               # Zustand state
│   ├── storage/             # SQLite native / IndexedDB web adapters
│   └── mesh/                # interface, types, factory, transports
│       └── transports/      # mock, websocket, ble.native, ble.web
├── shared/                  # versioned messages, types, validation
├── modules/                 # future relay-ble Expo native module
├── simulator/               # Node/ws peer engine + topology config
├── Dockerfile
├── docker-compose.yml
└── docs/
```

Use platform-specific imports for unavailable native functionality. Keep storage, feedback and location behind interfaces. Do not import native-only modules into the web bundle.

## 10. Docker simulation and final demonstration

Each container is one independent node with its own ID, local state and configured neighbours. Serve the same exported Expo Web frontend to each browser instance, connecting to that node's WebSocket endpoint. Use separate published ports and browser storage origins, e.g. localhost:3001 through :3004. Container-to-container communication uses Docker service names; enforce allowed neighbours inside the simulator instead of allowing a global broadcast.

```text
Browser A     Browser B     Browser C     Browser D
    |             |             |             |
  Node A  <-->  Node B  <-->  Node C  <-->  Node D
```

Implement actual hop-by-hop forwarding over configured links, deduplication, hop/expiry limits and local queuing for simulation. Include developer-only controls for link disconnect/reconnect and synthetic RSSI. No central application authority. Clearly label mode as Simulation; WebSocket hops are not physical BLE.

Demo sequence:
1. Open four mobile-sized browser windows and show their distinct identities.
2. A requests medical aid; D receives via B/C, offers assistance; A sees returned offer.
3. Resolve need and verify all reachable nodes update.
4. Disable B–C link, create a new request, reconnect and show queued forwarding.
5. Create SOS, show receipt/response and cancellation.
6. Report a route and verify map updates; vary RSSI to demonstrate adaptive beeps/vibration.
7. Show relay evidence and APK/native integration boundary honestly.

## 11. Implementation sequence

| Phase | Work | Exit criteria |
|---|---|---|
| 1 — Foundation | Expo project, dependencies, theme, reusable components, tabs, onboarding | Web opens in mobile viewport; Android shell builds |
| 2 — Contracts | Shared message/event types, transport interface, storage adapters, services | Mock transport and local data work; no native-only web imports |
| 3 — Core workflows | Home, SOS, reusable resource form, detail and activity screens | Create → accept → resolve works; state survives restart |
| 4 — Location & sensory | Permissions, GPS, audio, haptics, search screen | No-fix fallback, cancellable pulses, distinct SOS feedback |
| 5 — Map & exploration | Local graph, location markers, route outcome reports; P2 extensions if stable | Received reports update map; timestamps and uncertainty displayed |
| 6 — Simulator | Independent Node/ws containers, topology, hopping, retry, events | Multi-hop and partition/reconnect tests pass |
| 7 — Integration | Mesh monitor, status synchronization, browser capability fallbacks, native adapter placeholder | Actual observed simulation events power UI |
| 8 — Verification | Accessibility, mobile layouts, offline/battery behaviour, APK build, demo rehearsal | Acceptance checklist passes; known limitations documented |
| 9 — Native BLE handoff | Teammate supplies native engine, Expo module and background service | Physical Android devices tested for advertising, scanning, forwarding and permissions |

Phases 2 and 6 may be developed independently once the message and transport contract is agreed. Do not implement the actual BLE protocol in the frontend deliverable.

## 12. Quality, permissions and release checklist

- [ ] All five original actions available from Home; P2 scope clearly labelled.
- [ ] UI fits narrow mobile viewports, safe areas, keyboard, large text and screen readers.
- [ ] GPS denial, no fix, stale fix and inaccurate fix handled without blocking SOS.
- [ ] Notifications, sound and vibration respect consent and platform limitations.
- [ ] State persists across refresh/app restart; duplicate messages remain idempotent.
- [ ] Disconnection/reconnection, relay limits, conflicting updates and cancellation tested.
- [ ] Separate UI and transport truth: no invented peers, acknowledgements or network reach.
- [ ] Local maps work without external tile/API calls; location sharing is opt-in.
- [ ] APK builds locally; custom native modules require Expo development builds, not Expo Go alone.
- [ ] Physical tests cover screen-off/background operation, actual BLE/RSSI, alarms and power drain before real deployment.
- [ ] Demo labels simulated radio/link data; test alerts do not imply contact with real emergency services.
- [ ] Document unsupported permissions, device capabilities and security limitations.

**Limitations:** Browser/Expo Web validates application behaviour and simulated transport, not actual phone-to-phone BLE, background execution or battery performance. Native Android BLE and background SOS must be validated on devices; even native Android has permission, power and background constraints. This is a prototype, not a certified emergency service.

**Deliverable:** One Expo codebase with complete mobile workflows, local persistence, GPS-assisted map, sensory feedback, mock and Docker simulation transports, typed BLE integration contract and Android build support. Suggested layout dimensions, default pulse cadence and P2 prioritization are design decisions proposed for review.
