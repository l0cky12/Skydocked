import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { doubleAlt } from '../docker/orbit-box-debian13/give-back.mjs';
import { viewerFiles } from '../docker/orbit-box-debian13/viewer.mjs';

const down = (timeStamp, more) => ({ type: 'keydown', key: 'Alt', timeStamp, ...more });
const up = (timeStamp, more) => ({ type: 'keyup', key: 'Alt', timeStamp, ...more });
const TWICE = [down(0), up(80), down(200), up(280)];
const givesBack = (events) => {
  const isDouble = doubleAlt();
  return events.map((event) => isDouble(event)).indexOf(true);
};

test('two presses of Alt give control back when the second one ends', () => {
  assert.equal(givesBack(TWICE), 3);
  assert.equal(givesBack([down(-2000), up(-1900), ...TWICE]), 5);
});

test('other uses of Alt keep control', () => {
  const uses = {
    'one press': [down(0), up(80)],
    'two slow presses': [down(0), up(80), down(900), up(980)],
    'a held key that repeats': [down(0), down(30, { repeat: true }), up(60), down(120), up(180)],
    'a long second press': [down(0), up(80), down(200), up(900)],
    'Alt with Tab': [down(0), { type: 'keydown', key: 'Tab', timeStamp: 40 }, { type: 'keyup', key: 'Tab', timeStamp: 60 }, up(80), down(200), up(280)],
    'Alt with F4 the second time': [down(0), up(80), down(200), { type: 'keydown', key: 'F4', timeStamp: 220 }, up(280)],
    'a letter between': [down(0), up(80), { type: 'keydown', key: 'a', timeStamp: 120 }, down(200), up(280)],
    'Alt with Ctrl': [down(0, { ctrlKey: true }), up(80, { ctrlKey: true }), down(200), up(280)],
    'a click with Alt': [down(0), { type: 'pointerdown', buttons: 1, timeStamp: 20 }, { type: 'pointerup', buttons: 0, timeStamp: 40 }, up(80), down(200), up(280)],
    'a held mouse button': [{ type: 'pointerdown', buttons: 1, timeStamp: -10 }, ...TWICE],
    'a switch to another window': [down(0), up(80), { type: 'blur', timeStamp: 100 }, down(200), up(280)],
  };
  for (const [use, events] of Object.entries(uses)) assert.equal(givesBack(events), -1, use);
});

test('the viewer of a box loads the code for the two presses', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'viewer-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'vnc.html'), '<html><head><title>noVNC</title>\n</head><body></body></html>');
  const send = viewerFiles(root);
  const server = createServer(({ url }, response) => send(url, response)).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`);
  assert.match(await (await get('/vnc.html')).text(), /import \{ watchViewer \} from '\.\/give-back\.mjs';/);
  const script = await get('/give-back.mjs');
  assert.equal(script.headers.get('content-type'), 'text/javascript');
  assert.equal(await script.text(), readFileSync(join(import.meta.dirname, '../docker/orbit-box-debian13/give-back.mjs'), 'utf8'));
  assert.equal((await get('/missing.js')).status, 404);
});
