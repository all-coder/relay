import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DescribeTableCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { createDynamoLedger, createLedgerSync } from './ledger.mjs';

test('queues only opted-in events and retries persisted events after restart', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'relay-ledger-'));
  const queueFile = join(directory, 'pending.json');
  t.after(() => rm(directory, { recursive: true, force: true }));

  const logs = [];
  let attempts = 0;
  const firstRun = createLedgerSync({
    queueFile,
    retryMs: 60000,
    log: message => logs.push(message),
    writeEvent: async () => {
      attempts++;
      throw new Error('Ledger unavailable.');
    },
  });
  await firstRun.start();
  await firstRun.enqueue({ id: 'private-event', cloudSync: false });
  assert.equal(firstRun.pendingCount(), 0);

  await firstRun.enqueue({
    id: 'opted-in-event',
    senderId: 'device-1',
    createdAt: 10,
    cloudSync: true,
    payload: {
      id: 'record-1',
      version: 1,
      neighbourhoodId: 'district-1',
      kind: 'sos',
    },
  });
  assert.equal(attempts, 1);
  assert.equal(firstRun.pendingCount(), 1);
  assert.match(await readFile(queueFile, 'utf8'), /opted-in-event/);

  await firstRun.close();
  assert.equal(firstRun.pendingCount(), 1);

  const stored = [];
  const secondRun = createLedgerSync({
    queueFile,
    retryMs: 60000,
    writeEvent: async event => stored.push(event.eventId),
  });
  await secondRun.start();
  assert.deepEqual(stored, ['opted-in-event']);
  assert.equal(secondRun.pendingCount(), 0);
  await secondRun.close();
});

test('writes one append-only DynamoDB entry per event ID', async () => {
  const items = new Map();
  const commands = [];
  const client = {
    async send(command) {
      commands.push(command);
      if (command instanceof DescribeTableCommand) return { Table: { TableStatus: 'ACTIVE' } };
      assert.ok(command instanceof PutItemCommand);
      const item = command.input.Item;
      const eventId = item.eventId.S;
      if (items.has(eventId)) {
        throw Object.assign(new Error('Duplicate event.'), { name: 'ConditionalCheckFailedException' });
      }
      items.set(eventId, item);
      return {};
    },
    destroy() {},
  };
  const ledger = createDynamoLedger({ tableName: 'relay-ledger-test', client, log: () => {} });
  const message = {
    id: 'event-1',
    senderId: 'device-1',
    createdAt: 10,
    cloudSync: true,
    payload: {
      id: 'record-1',
      version: 2,
      neighbourhoodId: 'district-1',
      kind: 'sos',
    },
  };

  await ledger.start();
  await ledger.enqueue(message);
  await ledger.enqueue(message);
  assert.equal(items.size, 1);
  assert.equal(items.get('event-1').recordVersion.N, '2');
  const putCommand = commands.find(command => command instanceof PutItemCommand);
  assert.equal(putCommand.input.ConditionExpression, 'attribute_not_exists(#eventId)');
  await ledger.close();
});
