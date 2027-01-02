import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

/** A Home with one data volume, and stand-ins for Docker. The new version saves a message when it starts. */
function setUp(t) {
  const folder = mkdtempSync(join(tmpdir(), 'skydocked-update-home-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const at = (...parts) => join(folder, ...parts);
  for (const name of ['bin', 'volume', 'updates']) mkdirSync(at(name));
  writeFileSync(at('volume/chats'), 'before');
  writeFileSync(at('running'), 'old');
  writeFileSync(at('name-old'), '/home');
  writeFileSync(at('name-new'), '/home-next');
  writeFileSync(at('old.json'), JSON.stringify([{ Config: { Hostname: 'home', Env: [] }, HostConfig: {}, Mounts: [{ Type: 'volume', Source: at('volume') }] }]));

  // The script asks Home through the client next to agentctl.
  writeFileSync(at('agentctl'), '');
  writeFileSync(at('package.json'), '{"type":"module"}');
  writeFileSync(at('client.js'), `const { HOME_ID, SILENT, WORKING } = process.env;
export const ApiClient = { local: () => ({ call: async () => {
  if (HOME_ID === SILENT) throw new Error('no answer');
  return { working: HOME_ID === WORKING };
} }) };`);

  const bin = (name, body) => {
    writeFileSync(at('bin', name), `#!/bin/bash\n${body}\n`);
    chmodSync(at('bin', name), 0o755);
  };
  bin('docker', `last=\${!#}
case "$*" in
  'image inspect -f'*) echo old-revision ;;
  'image inspect'*) echo '[{"Config":{}}]' ;;
  'inspect -f {{.Image}}'*) echo old-image ;;
  'inspect -f {{.Id}}'*) echo old ;;
  'inspect -f {{.Name}}'*) cat "$T/name-$last" ;;
  'inspect -f {{.State.Health.Status}}'*) [[ $last == "\${SICK:-}" ]] && echo unhealthy || echo healthy ;;
  inspect*) cat "$T/old.json" ;;
  exec*) HOME_ID=$2 "$NODE" "\${@:4:2}" "\${last//\\/usr\\/local\\/bin/$T}" ;;
  'rename old home') echo /home >"$T/name-old" ;;
  rename*) echo "/$last" >"$T/name-$2" ;;
  start*) echo "$2" >"$T/running"; [[ $2 != new ]] || echo after >"$T/volume/chats" ;;
  stop*) : >"$T/running" ;;
esac`);
  bin('curl', `cat >/dev/null; echo '{"Id":"new"}'`);
  bin('df', 'echo 99999999');
  bin('sleep', '');

  const update = (env = {}) => spawnSync('bash', [join(import.meta.dirname, 'update-home.sh'), 'home', 'image', 'new-revision'], {
    encoding: 'utf8',
    timeout: 20_000,
    env: { T: folder, NODE: process.execPath, SKYDOCKED_UPDATES: at('updates'), SKYDOCKED_TRIES: '2', PATH: `${at('bin')}:/usr/local/bin:/usr/bin:/bin`, ...env },
  });
  const read = (...parts) => readFileSync(at(...parts), 'utf8').trim();
  const kept = (name) => at('updates', readdirSync(at('updates')).find((entry) => entry !== 'lock'), name);
  return { update, kept, chats: () => read('volume/chats'), running: () => read('running') };
}

test('an update stays, with its new messages, when a Bot starts to work right after it', (t) => {
  const { update, chats, running } = setUp(t);
  const result = update({ WORKING: 'new' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(running(), 'new');
  assert.equal(chats(), 'after');
});

test('an update does not start while a Bot works', (t) => {
  const { update, chats, running } = setUp(t);
  const result = update({ WORKING: 'old' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /A Bot is working/);
  assert.equal(running(), 'old');
  assert.equal(chats(), 'before');
});

test('an update does not start when Home does not answer', (t) => {
  const { update, chats, running } = setUp(t);
  assert.equal(update({ SILENT: 'old' }).status, 1);
  assert.equal(running(), 'old');
  assert.equal(chats(), 'before');
});

for (const [fault, env] of [['is not healthy', { SICK: 'new' }], ['does not answer', { SILENT: 'new' }]]) test(`a new version that ${fault} goes, and the message says where its data is`, (t) => {
  const { update, kept, chats, running } = setUp(t);
  const result = update(env);
  assert.equal(result.status, 1);
  assert.equal(running(), 'old');
  assert.equal(chats(), 'before');
  assert.equal(readFileSync(join(kept('failed-data-0'), 'chats'), 'utf8').trim(), 'after');
  assert.ok(result.stderr.includes(kept('failed-data-')), result.stderr);
  assert.ok(existsSync(kept('volumes.tar')));
});
