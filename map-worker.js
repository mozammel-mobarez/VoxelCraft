'use strict';

const { parentPort } = require('node:worker_threads');
const { renderMapSnapshot } = require('./server');

parentPort.on('message', ({ id, snapshot }) => {
  try {
    parentPort.postMessage({ id, result: renderMapSnapshot(snapshot) });
  } catch (error) {
    parentPort.postMessage({ id, error: error.message });
  }
});
