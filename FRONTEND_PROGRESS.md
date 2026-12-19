# Frontend Implementation Progress

## 1. Implementation Summary

The existing Expo SDK 58 starter now has a mobile coordination frontend, local workflows, platform persistence, a mock transport, a Docker-backed WebSocket node simulator and an optional LocalStack/DynamoDB event ledger. Expo Router screens are under `src/app/`; non-route code is outside that directory.

The active interface uses `#000000`, `#0A0A0A`, white text, thin borders, system sans/monospace fonts and limited emergency/status colors. Web retains a centred maximum width of 480 px. Scrollable forms, keyboard handling, safe areas, wrapping controls and minimum 48 dp primary button targets address compact phones in source. SVG markers also have a textual selection alternative.

**Evidence:** simulator unit/integration tests cover two-hop delivery, receipts, priority ordering, opted-in ledger writes and retry-queue recovery. App compilation and LocalStack runtime integration remain unverified. No claim is made about device behavior, physical BLE, background operation or actual rescue delivery.

## 2. Completed Screens

Every screen below has a source implementation. All require runtime verification.

| Screen | Route / source | Implemented behavior |
| --- | --- | --- |
| Onboarding | `/onboarding`, `src/app/onboarding.tsx` | Alias, neighbourhood, consent explanations and preferences |
| Home | `/`, `src/app/(tabs)/index.tsx` | Identity, mesh/battery strip, hold SOS, six actions, priority records |
| SOS | `/sos` | Local distress state, location, receipts/helpers, mute, cancel/resolve confirmation |
| Medical Aid | `/medical` | Shared request/offer form with medical options and recent records |
| Food & Water | `/food` | Same form with essentials and units |
| Explore Path | `/explore` | Origin/destination, known routes, schematic preview, elapsed time, optional tracking, outcome |
| Find People | `/people` | Known device selection, shared position, simulated direct signal, adaptive feedback |
| Shelter | `/shelter` | Report/update local capacity, occupancy, supplies and location observations |
| Report Hazard | `/hazard` | Type, severity, location, notes and local observation updates |
| Offline Map | `/map`, `src/app/(tabs)/map.tsx` | Schematic pan/zoom, markers, tracks, details and action links |
| Community Activity | `/activity`, `src/app/(tabs)/activity.tsx` | Six filters, record cards and recent history |
| Request Details | `/request/[id]` | Details for every coordination kind, responders, status actions and history |
| Mesh Monitor | `/mesh`, `src/app/(tabs)/mesh.tsx` | Direct topology, known peers, queue/receipts/events, demo controls |
| Settings | `/settings` | Identity, preferences, battery, transport selection, demo status |

Home, Map, Activity and Mesh use persistent tabs. Other screens use the root stack. Settings is available from Home. A root-level banner keeps the user's active SOS accessible from every screen. Invalid record identifiers receive an empty state with navigation back to Activity.

## 3. Implemented Frontend Functionality

**SOS:** the hold control accumulates visible progress over two seconds and has a separate tap/confirmation flow. `activateSOS()` saves a local record and queues it before attempting location. The six-second one-shot location limit does not block alert creation. Haptics respect preferences. The root owns the optional repeating audible beacon, so leaving the SOS screen does not cancel the alert. Muting changes the beacon preference independently of business status. Cancel/resolve confirmation creates a versioned update. An available later fix is attached only while that same local SOS is active and sharing remains enabled.

**Resources:** one `ResourceForm` supplies request/offer mode, editable resource type, quantity stepper, unit, urgency, neighbourhood, manual/GPS/map place and description. Valid inputs save locally and queue an update. Requests have a 24-hour expiry. A non-owner can offer assistance once; the owner accepts an offered responder. The owner or accepted responder can start progress; the owner confirms delivery and resolves. Owner cancellation is separate. Closed/expired records cannot reopen through local lifecycle actions. An offer does not automatically count as an accepted commitment or completed delivery.

**Local lifecycle:** `OPEN → ACCEPTED → IN_PROGRESS → RESOLVED`, with `CANCELLED` and `EXPIRED` alternatives. A minute-based expiry sweep also runs at startup. Business status and `QUEUED / TRANSMITTED / ACKNOWLEDGED / UNCONFIRMED / FAILED` are independent fields. Not all delivery enum variants have an automatic transition in this mock; transport exceptions leave work pending with a visible notice.

Transport receipt lists reset when a new local record version is published. A community member's manual SOS acknowledgement is a history entry, not an invented transport receipt. Typed neighbourhood names are registered as local catalogue entries so forms display names while records retain stable references.

**Exploration:** known landmarks and route selections create a distinct local exploration record. Elapsed time uses the saved start time. Optional foreground location samples are retained locally, capped at 128, and included in the final report. Reporting clear/blocked/hazardous/aborted updates the map and record history. Tracking stops on blur, background, completion, cancellation or sharing being disabled. A pending exploration can be reopened, reported or explicitly resumed. No automatic navigation or route safety assertion is made.

**Find People:** direct/indirect and unavailable devices are distinct. Only available direct mock peers produce proximity. Samples are smoothed with a 60/40 previous/current mix; trend describes signal changes, not a verified change in distance. Null/stale samples stop feedback. The visual rings are not directional radar. A direct signal is not inferred from relayed records.

**Map and observations:** SVG landmarks, record locations, shared peer positions, route links and collected tracks are projected onto a local schematic. Pan, bounded zoom, reset, marker selection, textual item selection and details are implemented. Legends distinguish reported clear and unverified/blocked/hazardous observations. Marker offsets separate overlaps and are not precise positions. Reports with only a named location appear in an unplaced list rather than a fabricated position. Shelter and hazard reports share a form and location picker. Local observation updates retain history, including updates to seeded reports. These are observations rather than authenticated ownership changes.

**Activity:** All, Urgent, Mine, Open, In Progress and Resolved filters work on local state. Mine includes owned records and records the device responded to. Other updates remain visible through record history. No chat subsystem is present.

## 4. Dummy Data

Central source: `src/data/demo/scenario.mjs`, exported `createScenario(now = Date.now())`.

Generated configuration/fixtures: `src/data/demo/generated.json`, initially disabled with `data: null`. No generated scenario has been materialized by executing a utility during this implementation.

The fictional mountain-valley response exercise contains:

| Entity | Fixture count |
| --- | ---: |
| Neighbourhoods | 5 |
| Mock devices | 10, plus the genuine local device identity |
| Resource requests/offers | 12 |
| SOS alerts | 3: two open, one resolved |
| Path observations | 8 |
| Landmarks | 8 |
| Shelters | 3 |
| Hazards | 4 |
| Initial network events | 18 |
| Initial queued message envelopes | 5, referencing queued resource/SOS/path records |

The 30 coordination records comprise the resource, SOS, path, shelter and hazard rows above. Responses and histories are embedded within records. Shared location fixes are attached to the ten peers and eight landmarks; records reference these same places. RSSI values are synthetic. Four peers are marked direct, of which three initially are available; indirect peers cannot be scanned for proximity.

Neighbourhood IDs, device IDs, record IDs, route endpoints, location references, responders and event node IDs come from the same builder. Stable `demo-*` identifiers and `demo: true` mark fixture provenance. Open, accepted, in-progress, resolved, cancelled and expired resources are included. SOS fixtures distinguish accepted help, an unaccepted offer and completed help. A full shelter and clear/blocked/unexplored/hazardous/aborted paths illustrate uncertainty and availability.

The initial 5-message queue follows the fixture's `QUEUED` records: resource indices 3, 7 and 11, SOS index 2, and path index 3. Runtime receipts and event counts can change immediately after startup. Counts in this section describe the fixture source, not observed execution.

## 5. Development Scripts

`package.json` adds only these script entries; existing scripts and dependencies remain intact:

| Script | File | Behavior |
| --- | --- | --- |
| `seed:demo` | `scripts/seed-demo.mjs` | Calls the central builder and atomically replaces generated fixture/config JSON |
| `clear:demo` | `scripts/clear-demo.mjs` | Atomically writes disabled config with no fixture data |
| `start:demo` | `scripts/start-demo.mjs` | Resolves the installed Expo CLI, seeds, then spawns Expo Web on port 8081 |
| `start:mesh` | `simulator/node.mjs` | Starts one loopback-only WebSocket node on port 8787 |
| `test:mesh` | `simulator/node.test.mjs` | Checks priority queue ordering and two-hop delivery with return receipts |

```bash
docker --context rootless exec -it relay-dev npm run start:demo
docker --context rootless exec relay-dev npm run seed:demo
docker --context rootless exec relay-dev npm run clear:demo
docker --context rootless exec -it relay-dev npx --no-install expo start --web --port 8081
```

Browser: **http://localhost:8081**.

Stop any existing server before starting another on port 8081. After changing seed configuration, restart Expo and reload each browser/native client. A regular startup respects the most recently written configuration; it is not an implicit clear operation.

Demo seeding/clearing/startup use Node built-ins only. The mesh node uses the pinned `ws` package. Expo startup reads the locally installed CLI metadata, checks that entry exists, seeds, inherits terminal output and forwards SIGINT/SIGTERM. Spawn/seeding failures produce a nonzero exit status. It invokes neither `npx` nor a custom server and does not download packages.

The script cannot directly modify IndexedDB or app-private SQLite. `hydrate()` performs client-side insertion/removal. A stable scenario revision prevents repeated insertion and preserves existing edits, queue outcomes and user records across reloads. A separate explicit seed session chooses mock transport once per seed operation without making every app reload silently override a user's subsequent BLE selection.

Clearing removes demo coordination records, demo peers, demo events and demo queue envelopes at the next client startup. Genuine records/preferences remain. A local copy of any fixture neighbourhood/landmark referenced by genuine records or identity is retained and promoted to non-demo provenance; its `simulated` coordinate label remains. To reset demo edits, clear and reload before seeding again. Production JS uses `__DEV__ && config.enabled`, so an enabled fixture file does not automatically seed a production app.

None of these utilities was executed.

The four-node Docker network is started separately with `docker compose up --build`. It binds host ports 8781–8784 to localhost and links four per-node WebSocket relays in a line. Each emulator selects its own port in Settings; Android emulators use `10.0.2.2`, while host browsers use `localhost`. Relay messages carry bounded hop counts, expiry and stable IDs; receipts travel back along the remembered reverse path. The simulator is unauthenticated, unencrypted, in-memory and strictly for a local demo.

## 6. Exposed Networking Interfaces

`src/mesh/interface.ts` defines `MeshTransport`, `MeshStatus`, `SignalData`, `Acknowledgement` and `MeshError`. `src/types/models.ts` defines `MeshMessage`, `Peer`, records and locations.

| Function | Parameters | Return / meaning |
| --- | --- | --- |
| `initialize()` | none | `Promise<void>`: adapter preparation, or explicit rejection |
| `start()` / `stop()` | none | `Promise<void>`: transport lifecycle; stop releases adapter timers/scans |
| `broadcast(message)` | `MeshMessage` | `Promise<void>`: locally accepted transmission attempt, not remote delivery |
| `sendTo(peerId, message)` | peer ID, envelope | `Promise<void>`: targeted local acceptance; mock checks direct availability |
| `acknowledge(messageId)` | received message ID | `Promise<void>`: adapter receipt action, separate from human help |
| `getPeers()` | none | `Promise<Peer[]>`: adapter's full known peer snapshot |
| `getStatus()` | none | `Promise<MeshStatus>`: mode, availability, connectivity, discovery, sync time, capabilities/reason |
| `startDiscovery()` / `stopDiscovery()` | none | `Promise<void>`: discovery lifecycle; mock requires connection |
| `startProximityScan(peerId)` | direct peer ID | `Promise<void>`: subscribe to direct signal observations |
| `stopProximityScan()` | none | `Promise<void>`: release proximity scan |

Subscriptions return `() => void`:

| Event registration | Callback payload |
| --- | --- |
| `onMessage(callback)` | `MeshMessage` |
| `onPeerUpdate(callback)` | `Peer[]` |
| `onSignalUpdate(callback)` | `{ peerId, rssi: number \| null, at, simulated, direct }` |
| `onAcknowledgement(callback)` | `{ messageId, peerId, simulated }` |
| `onStatusChanged(callback)` | `MeshStatus` |
| `onError(callback)` | `{ code, message }` |

`MeshMessage`: stable ID, sender ID, optional recipient ID, type `record`, creation time, optional expiry, urgency priority, optional simulated `hopCount`, optional per-message `cloudSync` consent and a serializable `CoordinationRecord` payload. The record's `ownerId` is distinct from the message's updating `senderId`. Existing record kind/owner cannot change through incoming updates.

`src/mesh/index.ts` exports:

- `getTransport(): MeshTransport` and `selectTransport(mode?): Promise<void>`; serialized selection shuts down and unsubscribes the prior adapter.
- `publish(record): Promise<void>`; writes record/outbox before calling the transport.
- `flushOutbox(): Promise<void>`; reconnect/manual retry using stable queued IDs. Latest local versions supersede older queued versions of that record.
- `receiveMessage(message): Promise<void>`; boundary validation, a 65,536-character serialized envelope limit, expiry and duplicate/version checks, persistence, local feedback and acknowledgement.
- `shutdownMesh(): Promise<void>`; unsubscribes and stops the adapter.
- `useMesh`; transient Zustand transport status and last signal.
- Demo operations `setMockPeerAvailability(id, available)` and `simulateIncomingSOS()`.

`MockTransport` in `src/mesh/transports/mock.ts` also exposes `setPeers(peers)`, `setSignal(peerId, rssi)`, `simulateIncoming(message)` and `simulateAcknowledgement(messageId, peerId)`. Developer controls use these explicit injection functions. Broadcast receipts are simulated after 1.8 seconds if a direct available mock peer exists. Receipts do not create helpers or complete requests. Discovery is an explicit simulation switch with manual peer injection, not background radio scanning. Samples are emitted every second while a scan is active. Stopping clears timers.

Incoming updates prefer a higher integer version; equal versions use the last history actor ID as a deterministic tie-breaker, with same-author equal-version replays ignored. Terminal business records cannot reopen. Applied message IDs are capped at 1,000. These are deliberately small local/mock rules, not a production conflict protocol or authentication system. Native integration must agree on authoritative actor/version semantics, terminal conflicts and durable deduplication.

## 7. BLE Integration Instructions

1. Implement `MeshTransport` in a platform-specific adapter such as `src/mesh/transports/ble.native.ts`, with a web counterpart reporting unavailable. Keep native module imports out of shared screens and web code.
2. Use the future Expo Modules API module to connect Android scanning/advertising and the teammate's engine. No native module, Kotlin code, BLE package or permissions engine was created in this phase.
3. Replace the `ble` selection in `applyTransport()` in `src/mesh/index.ts` with that adapter. Preserve application services and screen contracts.
4. Emit full peer snapshots with stable IDs, aliases, neighbourhood references, available/direct flags, nullable RSSI and shared positions with age/accuracy. Signal absence must emit `rssi: null`; relayed observations must not masquerade as direct radio samples.
5. Emit messages, receipts with peer/message IDs, status changes and structured errors. Update capabilities and `available` honestly. Report last sync only when supported by evidence.
6. Provide cleanup for every subscription, scan, native callback and stop operation. Map local queue acceptance and receipt semantics to this interface without treating broadcast resolution as remote delivery.
7. Integrate the engine's persistent forwarding, expiry/retry, deduplication, packet framing, priority, permissions, background operation and security in the networking layer. The frontend outbox is not a replacement for that engine.

Currently `unavailableTransport('ble')` in `src/mesh/transports/unavailable.ts` reports `available: false`. Selecting BLE preferred therefore uses the configured WebSocket node and reports that fallback; it never silently switches to mock. If the node is unavailable, the device's persistent outbox remains queued for reconnect/manual retry.

Physical Android integration needs a development build with the eventual native module/config plugins. Native directories were neither generated nor edited. No physical radio, range, RSSI, background or battery claim is supported by this work.

## 8. WebSocket node simulator

`src/mesh/transports/websocket.ts` implements the shared transport contract with the platform WebSocket API. The endpoint is saved per device in Settings; defaults are `ws://localhost:8787` on web/iOS simulator and `ws://10.0.2.2:8787` on Android emulator. It reconnects with bounded exponential delay, emits direct/indirect peer snapshots, acknowledges record receipts and explicitly reports proximity as unsupported.

`simulator/node.mjs` runs as one independent node per process/container. `docker-compose.yml` creates four nodes in a line and exposes localhost-only ports 8781–8784. Nodes gossip peer presence, forward events to configured neighbors, deduplicate IDs, cap packet size/hops, expire cached messages and forward receipts back to the source device. Devices remain authoritative for local records/outboxes.

When the optional `ledger` Compose profile is enabled, `node-a` acts as the Wi-Fi gateway and writes opted-in events to a LocalStack DynamoDB table. Each event is immutable and keyed by its stable message ID; duplicate writes are idempotent. A per-device setting defaults off, and the gateway has a disk-backed retry queue for LocalStack outages while the container remains running. LocalStack is a local emulator, not a globally reachable service. This iteration uploads events only; it does not pull ledger changes back to devices or implement conflict resolution. The simulator is not a durable or secure production mesh.

The simulator integration test starts three isolated node processes and verifies an event reaches a device two relay hops away and its receipt returns to the origin. This and the focused ledger retry/idempotency tests pass under Node 24.

## 9. GPS and Location Interfaces

`src/services/location.ts` exports:

| Function | Return / behavior |
| --- | --- |
| `requestLocationPermission()` | `Promise<boolean>`; foreground permission, denial/unsupported fallback |
| `getCurrentLocation()` | `Promise<LocationData \| null>`; sharing must be on; real lookup bounded to six seconds or deterministic demo fix |
| `getLastKnownLocation()` | `Promise<LocationData \| null>`; only when sharing is enabled; timestamp is retained |
| `startLocationTracking(callback)` | `Promise<void>`; callback receives a location; only foreground, opt-in |
| `stopLocationTracking()` | `void`; removes watcher and invalidates pending subscription setup |
| `getLocationStatus()` | human-readable status string |

`LocationData` contains latitude, longitude, timestamp, optional altitude/accuracy, and optional `simulated`. Permission is requested through onboarding/settings or explicit form interaction; SOS never waits on a permission prompt before saving. Real one-shot lookup uses an already granted permission. The underlying platform one-shot request cannot be cancelled by this wrapper; a late result after the deadline is not applied.

Demo fixes use the first stored landmark and refresh their capture timestamp; they are labelled simulated. Demo tracking emits one deterministic point rather than inventing physical movement. Real tracking asks for balanced accuracy, a 10 m displacement and a 5-second interval (15 seconds for low-power preference); these are requested parameters, not measured rates.

Manual named places work without coordinates. The schematic selector attaches a known landmark. No continuous/background tracking is enabled. Source timestamps/accuracy are shown rather than implying freshness. Browser permissions and secure-context requirements depend on the browser; runtime verification is pending.

## 10. Audio and Haptic Services

`src/services/feedback.ts` owns one reusable `expo-audio` player and foreground feedback timers. `assets/audio/pulse.wav` was synthesized locally as a short 880 Hz PCM sine pulse. No audio or font download occurred.

Exports: `playConfirmationSound()`, `playWarningSound()`, `startSOSBeacon()`, `stopSOSBeacon()`, `vibrateConfirmation()`, `vibrateWarning()`, `vibrateEmergency()`, `startProximityBeeping(rssi, sound, vibration)`, `updateProximityBeeping(...)`, `stopProximityBeeping()`, `stopProximityVibration()`, `stopAllVibrations()`, `stopAllAudio()`, `signalCategory(rssi)` and `cadence(rssi)`.

| Synthetic RSSI | Label | Pulse interval |
| --- | --- | ---: |
| Below -80 dBm | Weak | 1,500 ms |
| -80 to below -65 dBm | Moderate | 900 ms |
| -65 to below -50 dBm | Strong | 500 ms |
| -50 dBm and above | Very strong | 300 ms |
| Null / lost / stale | Signal lost | Feedback stops |

SOS audio repeats every 2.5 seconds when enabled and unmuted. Confirmation uses Expo haptics with a Vibration fallback; warnings and emergencies have distinct vibration patterns. Search sound/vibration switches independently gate feedback and still respect global preferences. Thresholds and timings are UX defaults, not a range calibration. Visual feedback remains available when device feedback is unsupported.

Delayed audio seeks carry a generation guard so cancellation cannot restart playback. Screen blur stops proximity feedback; background/unmount stops all audio/vibration and releases the shared player. GPS and scan setup also have cancellation generations. Returning to the foreground may resume an enabled active SOS beacon; it does not imply a supported background alarm. Browser autoplay restrictions, audible volume, hardware haptics, silent mode and OS power restrictions remain unverified.

Native notifications use a silent, non-vibrating local channel and a foreground presentation handler. `feedback.ts` supplies the optional foreground sound/haptics, avoiding a duplicate notification sound or bypassing preferences. `notifications.native.ts` exports permission, display and cancellation functions; web has an explicit unavailable implementation. No push tokens are requested. `battery.ts` reads level/low-power state and supplies a removable level listener; web reports these as unavailable rather than returning the package's synthetic web values.

## 11. State Management and Persistence

`src/store/app.ts` holds a single persisted Zustand snapshot. Related collections remain in one store to avoid duplicated records; selectors and application services access it. `src/mesh/index.ts` has a second, transient store for mesh status and signal. Form drafts, selection, map viewport, signal smoothing and confirmation panels are component state.

Snapshot schema 1 includes identity, preferences (including optional cloud-ledger consent), neighbourhoods, landmarks, peers, coordination records with responders/history, network events, outbox messages, seen message IDs, scenario revision and explicit seed session. `src/types/validation.ts` validates restored structure and incoming records. Serialization is ordinary JSON; coordinates and timestamps are plain data.

`commit(update)` immediately updates visible memory and awaits serialized persistence. `publish()` awaits persistence before broadcasting. Incoming messages are persisted before acknowledgement. Storage failures produce a persistent banner and prevent affected sends rather than claiming durable success. Failed restore does not overwrite the stored value; recover access and reload. In-memory changes made during a storage failure may be lost.

- Native: `src/storage/storage.native.ts`, `relay.db`, one `app_state` table, row `id = 1`, parameterized JSON upsert.
- Web: `src/storage/storage.web.ts`, IndexedDB `relay-local`, version 1, object store `state`, key `snapshot`; transactions resolve on completion.
- `src/storage/storage.ts` describes the interface/fallback. Metro selects platform siblings; native SQLite is absent from the web bundle.

Outbox entries remain until a matching receipt, expiry or a newer local update supersedes them. They retry on reconnect, adapter startup or the explicit retry button. Broadcast acceptance does not discard the durable envelope. Incoming version checks protect newer/closed state from ordinary stale replays. Events are capped at 150; Activity renders recent histories without duplicating record state.

There is no ORM, migration system beyond schema identification, encrypted store, multitab locking or cross-process merge. One active writer per browser profile/origin is expected. Records/history can grow over extended use; production retention remains pending. Last-sync status is current-process telemetry rather than a persisted transport state.

## 12. Important Files and Directories

| Path | Responsibility |
| --- | --- |
| `src/app/` | Four-tab router and stack screens only |
| `src/components/relay/ui.tsx` | Shared screens, fields, choices, cards, buttons and statuses |
| `src/components/relay/sos-control.tsx` | Hold progress and alternative confirmation |
| `src/components/relay/schematic.tsx` | Local coordinate projection, pan/zoom, markers and tracks |
| `src/components/relay/topology.tsx` | Observed direct-link schematic |
| `src/components/relay/location-picker.tsx` | Manual, landmark, GPS and map selection |
| `src/features/` | Shared resource/report/preferences implementations |
| `src/services/coordination.ts` | Record creation, assistance, transition guards and expiry |
| `src/services/sos.ts` | Dedicated SOS functions |
| `src/services/exploration.ts` | Exploration/track lifecycle |
| `src/services/people.ts` | Scan start/stop boundary |
| `src/services/location.ts`, `feedback.ts`, `battery.ts`, `notifications.*.ts` | Device boundaries |
| `src/store/app.ts`, `src/storage/` | Hydration and persistence |
| `src/types/` | Models and structural validation |
| `src/mesh/` | Contract, adapter lifecycle, queue and mock/unavailable adapters |
| `src/data/demo/`, `scripts/*-demo.mjs` | Fixture source, generated config and requested utilities |
| `src/theme/tokens.ts`, `src/global.css` | Active visual tokens and minimal web reset |
| `app.json` | Dark app/splash and foreground device config plugins |

Dedicated SOS exports are `activateSOS(): Promise<string | undefined>`, `cancelSOS(): Promise<void>`, `resolveSOS(): Promise<void>`, `muteSOSBeacon(): Promise<void>`, `unmuteSOSBeacon(): Promise<void>` and `getActiveSOS(): CoordinationRecord | undefined`.

Coordination exports include `buildRecord(input)`, `createRecord(input): Promise<string>`, `getRecord(id)`, `updateRecord(id, changes, text)`, `offerAssistance(id)`, `acceptResponder(id, responseId)`, `transitionRecord(id, next)` and `expireRequests()`. Shelter/hazard forms reuse create/update rather than adding forwarding-only services. Identity/preferences use `commit()` directly. Exploration exports start, resume, report and suspend; People exports `startSearch(peerId)` and `stopSearch()`.

Unused starter components and icon artwork were preserved outside active navigation. They do not define the active theme or tabs.

## 13. Browser and Native Compatibility

Expo Web uses IndexedDB, SVG, React Native Web layout and the mock transport. No external map assets or network services are needed for local workflows after the JS loads. It is not an offline-cached PWA: initial load/reload needs the Expo development server in this phase.

Native storage uses Expo SQLite, location uses foreground Expo Location, sound uses Expo Audio, and notifications use native-only platform files. Web notification APIs are not assumed. Battery is unavailable on web by choice. Browser audio and vibration degrade to visual feedback and a notice when appropriate. No directional/distance claim depends on RSSI.

`app.json` configures dark UI and black splash, foreground location explanation and local notifications. Audio recording/microphone permissions and background audio are disabled. No native folders were created. Runtime native permissions and config plugin behavior require an appropriately configured development build; no build was made here.

The active app does not download fonts; Space Grotesk and JetBrains Mono were not locally available. System sans and platform monospace are used. Starter launcher/favicon assets remain.

## 14. Known Limitations

- WebSocket hop routing is simulated by independent local Docker nodes; it is not physical BLE or a decentralized radio mesh.
- BLE scanning, advertising, native GATT transport, screen-off operation and RSSI are not implemented. Selecting BLE preferred uses the configured WebSocket node and identifies that fallback.
- The simulator has no authentication/encryption or robust membership service. Relay routes/caches are in memory; only the opted-in gateway ledger retry queue is persisted. LocalStack is local-only, and no rescue service is contacted.
- No production authorization, membership, authenticated response, packet framing or synchronization protocol. Local owner controls are frontend workflow guards only.
- Equal-author/equal-version conflicts are ignored; stronger engine-level conflict semantics and durable deduplication are pending.
- Pending messages have reconnect/manual retry, not a background retry scheduler. There is no infinite delivery guarantee.
- Map geometry is schematic; no basemap, terrain, online route planner or safety verification. Overlapping markers use display offsets and a textual selection list.
- Empty state has no landmark editor/importer. Requests can use manual names/GPS, but exploration requires known landmarks supplied by the demo fixture in this phase.
- Exploration tracks at most 128 points, stops on blur/background and must be explicitly resumed. Demo tracking emits one point, not a fake walking track.
- No background SOS alarm, background location, remote push, screen-off transport, cached web app shell or device power optimization verification.
- Native notifications are visual; foreground sensory feedback comes from the app service. Browser notifications/battery are explicitly unavailable here.
- Fonts and launcher icon limitations are listed above.
- Whole-snapshot persistence assumes one active writer per local storage profile. Storage loss, denied access and corrupt snapshots require developer/user recovery; no destructive reset utility was added.
- Some fixture observations remain intentionally old/unverified; existing demo edits and timestamps are preserved across repeated seeds.
- Simulator tests cover relay routing, acknowledgements, priority ordering, consent-gated ledger writes and retry-queue recovery. The LocalStack container, Expo app, UI layout, OS permission path, audio/haptics, native compilation and Finch runtime have not been verified.

## 15. Pending Implementation

The native BLE module, Android permissions/GATT behavior, packet framing, ledger downloads/reconciliation and physical-device tests remain pending. For production, also add authenticated/encrypted transport, durable relay queues, robust membership/recovery and agreed terminal conflict rules. Do not treat simulated relay receipts as confirmation of human assistance.

A later authorized verification pass should exercise the web/native UI, type compatibility, lifecycle/disconnection/permission/storage failures, screen-reader access and mobile sizes. Native feedback and background features require physical-device validation. Offline web caching, genuine local map/landmark import, retention, recovery/export and production artwork are separate future work, not implemented placeholders presented as success.

## 16. Manual Code Review Findings

Reviewed the active route tree, imports/exports, component references, model consistency, script entry guards, local CLI resolution, status guards, persistence ordering, mock receipts, optional data, platform boundaries, signal loss, timers/subscriptions, permission paths, fixture relationships and mobile overflow risks.

Corrections made during source review:

- Preserved non-demo provenance when a simulated incoming offer updates a genuine user record.
- Retained neighbourhood/landmark copies needed by genuine work during demo cleanup.
- Made hydration single-flight and persistence serialized; corrupt/unsupported restore preserves the stored value and surfaces a banner.
- Separated stable scenario revision from explicit seed session so idempotent seeding and intentional mock selection coexist.
- Added synchronous button locks against repeated presses, plus status guards for duplicate lifecycle actions.
- Serialized transport switching and restricted reconnect flushing to connection transitions; ordinary transmission status updates do not recursively retry forever.
- Retained outbox records until receipts, avoiding false confirmed delivery and allowing stable-ID retry.
- Added backward-compatible, default-off cloud-ledger consent to new messages; only the configured gateway copies opted-in records to DynamoDB.
- Added conditional event-ID writes and a disk-backed gateway retry queue; LocalStack remains an optional local profile with no AWS credentials in the app.
- Validated restored/incoming structures, matched receipt versions, rejected stale kind/owner changes, and re-acknowledged duplicate/stale incoming messages.
- Added generation guards to delayed audio seeks, GPS setup, exploration startup and mock scan setup; blur/background/stop releases feedback and watchers.
- Isolated native SQLite/notifications from web imports, added a foreground notification handler and disabled unwanted recording/background permissions.
- Added flexible wrapping, minimum button width/height, safe-area handling and textual selection for overlapping SVG markers.
- Replaced starter navigation and splash usage with the active four-tab mobile shell and black configuration.

This is manual source review evidence only. No lint, typecheck, automated tests, builds, app startup, utilities, browser automation or physical-device checks were run. No packages or external assets were installed/downloaded. `package-lock.json`, Docker configuration, `.npmrc`, historical setup commands and existing dependency versions were not changed.
