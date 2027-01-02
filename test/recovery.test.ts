import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, vi } from 'vitest';
import { loadOrCreateToken } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { DISK_FULL, hasRoom, isDiskFull } from '../src/disk.js';
import { EventLog } from '../src/events.js';
import { FakeProvider } from '../src/fake.js';
import type { ModelReply, ModelRequest } from '../src/provider.js';
import { openKeychain } from '../src/keychain.js';
import { call, closeLater, expectPrivateFile, makeHome, Session, startInProcess, until } from './helpers.js';

const PASSWORD = 'correct-horse-battery';

it('goes on with a turn once a full disk has space again, and asks no model meanwhile', async ({ expect, onTestFinished }) => {
  const disk = { full: true, fillsUp: true, checks: 0 };
  class FillsDisk extends FakeProvider {
    override async complete(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
      disk.full = disk.fillsUp;
      return super.complete(request, signal);
    }
  }
  const provider = new FillsDisk();
  const { api } = await startInProcess(makeHome(), provider);
  const session = await Session.create(api);
   
  const append = EventLog.prototype.append;
  const appending = vi.spyOn(EventLog.prototype, 'append').mockImplementation(function (this: EventLog, sessionId, bodies) {
    if (disk.full) throw Object.assign(new Error('database or disk is full'), { code: 'SQLITE_FULL' });
    append.call(this, sessionId, bodies);
  });
  const checking = vi.spyOn(EventLog.prototype, 'hasRoom').mockImplementation(() => {
    disk.checks++;
    return !disk.full;
  });
  onTestFinished(() => {
    appending.mockRestore();
    checking.mockRestore();
  });
  await expect(session.post('hello')).rejects.toThrow(DISK_FULL);

  disk.full = false;
  await session.post('hello');
  await until('a check for space', () => disk.checks > 0);
  expect(provider.requests).toHaveLength(1);
  expect(await session.view()).toMatchObject({ status: 'running' });

  disk.fillsUp = false;
  disk.full = false;
  await session.settled();
  expect(await session.view()).toMatchObject({ status: 'idle', lastTurn: { status: 'completed' } });
  expect(provider.requests).toHaveLength(2);
});

it('knows a full database, and finds out whether a folder takes data', ({ expect }) => {
  const home = makeHome();
  const db = closeLater(openDatabase(join(home.path, 'agentd.sqlite')));
  db.exec('CREATE TABLE filler (text TEXT)');
  db.pragma(`max_page_count = ${String(db.pragma('page_count', { simple: true }))}`);
  const fill = () => db.prepare('INSERT INTO filler VALUES (?)').run('x'.repeat(1_000_000));
  expect(fill).toThrow();
  try {
    fill();
  } catch (error) {
    expect(isDiskFull(error)).toBe(true);
  }
  expect(isDiskFull(new Error('full'))).toBe(false);
  expect(hasRoom(home.path)).toBe(true);
  expect(hasRoom(join(home.path, 'missing'))).toBe(false);
});

it('makes a new token when a power cut left an empty file, and keeps a saved one', ({ expect }) => {
  const home = makeHome();
  const path = join(home.path, 'token');
  writeFileSync(path, '', { mode: 0o600 });
  const token = loadOrCreateToken(home.path);
  expect(token).toMatch(/^[0-9a-f]{64}$/);
  expect(readFileSync(path, 'utf8')).toBe(token);
  expectPrivateFile(path);
  expect(loadOrCreateToken(home.path)).toBe(token);
});

it('hides the password of a saved website login after a restart, before anything reads the login', async ({ expect }) => {
  const home = makeHome({ browser: { path: '/missing' } });
  const first = await startInProcess(home);
  await first.api.call('PUT', '/v1/browser/logins/shop.example', { username: 'ada', password: PASSWORD });
  await first.daemon.stop();

  writeFileSync(home.file('notes.txt'), `the password is ${PASSWORD}`);
  const { api } = await startInProcess(home);
  const session = await Session.create(api);
  await session.send(call('read_file', { path: 'notes.txt' }));
  const [result] = await session.results();
  expect(result).toMatchObject({ status: 'ok', output: expect.stringContaining('the password is') as string });
  expect(JSON.stringify(await session.events())).not.toContain(PASSWORD);
});

it('hides the saved logins after the keyring of the user was locked at first', async ({ expect }) => {
  const home = makeHome({ browser: { path: '/missing' } });
  const first = await startInProcess(home);
  await first.api.call('PUT', '/v1/browser/logins/shop.example', { username: 'ada', password: PASSWORD });
  await first.daemon.stop();

  writeFileSync(home.file('notes.txt'), `the password is ${PASSWORD}`);
  const keyring = { locked: true, opened: 0 };
  const { api } = await startInProcess(home, new FakeProvider(), { openVault: async () => {
    if (keyring.locked) throw new Error('the keyring is locked');
    keyring.opened++;
    return openKeychain({ home: home.path, backend: 'encrypted-file' });
  } });
  const session = await Session.create(api);
  await session.send('hello');
  keyring.locked = false;
  await session.send('hello again');
  await until('the keyring to open', () => keyring.opened > 0);
  await session.send(call('read_file', { path: 'notes.txt' }));
  expect(JSON.stringify(await session.events())).toContain('the password is');
  expect(JSON.stringify(await session.events())).not.toContain(PASSWORD);
});
