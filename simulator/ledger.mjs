import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';

const MAX_PENDING_EVENTS = 5000;

function messageToLedgerEvent(message) {
  const record = message?.payload;
  if (!message || typeof message.id !== 'string' || typeof message.senderId !== 'string'
    || !Number.isFinite(message.createdAt) || !record || typeof record !== 'object' || Array.isArray(record)
    || typeof record.id !== 'string' || !Number.isInteger(record.version) || record.version < 1
    || typeof record.neighbourhoodId !== 'string'
    || !['request', 'sos', 'path', 'shelter', 'hazard'].includes(record.kind)) {
    throw new Error('The opted-in message is not a valid ledger event.');
  }
  const serializedRecord = JSON.stringify(record);
  if (Buffer.byteLength(serializedRecord, 'utf8') > 65536) {
    throw new Error('The opted-in ledger event exceeds the 64 KiB limit.');
  }
  return {
    eventId: message.id,
    recordId: record.id,
    recordVersion: record.version,
    sourceDeviceId: message.senderId,
    createdAt: message.createdAt,
    receivedAt: Date.now(),
    neighbourhoodId: record.neighbourhoodId,
    kind: record.kind,
    record: JSON.parse(serializedRecord),
  };
}

export function createLedgerSync({ writeEvent, queueFile, retryMs = 5000, log = console.error }) {
  const pending = new Map();
  let started = false;
  let startWork;
  let flushWork;
  let persistWork = Promise.resolve();
  let retryTimer;

  function persistQueue() {
    if (!queueFile) return Promise.resolve();
    const snapshot = JSON.stringify([...pending.values()]);
    persistWork = persistWork.then(async () => {
      await mkdir(dirname(queueFile), { recursive: true });
      const temporaryPath = `${queueFile}.${process.pid}.tmp`;
      await writeFile(temporaryPath, snapshot, { mode: 0o600 });
      await rename(temporaryPath, queueFile);
    });
    return persistWork;
  }

  async function restoreQueue() {
    if (!queueFile) return;
    let raw;
    try {
      raw = await readFile(queueFile, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return;
      throw new Error(`Could not read the ledger retry queue at ${queueFile}.`, { cause: error });
    }
    let events;
    try {
      events = JSON.parse(raw);
    } catch (error) {
      throw new Error(`The ledger retry queue at ${queueFile} is invalid JSON.`, { cause: error });
    }
    if (!Array.isArray(events) || events.length > MAX_PENDING_EVENTS || events.some(event =>
      !event || typeof event.eventId !== 'string' || typeof event.recordId !== 'string' || !event.record
    )) {
      throw new Error(`The ledger retry queue at ${queueFile} has an invalid shape.`);
    }
    for (const event of events) pending.set(event.eventId, event);
  }

  function start() {
    startWork ??= (async () => {
      await restoreQueue();
      started = true;
      retryTimer = setInterval(() => {
        void flush().catch(error => log(`[ledger] Retry failed: ${error.message}`));
      }, retryMs);
      retryTimer.unref?.();
      await flush();
    })();
    return startWork;
  }

  async function drain() {
    for (const [eventId, event] of pending) {
      try {
        await writeEvent(event);
      } catch (error) {
        log(`[ledger] Event ${eventId} remains queued: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
      pending.delete(eventId);
      await persistQueue();
      log(`[ledger] Synced event ${eventId} to the shared ledger.`);
    }
  }

  function flush() {
    if (flushWork) return flushWork;
    flushWork = drain().finally(() => { flushWork = undefined; });
    return flushWork;
  }

  async function enqueue(message) {
    if (message.cloudSync !== true) return;
    await start();
    if (!pending.has(message.id) && pending.size >= MAX_PENDING_EVENTS) {
      throw new Error('The ledger retry queue is full; this event was not queued for cloud sync.');
    }
    if (!pending.has(message.id)) {
      pending.set(message.id, messageToLedgerEvent(message));
      await persistQueue();
    }
    await flush();
  }

  async function close() {
    if (retryTimer) clearInterval(retryTimer);
    if (startWork) await startWork;
    await flush();
    await persistWork;
  }

  return {
    start,
    enqueue,
    flush,
    close,
    pendingCount: () => pending.size,
  };
}

async function ensureTable(client, tableName) {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
  } catch (error) {
    if (error?.name !== 'ResourceNotFoundException') throw error;
    try {
      await client.send(new CreateTableCommand({
        TableName: tableName,
        AttributeDefinitions: [{ AttributeName: 'eventId', AttributeType: 'S' }],
        KeySchema: [{ AttributeName: 'eventId', KeyType: 'HASH' }],
        BillingMode: 'PAY_PER_REQUEST',
      }));
    } catch (createError) {
      if (createError?.name !== 'ResourceInUseException') throw createError;
    }
  }

  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const response = await client.send(new DescribeTableCommand({ TableName: tableName }));
    if (response.Table?.TableStatus === 'ACTIVE') return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`DynamoDB table "${tableName}" did not become active.`);
}

export function createDynamoLedger({
  tableName,
  endpoint,
  region = process.env.AWS_REGION || 'us-east-1',
  accessKeyId = process.env.AWS_ACCESS_KEY_ID || 'test',
  secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || 'test',
  client: providedClient,
  queueFile,
  retryMs,
  log,
}) {
  if (!tableName) throw new Error('A DynamoDB ledger table name is required.');
  const client = providedClient ?? new DynamoDBClient({
    region,
    ...(endpoint ? { endpoint, credentials: { accessKeyId, secretAccessKey } } : {}),
  });
  let tableWork;
  const writeEvent = async event => {
    tableWork ??= ensureTable(client, tableName).catch(error => {
      tableWork = undefined;
      throw error;
    });
    await tableWork;
    try {
      await client.send(new PutItemCommand({
        TableName: tableName,
        Item: {
          eventId: { S: event.eventId },
          recordId: { S: event.recordId },
          recordVersion: { N: String(event.recordVersion) },
          sourceDeviceId: { S: event.sourceDeviceId },
          createdAt: { N: String(event.createdAt) },
          receivedAt: { N: String(event.receivedAt) },
          neighbourhoodId: { S: event.neighbourhoodId },
          kind: { S: event.kind },
          payload: { S: JSON.stringify(event.record) },
        },
        ConditionExpression: 'attribute_not_exists(#eventId)',
        ExpressionAttributeNames: { '#eventId': 'eventId' },
      }));
    } catch (error) {
      if (error?.name !== 'ConditionalCheckFailedException') throw error;
    }
  };
  const sync = createLedgerSync({ writeEvent, queueFile, retryMs, log });
  return {
    ...sync,
    close: async () => {
      await sync.close();
      client.destroy();
    },
  };
}
