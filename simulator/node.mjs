import { WebSocket, WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createDynamoLedger } from './ledger.mjs';

const MAX_PACKET_BYTES = 65536;
const MAX_HOPS = 8;
const MAX_CACHED_MESSAGES = 500;
const MAX_LOCAL_CLIENTS = 32;
const MAX_NEIGHBORS = 16;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;

const nodeId = process.env.MESH_NODE_ID || randomUUID();
const host = process.env.MESH_HOST || '127.0.0.1';
const port = Number(process.env.MESH_PORT || 8787);
const neighborUrls = (process.env.MESH_NEIGHBORS || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean)
  .map(value => {
    const url = new URL(value);
    return { url: url.toString(), key: url.hostname };
  });

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parsePacket(data) {
  if (data.length > MAX_PACKET_BYTES) throw new Error('Packet exceeds the 64 KiB limit.');
  const packet = JSON.parse(data.toString('utf8'));
  if (!isObject(packet) || typeof packet.type !== 'string') throw new Error('Malformed packet.');
  return packet;
}

function send(socket, packet) {
  if (socket.readyState !== WebSocket.OPEN) return false;
  const serialized = JSON.stringify(packet);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PACKET_BYTES) return false;
  socket.send(serialized);
  return true;
}

function packetPriority(packet) {
  if (packet.type === 'ack') return 0;
  return packet.message?.priority === 'critical' ? 1 : packet.message?.priority === 'high' ? 2 : 3;
}

export function prioritizePackets(queue) {
  return [...queue].sort((a, b) => packetPriority(a.packet) - packetPriority(b.packet) || a.expiresAt - b.expiresAt);
}

export function createRelayNode({ port: listenPort = port, host: listenHost = host } = {}) {
  const wss = new WebSocketServer({ host: listenHost, port: listenPort, maxPayload: MAX_PACKET_BYTES });
  const ledger = process.env.MESH_LEDGER_TABLE
    ? createDynamoLedger({
      tableName: process.env.MESH_LEDGER_TABLE,
      endpoint: process.env.MESH_LEDGER_ENDPOINT,
      queueFile: process.env.MESH_LEDGER_QUEUE_FILE,
      log: message => console.log(`[${nodeId}] ${message}`),
    })
    : undefined;
  if (ledger) void ledger.start().catch(error => console.error(`[${nodeId}] ledger startup failed:`, error));
  const localClients = new Map();
  const peers = new Map();
  const neighborsByNode = new Map();
  const neighborsByTarget = new Map();
  const knownNeighborIds = new Set();
  const targetNodeIds = new Map();
  const pendingNeighbors = new Map();
  const messageRoutes = new Map();
  const messageCache = new Map();
  const seenAttempts = new Map();
  let stopped = false;
  const reconnectTimers = new Set();

  function peerSnapshot(excludingId) {
    return [...peers.values()]
      .filter(peer => peer.id !== excludingId)
      .map(peer => ({
        id: peer.id,
        alias: peer.alias,
        neighbourhoodId: peer.neighbourhoodId,
        direct: peer.nodeId === nodeId || neighborsByNode.has(peer.nodeId),
        available: peer.available,
        rssi: null,
        demo: false,
      }));
  }

  function publishPeerSnapshot() {
    for (const [socket, peer] of localClients) {
      send(socket, { type: 'peers', peers: peerSnapshot(peer.id) });
    }
  }

  function gossipPeer(peer, exceptNodeId) {
    const queued = new Set();
    for (const [remoteNodeId, socket] of neighborsByNode) {
      if (remoteNodeId !== exceptNodeId) send(socket, { type: 'peer-update', peer, hops: 1 });
    }
    for (const { key } of neighborUrls) {
      const remoteNodeId = targetNodeIds.get(key);
      if (remoteNodeId && remoteNodeId !== exceptNodeId && !neighborsByNode.has(remoteNodeId)) {
        queueForNeighbor(remoteNodeId, { type: 'peer-update', peer, hops: 1 }, peer.updatedAt + MESSAGE_TTL_MS);
        queued.add(remoteNodeId);
      }
    }
    for (const remoteNodeId of knownNeighborIds) {
      if (remoteNodeId !== exceptNodeId && !neighborsByNode.has(remoteNodeId) && !queued.has(remoteNodeId)) {
        queueForNeighbor(remoteNodeId, { type: 'peer-update', peer, hops: 1 }, peer.updatedAt + MESSAGE_TTL_MS);
      }
    }
  }

  function queueForNeighbor(key, packet, expiresAt) {
    if (expiresAt <= Date.now()) return;
    const queue = prioritizePackets([...(pendingNeighbors.get(key) ?? []), { packet, expiresAt }]);
    if (queue.length > MAX_CACHED_MESSAGES) queue.pop();
    pendingNeighbors.set(key, queue);
  }

  function flushNeighborQueue(key, socket) {
    const queue = pendingNeighbors.get(key);
    if (!queue) return;
    const now = Date.now();
    for (const item of queue) {
      if (item.expiresAt > now) send(socket, item.packet);
    }
    pendingNeighbors.delete(key);
  }

  function sendToNeighbors(packet, exceptNodeId, expiresAt) {
    const sentTo = new Set();
    const queued = new Set();
    for (const [remoteNodeId, socket] of neighborsByNode) {
      if (remoteNodeId === exceptNodeId) continue;
      if (send(socket, packet)) sentTo.add(remoteNodeId);
      else queueForNeighbor(remoteNodeId, packet, expiresAt);
    }
    for (const { key } of neighborUrls) {
      const remoteNodeId = targetNodeIds.get(key);
      const socket = neighborsByTarget.get(key);
      const target = remoteNodeId ?? key;
      if (target === exceptNodeId || sentTo.has(target)) continue;
      if (socket && send(socket, packet)) {
        sentTo.add(target);
      } else {
        queueForNeighbor(target, packet, expiresAt);
        queued.add(target);
      }
    }
    for (const remoteNodeId of knownNeighborIds) {
      if (remoteNodeId !== exceptNodeId && !sentTo.has(remoteNodeId) && !queued.has(remoteNodeId) && !neighborsByNode.has(remoteNodeId)) {
        queueForNeighbor(remoteNodeId, packet, expiresAt);
      }
    }
  }

  function cacheMessage(message, hopCount, route) {
    const previous = messageRoutes.get(message.id);
    if (!previous || route.attemptId !== previous.attemptId) {
      const sourceRoute = previous?.originNodeId === nodeId && previous.originClientId
        ? { ...route, originClientId: previous.originClientId, previousNodeId: undefined }
        : route;
      messageRoutes.set(message.id, { ...sourceRoute, hopCount, expiresAt: message.expiresAt ?? Date.now() + MESSAGE_TTL_MS });
      while (messageRoutes.size > MAX_CACHED_MESSAGES * 4) messageRoutes.delete(messageRoutes.keys().next().value);
    }
    if (!messageCache.has(message.id)) {
      messageCache.set(message.id, { message, hopCount, originNodeId: route.originNodeId, expiresAt: message.expiresAt ?? Date.now() + MESSAGE_TTL_MS });
      while (messageCache.size > MAX_CACHED_MESSAGES) messageCache.delete(messageCache.keys().next().value);
    }
  }

  function deliverRecordLocally(message, hopCount) {
    for (const [socket, peer] of localClients) {
      if (peer.id === message.senderId) continue;
      if (message.recipientId && message.recipientId !== peer.id) continue;
      send(socket, { type: 'record', message: { ...message, hopCount } });
    }
  }

  function routeRecord(message, { attemptId, hopCount, originNodeId, originClientId, previousNodeId }) {
    if ((message.expiresAt && message.expiresAt <= Date.now()) || hopCount > MAX_HOPS || seenAttempts.has(attemptId)) return;
    const previousRoute = messageRoutes.get(message.id);
    if (previousRoute && previousRoute.originNodeId !== originNodeId) return;
    seenAttempts.set(attemptId, message.expiresAt ?? Date.now() + MESSAGE_TTL_MS);
    if (seenAttempts.size > MAX_CACHED_MESSAGES * 4) {
      const oldest = seenAttempts.keys().next().value;
      if (oldest) seenAttempts.delete(oldest);
    }
    cacheMessage(message, hopCount, { attemptId, originNodeId, originClientId, previousNodeId });
    if (ledger && message.cloudSync === true) {
      void ledger.enqueue(message).catch(error => console.error(`[${nodeId}] ledger queue failed for ${message.id}:`, error));
    }
    deliverRecordLocally(message, hopCount);
    if (hopCount >= MAX_HOPS) return;
    sendToNeighbors({
      type: 'record',
      message,
      attemptId,
      originNodeId,
      hopCount: hopCount + 1,
    }, previousNodeId, message.expiresAt ?? Date.now() + MESSAGE_TTL_MS);
  }

  function routeAcknowledgement(messageId, peerId, route = messageRoutes.get(messageId)) {
    if (!route || route.expiresAt <= Date.now()) return;
    if (route.originNodeId === nodeId && route.originClientId) {
      const socket = [...localClients.entries()].find(([, peer]) => peer.id === route.originClientId)?.[0];
      if (socket) send(socket, { type: 'ack', messageId, peerId });
      return;
    }
    const packet = { type: 'ack', messageId, peerId, originNodeId: route.originNodeId };
    const previous = route.previousNodeId;
    const socket = previous && neighborsByNode.get(previous);
    if (socket && send(socket, packet)) return;
    if (previous) queueForNeighbor(previous, packet, route.expiresAt);
  }

  function registerLocalClient(socket, peer) {
    if (!peer || typeof peer.id !== 'string' || !peer.id || peer.id.length > 128
      || typeof peer.alias !== 'string' || peer.alias.length > 80
      || typeof peer.neighbourhoodId !== 'string' || peer.neighbourhoodId.length > 128) {
      send(socket, { type: 'error', code: 'INVALID_IDENTITY', message: 'A valid device identity is required.' });
      socket.close(4400, 'Invalid identity');
      return;
    }
    if (localClients.size >= MAX_LOCAL_CLIENTS) {
      send(socket, { type: 'error', code: 'NODE_FULL', message: 'This relay node has reached its client limit.' });
      socket.close(4429, 'Node full');
      return;
    }
    const existing = [...localClients.entries()].find(([, value]) => value.id === peer.id);
    if (existing && existing[0] !== socket) {
      send(socket, { type: 'error', code: 'DUPLICATE_IDENTITY', message: 'This device identity is already connected to this node.' });
      socket.close(4409, 'Duplicate identity');
      return;
    }
    const localPeer = {
      id: peer.id,
      alias: peer.alias,
      neighbourhoodId: peer.neighbourhoodId,
      nodeId,
      available: true,
      updatedAt: Date.now(),
    };
    socket.relayRole = 'client';
    socket.peerId = localPeer.id;
    localClients.set(socket, localPeer);
    peers.set(localPeer.id, localPeer);
    send(socket, { type: 'ready', nodeId, peers: peerSnapshot(localPeer.id) });
    gossipPeer(localPeer);
    publishPeerSnapshot();
    for (const cached of messageCache.values()) {
      if (cached.expiresAt > Date.now()) deliverRecordLocally(cached.message, cached.hopCount);
    }
  }

  function registerNeighbor(socket, remoteNodeId, targetKey, sendReady = true) {
    if (typeof remoteNodeId !== 'string' || !remoteNodeId || remoteNodeId.length > 128 || remoteNodeId === nodeId) {
      socket.close(4400, 'Invalid relay node identity');
      return;
    }
    const duplicate = neighborsByNode.get(remoteNodeId);
    if (duplicate && duplicate !== socket) {
      if (duplicate.relayInitiated) {
        socket.close(4409, 'Relay link already exists');
        return;
      }
      duplicate.close(4409, 'Relay link replaced');
    }
    if (!duplicate && neighborsByNode.size >= MAX_NEIGHBORS) {
      socket.close(4429, 'Relay node link limit reached');
      return;
    }
    socket.relayRole = 'node';
    socket.remoteNodeId = remoteNodeId;
    socket.relayInitiated = Boolean(targetKey);
    knownNeighborIds.add(remoteNodeId);
    neighborsByNode.set(remoteNodeId, socket);
    if (targetKey) {
      neighborsByTarget.set(targetKey, socket);
      targetNodeIds.set(targetKey, remoteNodeId);
      flushNeighborQueue(targetKey, socket);
    }
    flushNeighborQueue(remoteNodeId, socket);
    if (sendReady) {
      send(socket, { type: 'node-ready', nodeId });
    }
    for (const peer of peers.values()) send(socket, { type: 'peer-update', peer, hops: 1 });
    for (const cached of messageCache.values()) {
      if (cached.expiresAt > Date.now()) send(socket, { type: 'record', message: cached.message, attemptId: randomUUID(), originNodeId: cached.originNodeId, hopCount: cached.hopCount + 1 });
    }
  }

  function handleNodePacket(socket, packet) {
    if (packet.type === 'node-ready') {
      if (typeof packet.nodeId === 'string') registerNeighbor(socket, packet.nodeId, socket.targetKey, false);
      return;
    }
    if (packet.type === 'peer-update') {
      const peer = packet.peer;
      if (!peer || typeof peer.id !== 'string' || typeof peer.nodeId !== 'string' || !Number.isFinite(peer.updatedAt)) return;
      const existing = peers.get(peer.id);
      if (existing && existing.updatedAt >= peer.updatedAt) return;
      const updated = { ...peer, available: Boolean(peer.available) };
      peers.set(updated.id, updated);
      while (peers.size > MAX_CACHED_MESSAGES * 2) peers.delete(peers.keys().next().value);
      publishPeerSnapshot();
      const hops = Number.isInteger(packet.hops) ? packet.hops : 0;
      if (hops < MAX_HOPS) {
        for (const [remoteNodeId, neighbor] of neighborsByNode) {
          if (remoteNodeId !== socket.remoteNodeId) send(neighbor, { type: 'peer-update', peer: updated, hops: hops + 1 });
        }
      }
      return;
    }
    if (packet.type === 'record') {
      if (!isObject(packet.message) || typeof packet.message.id !== 'string' || typeof packet.originNodeId !== 'string') return;
      const hopCount = Number.isInteger(packet.hopCount) ? packet.hopCount : MAX_HOPS;
      routeRecord(packet.message, {
        attemptId: typeof packet.attemptId === 'string' ? packet.attemptId : randomUUID(),
        hopCount,
        originNodeId: packet.originNodeId,
        previousNodeId: socket.remoteNodeId,
      });
      return;
    }
    if (packet.type === 'ack' && typeof packet.messageId === 'string' && typeof packet.peerId === 'string') {
      const route = messageRoutes.get(packet.messageId);
      if (!route) return;
      if (route.originNodeId === nodeId) {
        routeAcknowledgement(packet.messageId, packet.peerId, route);
      } else {
        const previous = route.previousNodeId;
        const neighbor = previous && neighborsByNode.get(previous);
        const ack = { type: 'ack', messageId: packet.messageId, peerId: packet.peerId, originNodeId: route.originNodeId };
        if (!neighbor || !send(neighbor, ack)) {
          if (previous) queueForNeighbor(previous, ack, route.expiresAt);
        }
      }
    }
  }

  function handleLocalPacket(socket, packet) {
    if (packet.type === 'discover') {
      const peer = localClients.get(socket);
      if (peer) send(socket, { type: 'peers', peers: peerSnapshot(peer.id) });
      return;
    }
    if (packet.type === 'stop-discovery') return;
    if (packet.type === 'record') {
      const peer = localClients.get(socket);
      const message = packet.message;
      if (!peer || !isObject(message) || message.type !== 'record' || typeof message.id !== 'string'
        || message.senderId !== peer.id || typeof message.createdAt !== 'number'
        || (message.cloudSync !== undefined && typeof message.cloudSync !== 'boolean')
        || !isObject(message.payload) || Buffer.byteLength(JSON.stringify(message), 'utf8') > MAX_PACKET_BYTES) {
        send(socket, { type: 'error', code: 'INVALID_RECORD', message: 'Invalid or oversized record envelope.' });
        return;
      }
      const recipientId = typeof message.recipientId === 'string' ? message.recipientId : undefined;
      routeRecord({ ...message, ...(recipientId ? { recipientId } : {}) }, {
        attemptId: randomUUID(),
        hopCount: 0,
        originNodeId: nodeId,
        originClientId: peer.id,
        previousNodeId: undefined,
      });
      return;
    }
    if (packet.type === 'ack' && typeof packet.messageId === 'string') {
      const peer = localClients.get(socket);
      if (peer) routeAcknowledgement(packet.messageId, peer.id);
    }
  }

  function onConnection(socket) {
    socket.on('error', error => console.error(`[${nodeId}] client socket:`, error.message));
    const handshakeTimer = setTimeout(() => {
      if (!socket.relayRole) socket.close(4400, 'Handshake timeout');
    }, 5000);
    socket.on('message', raw => {
      try {
        const packet = parsePacket(raw);
        if (!socket.relayRole) {
          clearTimeout(handshakeTimer);
          if (packet.type !== 'hello') throw new Error('First packet must be a hello.');
          if (packet.role === 'client') registerLocalClient(socket, packet.peer);
          else if (packet.role === 'node') {
            socket.relayInitiated = false;
            registerNeighbor(socket, packet.nodeId);
          } else throw new Error('Unknown connection role.');
          return;
        }
        if (socket.relayRole === 'client') handleLocalPacket(socket, packet);
        else handleNodePacket(socket, packet);
      } catch (error) {
        send(socket, { type: 'error', code: 'INVALID_PACKET', message: error instanceof Error ? error.message : 'Malformed packet.' });
      }
    });
    socket.on('close', () => {
      clearTimeout(handshakeTimer);
      if (socket.relayRole === 'client') {
        const peer = localClients.get(socket);
        if (!peer) return;
        localClients.delete(socket);
        const unavailable = { ...peer, available: false, updatedAt: Date.now() };
        peers.set(peer.id, unavailable);
        publishPeerSnapshot();
        gossipPeer(unavailable);
      } else if (socket.relayRole === 'node') {
        const remoteNodeId = socket.remoteNodeId;
        if (remoteNodeId && neighborsByNode.get(remoteNodeId) === socket) neighborsByNode.delete(remoteNodeId);
        if (socket.targetKey && neighborsByTarget.get(socket.targetKey) === socket) neighborsByTarget.delete(socket.targetKey);
      }
    });
  }

  wss.on('connection', onConnection);

  function connectNeighbor(config) {
    if (stopped) return;
    const socket = new WebSocket(config.url, { maxPayload: MAX_PACKET_BYTES });
    socket.targetKey = config.key;
    socket.on('open', () => send(socket, { type: 'hello', role: 'node', nodeId }));
    socket.on('message', raw => {
      try {
        const packet = parsePacket(raw);
        if (packet.type === 'node-ready') {
          registerNeighbor(socket, packet.nodeId, config.key, false);
          return;
        }
        handleNodePacket(socket, packet);
      } catch (error) {
        console.error(`[${nodeId}] invalid neighbor packet:`, error instanceof Error ? error.message : error);
      }
    });
    socket.on('close', () => {
      const remoteNodeId = socket.remoteNodeId;
      if (remoteNodeId && neighborsByNode.get(remoteNodeId) === socket) neighborsByNode.delete(remoteNodeId);
      if (neighborsByTarget.get(config.key) === socket) neighborsByTarget.delete(config.key);
      if (stopped) return;
      const timer = setTimeout(() => {
        reconnectTimers.delete(timer);
        connectNeighbor(config);
      }, 1000);
      reconnectTimers.add(timer);
    });
    socket.on('error', error => console.error(`[${nodeId}] neighbor ${config.key}:`, error.message));
  }

  for (const config of neighborUrls) connectNeighbor(config);

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [id, route] of messageRoutes) if (route.expiresAt <= now) messageRoutes.delete(id);
    for (const [id, cached] of messageCache) if (cached.expiresAt <= now) messageCache.delete(id);
    for (const [id, expiresAt] of seenAttempts) if (expiresAt <= now) seenAttempts.delete(id);
    for (const [peerId, peer] of peers) {
      if (!peer.available && now - peer.updatedAt > MESSAGE_TTL_MS) peers.delete(peerId);
    }
  }, 30000);

  return {
    nodeId,
    wss,
    async close() {
      stopped = true;
      clearInterval(cleanup);
      reconnectTimers.forEach(clearTimeout);
      for (const socket of neighborsByNode.values()) socket.close();
      for (const socket of localClients.keys()) socket.close();
      await new Promise(resolve => wss.close(resolve));
      await ledger?.close();
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const relay = createRelayNode();
  relay.wss.on('listening', () => {
    console.log(`[${nodeId}] WebSocket relay listening on ${host}:${port}`);
    console.log(`[${nodeId}] Neighbor links: ${neighborUrls.map(link => link.key).join(', ') || 'none'}`);
  });
  const stop = async () => {
    await relay.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
