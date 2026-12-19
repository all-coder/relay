import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import WebSocket from 'ws';
import { prioritizePackets } from './node.mjs';

const script = fileURLToPath(new URL('./node.mjs', import.meta.url));

async function unusedPort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not allocate a test port.');
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return address.port;
}

async function waitForNode(port, child) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Mesh node exited with ${child.exitCode}.`);
    try {
      const socket = new WebSocket(`ws://127.0.0.1:${port}`);
      await new Promise((resolve, reject) => {
        socket.once('open', resolve);
        socket.once('error', reject);
      });
      socket.close();
      return;
    } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
  }
  throw new Error(`Mesh node did not listen on ${port}.`);
}

function launchNode(id, port, neighborPort) {
  const neighbors = neighborPort ? `ws://127.0.0.1:${neighborPort}` : '';
  return spawn(process.execPath, [script], {
    env: { ...process.env, MESH_NODE_ID: id, MESH_HOST: '127.0.0.1', MESH_PORT: String(port), MESH_NEIGHBORS: neighbors },
    stdio: 'ignore',
  });
}

test('prioritizes acknowledgements and urgent records in queued relay traffic', () => {
  const queue = [
    { packet: { type: 'record', message: { id: 'normal', priority: 'normal' } }, expiresAt: 1 },
    { packet: { type: 'record', message: { id: 'high', priority: 'high' } }, expiresAt: 5 },
    { packet: { type: 'record', message: { id: 'critical-late', priority: 'critical' } }, expiresAt: 9 },
    { packet: { type: 'record', message: { id: 'critical-soon', priority: 'critical' } }, expiresAt: 2 },
    { packet: { type: 'ack', messageId: 'receipt' }, expiresAt: 10 },
  ];

  assert.deepEqual(
    prioritizePackets(queue).map(item => item.packet.type === 'ack' ? 'ack' : item.packet.message.id),
    ['ack', 'critical-soon', 'critical-late', 'high', 'normal'],
  );
});

async function connectDevice(port, id) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  const packets = [];
  const waiters = [];
  socket.on('message', raw => {
    const packet = JSON.parse(raw.toString());
    packets.push(packet);
    for (const waiter of [...waiters]) {
      if (waiter.predicate(packet)) {
        waiters.splice(waiters.indexOf(waiter), 1);
        clearTimeout(waiter.timer);
        waiter.resolve(packet);
      }
    }
  });
  await once(socket, 'open');
  socket.send(JSON.stringify({
    type: 'hello',
    role: 'client',
    peer: { id, alias: id, neighbourhoodId: 'test-neighbourhood' },
  }));
  const waitFor = (predicate, timeout = 5000) => {
    const existing = packets.find(predicate);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        timer: setTimeout(() => {
          waiters.splice(waiters.indexOf(waiter), 1);
          reject(new Error(`Timed out waiting for packet from ${id}.`));
        }, timeout),
      };
      waiters.push(waiter);
    });
  };
  await waitFor(packet => packet.type === 'ready');
  return { socket, packets, waitFor };
}

test('routes a record and its receipt across two relay-node hops', async t => {
  const ports = await Promise.all([unusedPort(), unusedPort(), unusedPort()]);
  const [portA, portB, portC] = ports;
  const nodeC = launchNode('node-c-test', portC);
  const nodeB = launchNode('node-b-test', portB, portC);
  const nodeA = launchNode('node-a-test', portA, portB);
  const nodes = [nodeA, nodeB, nodeC];
  const devices = [];
  t.after(async () => {
    devices.forEach(device => device.socket.close());
    const exits = nodes.map(child => child.exitCode === null ? once(child, 'exit').catch(() => {}) : Promise.resolve());
    for (const child of nodes) {
      if (child.exitCode === null) child.kill('SIGTERM');
    }
    await Promise.all(exits);
  });

  await Promise.all([[portA, nodeA], [portB, nodeB], [portC, nodeC]].map(([port, child]) => waitForNode(port, child)));
  const deviceA = await connectDevice(portA, 'device-a');
  const deviceC = await connectDevice(portC, 'device-c');
  devices.push(deviceA, deviceC);

  await deviceA.waitFor(packet => packet.type === 'peers' && packet.peers.some(peer => peer.id === 'device-c' && !peer.direct));
  const message = {
    id: 'event-over-two-hops',
    senderId: 'device-a',
    type: 'record',
    createdAt: Date.now(),
    priority: 'critical',
    payload: { id: 'record-1' },
  };
  deviceA.socket.send(JSON.stringify({ type: 'record', message }));

  const received = await deviceC.waitFor(packet => packet.type === 'record' && packet.message.id === message.id);
  assert.equal(received.message.hopCount, 2);

  deviceC.socket.send(JSON.stringify({ type: 'ack', messageId: message.id }));
  const acknowledgement = await deviceA.waitFor(packet => packet.type === 'ack' && packet.messageId === message.id);
  assert.equal(acknowledgement.peerId, 'device-c');
});
