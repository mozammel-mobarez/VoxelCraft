'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const { test } = require('node:test');
const { Worker } = require('node:worker_threads');

test('map worker refreshes an edited tile and preserves neighboring terrain', { timeout: 12000 }, async (t) => {
  const worker = new Worker(path.join(__dirname, '..', 'map-worker.js'));
  t.after(() => worker.terminate());
  const metadata = { worldId: 'main', seed: 18699877, revision: 0, step: 1, size: 64 };
  const coords = [[0, 0], [1, 0]];
  async function render(id, cells, revision) {
    const reply = once(worker, 'message');
    worker.postMessage({ id, snapshot: { metadata: { ...metadata, revision }, coords, cells } });
    const [message] = await reply;
    assert.equal(message.id, id);
    assert.equal(message.error, undefined);
    return message.result;
  }
  const original = await render(1, new Map(), 0);
  const changed = await render(2, new Map([['1,1', [['30,79,30', 17]]]]), 1);
  assert.notEqual(changed.tiles[0].indices, original.tiles[0].indices);
  assert.equal(changed.tiles[1].indices, original.tiles[1].indices);
  assert.equal(changed.tiles[1].revision, 1);
  const restored = await render(3, new Map(), 2);
  assert.equal(restored.tiles[0].indices, original.tiles[0].indices);
});
