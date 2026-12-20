# RELAY Project Progress Document

This document summarizes the full progress of the RELAY project from the initial idea to the current state. It is intended for handoff to another agent: everything below is factual and verifiable.

## 1. Original Idea

The user wanted a project for the WeMakeDevs Winter hackathon (https://www.wemakevds.org/aws/winter). The idea: a safety app for when there is no wifi or signal. It is a decentralised app that communicates across peers using Bluetooth (BLE) only. Features:

- **Medical kit**: report needs and a drop location; others can act on it.
- **Food**: similar feature to the medical kit.
- **Explore path**: someone starts an exploration and later reports success or failure; on that basis it unlocks a path for all other users in the map already loaded on their device.
- **Find people**: search for people like a metal detector; the app beeps based on how close a person is to other people.
- **SOS**: the phone starts beeping and other users are notified.

Communication is BLE only.

## 2. Design Decisions

- **Not global consistency.** Devices remain authoritative. The app does not require a central server for coordination.
- **BLE with network fallback.** Physical BLE is not implemented in the app. The transport layer supports a "BLE preferred · network fallback" mode that explicitly uses the configured WebSocket node until a native BLE module is added.
- **Docker network + emulators for the demo.** The hackathon demo runs a Docker network with multiple relay nodes (emulators connect via network ports, not BLE hopping).
- **AWS usage via an eventual, one-way cloud ledger.** The hackathon requires AWS usage for prizes. The chosen design: devices remain authoritative; only opted-in records are uploaded by a gateway node to DynamoDB (LocalStack in the demo). Duplicate event IDs are ignored (idempotent writes). A disk-backed retry queue persists pending events.

## 3. Implemented Features (Frontend)

Expo Router app under `src/app/`. Screens: Onboarding, Home, SOS, Medical, Food, Explore, People, Shelter, Hazard, Map, Activity, Request Details, Mesh Monitor, Settings.

Key implemented behaviors (see FRONTEND_PROGRESS.md for details):

- **SOS**: hold control accumulates progress over two seconds; separate tap/confirmation flow; local distress state; location; receipts/helpers; mute; cancel/resolve confirmation.
- **Resources (Medical/Food)**: one `ResourceForm` with request/offer mode, editable resource type, quantity stepper, unit, urgency, neighbourhood, manual/GPS/map place and description. Lifecycle `OPEN → ACCEPTED → IN_PROGRESS → RESOLVED`, with `CANCELLED` and `EXPIRED` alternatives.
- **Exploration**: known landmarks and route selections create a distinct local exploration record. Elapsed time uses the saved start time. Optional foreground location samples (capped at 128). Reporting clear/blocked/hazardous/aborted updates the map and record history.
- **Find People**: direct/indirect and unavailable devices are distinct. Only available direct mock peers produce proximity. Samples are smoothed with a 60/40 previous/current mix.
- **Map and observations**: SVG landmarks, record locations, shared peer positions, route links and collected tracks. Pan, bounded zoom, reset, marker selection, textual item selection and details.
- **Activity**: All, Urgent, Mine, Open, In Progress and Resolved filters.
- **Transport**: mock, BLE (falls back to WebSocket node), or WebSocket node. WebSocket endpoint configurable (e.g. `ws://10.0.2.2:8781` from an Android emulator).
- **Preferences**: sound, vibration, shareLocation, notifications, lowPower, transport, relayEndpoint, cloudSync (Cloud ledger sharing toggle, off by default).

## 4. Implemented Features (Simulator / Mesh)

The simulator (`simulator/`) is a Node.js WebSocket relay. Four nodes form a line: node-a ↔ node-b ↔ node-c ↔ node-d. Each node publishes a localhost-only port (8781–8784). Nodes route records and acks across hops, with priority ordering (acks first, then critical, high, normal) and message dedup/TTL.

Files:

- `simulator/node.mjs` — relay node, routing, priority queue, ledger gateway integration.
- `simulator/node.test.mjs` — tests for priority ordering and two-hop delivery with return receipts.
- `simulator/ledger.mjs` — ledger: DynamoDB client, table auto-creation, idempotent writes (ConditionExpression `attribute_not_exists(#eventId)`), disk-backed retry queue (JSON at `MESH_LEDGER_QUEUE_FILE`, max 5000 events, atomic write via temp file + rename), retry loop.
- `simulator/ledger.test.mjs` — tests for queueing only opted-in events, retry after restart, and one append-only DynamoDB entry per event ID.

## 5. Cloud Ledger (AWS / LocalStack)

Design: eventual, one-way. Devices remain authoritative. A record is uploaded only when its originating device has **Settings → Cloud ledger sharing** enabled (preference `cloudSync: true`). The gateway node (`node-a`) enqueues opted-in messages and writes them to DynamoDB. Duplicate event IDs are ignored.

Implementation:

- `src/types/models.ts`: `cloudSync?: boolean` on `Preferences` and `MeshMessage`.
- `src/store/app.ts`: default `cloudSync: false`.
- `src/types/validation.ts`: validate `cloudSync` on preferences and outbox messages.
- `src/mesh/index.ts`: set `cloudSync: data().preferences.cloudSync === true` on published messages; validate incoming `cloudSync`.
- `src/features/preferences-form.tsx`: "Cloud ledger sharing" toggle (Settings only, not onboarding).
- `simulator/ledger.mjs`: `createLedgerSync` (queue, persistence, retry) and `createDynamoLedger` (DynamoDB client, table creation, conditional idempotent writes).
- `simulator/node.mjs`: creates the ledger when `MESH_LEDGER_TABLE` is set; enqueues opted-in messages on `routeRecord`; closes ledger on node close.
- `docker-compose.yml`: `MESH_LEDGER_TABLE`, `MESH_LEDGER_ENDPOINT`, `MESH_LEDGER_QUEUE_FILE` env vars on node-a; `relay-ledger-data:/data` volume on node-a; optional `localstack` service under `profiles: [ledger]` with `SERVICES: dynamodb`, `PERSISTENCE: "1"`, healthcheck.
- `.env.example`: `LOCALSTACK_AUTH_TOKEN=replace-with-your-LocalStack-auth-token`, `MESH_LEDGER_TABLE=relay-ledger`.
- `.gitignore`: `.env`, `.env.*`, `!.env.example`.

Verified: simulator tests 4/4 pass; Expo web export succeeds; typecheck passes (with temporary CSS module declarations for pre-existing `@/global.css` / `*.module.css` imports); live end-to-end: sent a record with `cloudSync: true` over the WebSocket relay to node-a, and it appeared in the DynamoDB table in LocalStack.

## 6. Demo Environment (Docker)

- Docker stack: 4 relay nodes + optional LocalStack under `profiles: [ledger]`.
- LocalStack health: `http://localhost:4566/_localstack/health` returns 200.
- DynamoDB table `relay-ledger` auto-created by the ledger code (eventId HASH key, PAY_PER_REQUEST).
- Start: `MESH_LEDGER_TABLE=relay-ledger docker compose --profile ledger up --build`.
- Inspect: `docker compose --profile ledger exec localstack awslocal dynamodb scan --table-name relay-ledger`.

## 7. Android Emulator Setup (this session)

The environment is macOS (arm64). To run Android emulators:

- JDK 17 (macOS aarch64) was downloaded to `/tmp/jdk17mac/Contents/Home`.
- Android SDK cmdline tools installed at `/tmp/android-sdk/cmdline-tools/latest`.
- SDK packages: `platform-tools`, `platforms;android-34`, `system-images;android-34;google_apis;arm64-v8a`.
- AVD created: `relay-emu-arm` (pixel_2, Android 14, arm64-v8a).
- Emulator launched headless: `/tmp/android-sdk/emulator/emulator -avd relay-emu-arm -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect -no-metrics`.
- adb device: `emulator-5554`.
- `expo prebuild --platform android` generated `android/` (package `com.anonymous.relay`).
- `./gradlew assembleDebug` succeeded; APK at `android/app/build/outputs/apk/debug/app-debug.apk`.
- APK installed on the emulator via `adb install -r`.
- The emulator can reach host ports via `10.0.2.2` (verified TCP to `10.0.2.2:8781`).

## 8. Known Limitations

- Physical BLE is not implemented; the "BLE preferred" transport uses the WebSocket node as fallback.
- The WebSocket transport cannot provide RSSI/proximity data.
- The ledger is one-way (upload only); no download back to devices, no global conflict resolution.
- The ledger requires opt-in; records already queued before opting in are not uploaded.
- TypeScript check fails on pre-existing CSS imports (`@/global.css`, `*.module.css`) unless temporary declarations are added.
- Lint is not configured; `expo lint` auto-installed ESLint and reported pre-existing React Compiler/purity errors in unrelated files.
- The simulator has no authentication or encryption; not suitable for real emergency data.
- Finch is unavailable; LocalStack requires Docker for the current setup.

## 9. Verification Commands

- Simulator tests: `npm ci --prefix simulator && npm run test:mesh` (or `cd simulator && npm test`).
- Expo web export: `npx expo export --platform web`.
- Typecheck: `npx tsc --noEmit` (needs temp CSS module declarations).
- Compose config: `docker compose --profile ledger config --quiet`.
- Live ledger e2e: send a record with `cloudSync: true` over the WebSocket relay; check DynamoDB via scan.

## 10. Next Steps

1. Run the app on the Android emulator: install the APK, onboard, set transport to WebSocket node with endpoint `ws://10.0.2.2:8781`, enable Cloud ledger sharing, create records, and show data flowing between devices.
2. Record the under-3-minute demo video (WeMakeDevs Winter requirement).
3. Prepare submission materials: repo, write-up, video.
