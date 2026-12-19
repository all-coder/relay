# RELAY

An Expo / React Native frontend for offline emergency and community coordination. Coordination records live on the device; the current transport is a local mock. No physical mesh or emergency service connection is implemented.

## Existing environment

The project is already initialized. Use the existing `relay-dev` container in Docker context `rootless`, working directory `/app`, with this host directory mounted into it. Dependencies are in the persistent `relay-node-modules` volume; npm's cache is in `relay-npm-cache`. The host `node_modules` directory need not contain the installed container dependencies.

Prerequisites: access to that running container and its existing Node 24/npm/dependencies, plus a browser. Do not repeat the historical setup commands in `commands.txt`. No new dependencies are needed for this frontend.

Keep the existing safeguards: read-only container root filesystem, dropped capabilities, `no-new-privileges`, memory/process limits, persistent dependency/cache volumes, localhost-only port bindings, and `.npmrc` with `ignore-scripts=true`. These were not changed. Do not recreate the container, remove volumes, use privileged mode or enable lifecycle scripts for this work.

## Start the seeded application

```bash
docker --context rootless exec -it relay-dev npm run start:demo
```

Open **http://localhost:8081**.

This writes fictional fixtures and an explicit demo configuration, then launches the already-installed Expo CLI with `start --web --port 8081`. It never uses a dependency-downloading CLI command. Complete device onboarding on first use. Enable sound and location sharing in Settings if you want sensory feedback and simulated coordinates; both are off by default.

To exercise a complete resource lifecycle: create a request, open Mesh's developer controls and choose **Simulate assistance offer on my request**, then return to its details to accept the responder, start delivery, and confirm delivery. Offers and receipts are separate states.

## Other commands

Regular Expo Web startup:

```bash
docker --context rootless exec -it relay-dev npx --no-install expo start --web --port 8081
```

The existing equivalent, when invoked with the container's installed CLI, is `docker --context rootless exec -it relay-dev npx expo start --web --port 8081`. Prefer the `--no-install` form above.

Seed independently:

```bash
docker --context rootless exec relay-dev npm run seed:demo
```

Clear demo configuration:

```bash
docker --context rootless exec relay-dev npm run clear:demo
```

After seeding or clearing, **stop and restart Expo, then reload the browser or relaunch the native client**. Configuration is bundled at startup. Regular startup respects the last configuration; run `clear:demo` first for an empty, unseeded session. Stop the server with Ctrl+C before another startup to avoid a port conflict.

Node scripts cannot access browser IndexedDB or a native app's private database. They write `src/data/demo/generated.json`. On the next client startup, the app inserts missing demo records or removes tagged demo records. Stable IDs prevent duplication; existing records are not reset on every refresh. Each explicit seed operation selects mock transport once on that client's next startup; selecting an unavailable transport afterward keeps it selected until another explicit seed operation or user change.

Genuine user records and preferences survive cleanup. Local copies of neighbourhoods and landmarks referenced by genuine work are retained to avoid orphaning it. The default committed configuration disables demo data, and production JS ignores demo configuration even if a generated fixture was left enabled. Seeding again preserves existing demo edits; clear and reload before reseeding if you want fresh records.

## Current frontend

- Four tabs: Home, Map, Activity, Mesh; stack screens for actions, record details, Settings and onboarding.
- SOS with visible two-second hold progress, confirmation alternative, active banner, local cancellation/resolution, optional beacon and bounded location lookup.
- One shared medical/food request and offer form; assistance offers, owner acceptance, delivery progress, completion, cancellation and local expiry.
- Exploration between local landmarks, elapsed time, optional foreground GPS samples, clear/blocked/hazardous/aborted observations.
- Participating-device search with synthetic direct RSSI, smoothing, visual signal and adaptive sound/vibration; explicit loss and stop handling.
- SVG schematic map with pan/zoom, selectable markers, accessible item list, shared positions and route observations; shelter and hazard observations.
- Identity, neighbourhood, opt-in location and local notifications, sound/vibration and low-power preference.
- Serialized SQLite/IndexedDB persistence, persisted outbox, version checks, mock receipts, disconnected queuing and manual/reconnect retry.

The interface stays in a centred column of at most 480 px on web, uses black surfaces, system sans/monospace fallbacks, scrollable forms, safe areas and controls of at least 48 dp. Screen fit, screen-reader behavior and device feedback have been reviewed in source only.

## Stack and source guide

Existing dependencies: Expo SDK 58, React Native, React Native Web, TypeScript, Expo Router, Zustand, Lucide, SVG, and the installed Expo device modules. StyleSheet supplies styling; there is no new UI or persistence dependency.

| Location | Purpose |
| --- | --- |
| `src/app/_layout.tsx` | Mobile shell, hydration, safe areas, active SOS, foreground cleanup |
| `src/app/(tabs)/` | Home, schematic map, Activity and Mesh |
| `src/app/request/[id].tsx` | Coordination details, responders and lifecycle actions |
| `src/features/` | Shared resource, observation and preference forms |
| `src/components/relay/` | Controls, schematic, topology, location picker and SOS hold |
| `src/theme/tokens.ts` | Application colors, spacing styles and system typography |
| `src/types/` | Models and boundary validation |
| `src/store/app.ts` | Persisted Zustand application state and demo hydration |
| `src/storage/storage.web.ts` | Browser IndexedDB adapter |
| `src/storage/storage.native.ts` | Native SQLite adapter |
| `src/services/` | Local workflows, GPS, feedback, battery and notifications |
| `src/mesh/interface.ts` | Transport contract, capabilities and event types |
| `src/mesh/index.ts` | Transport selection, outbox and incoming record application |
| `src/mesh/transports/` | Functional mock and explicit unavailable BLE/WebSocket adapters |
| `src/data/demo/scenario.mjs` | Central fictional fixture builder |
| `scripts/*-demo.mjs` | Seed, clear and single-command startup utilities |
| `assets/audio/pulse.wav` | Locally synthesized short PCM tone |

Unused starter components/assets remain outside the active navigation. Native launcher icons/favicon are still the starter assets; no external art or fonts were downloaded.

## Mock transport and integration

Mesh's developer controls appear only when demo mode is enabled. Connect/disconnect, inject an incoming SOS, vary peer availability, discover a peer, inject an assistance offer or simulate a pending receipt. Find People's demo controls vary direct synthetic RSSI. No real scan or inter-device connection occurs.

Application services use `MeshTransport` rather than BLE or socket APIs. `broadcast()` success means local acceptance, not confirmed delivery. BLE and WebSocket selections explicitly report unavailable and preserve queued records. The native networking developer should implement this contract and replace the factory selection in `src/mesh/index.ts`. Do not put native BLE code in screens. See [FRONTEND_PROGRESS.md](FRONTEND_PROGRESS.md) for the complete handoff, events, persistence and function signatures.

## Compatibility and limitations

Web uses IndexedDB and no native SQLite/notification imports. Browser battery is reported as unavailable rather than displaying a synthetic full battery. Browser notifications have an explicit unavailable fallback. Audio/vibration depend on hardware, browser policy and user gestures. Native uses SQLite and Expo local notifications; permissions and config plugins require an appropriately configured development build. No `ios/` or `android/` project was generated or edited.

GPS is optional, bounded for one-shot lookups, and foreground-only for exploration. Demo GPS is explicitly simulated. The map is a schematic, with no basemap, terrain, online tiles, pathfinding or safety guarantees. There is no empty-state landmark editor; exploration needs known landmarks, supplied by the fixture in this phase. Notifications provide local visual alerts, with foreground sound/haptics handled by the feedback service.

There is no BLE engine, WebSocket transport/server, multihop routing, background rescue alarm, push infrastructure or production synchronization/security protocol. Offline-first refers to device data and local operations; Expo Web's initial load still needs the development server, and no installable/offline-cached PWA is supplied. Use one active client per browser origin/storage profile; cross-tab merge/locking is not implemented.

Source was manually reviewed. **No package installation, lint, typecheck, automated tests, app builds, seed/clear/start utilities, dev server or browser automation were executed for this implementation.** Runtime, native builds, layout, persistence and hardware behavior remain unverified.

[BUILD_PLAN.md](BUILD_PLAN.md) is the wider product specification; [FRONTEND_PROGRESS.md](FRONTEND_PROGRESS.md) describes the actual frontend and pending work. This phase's restrictions exclude the networking simulator and runtime verification described in the wider plan.
