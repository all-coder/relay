import type { MeshStatus, MeshTransport } from '../interface';
// The native BLE module is a separate development-build integration.
export function unavailableTransport(mode: 'ble'): MeshTransport {
  const fail = async () => { throw new Error(`${mode.toUpperCase()} transport is not implemented.`); };
  const status: MeshStatus = { mode, available: false, connected: false, discovering: false, lastSync: null, capabilities: { proximity: false, acknowledgement: false }, reason: `${mode.toUpperCase()} integration pending` };
  return { initialize: fail, start: fail, stop: async () => {}, broadcast: fail, sendTo: fail, acknowledge: fail, getPeers: async () => [], getStatus: async () => status, startDiscovery: fail, stopDiscovery: async () => {}, startProximityScan: fail, stopProximityScan: async () => {}, onMessage: () => () => {}, onPeerUpdate: () => () => {}, onSignalUpdate: () => () => {}, onAcknowledgement: () => () => {}, onStatusChanged: () => () => {}, onError: () => () => {} };
}
