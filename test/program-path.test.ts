import { chmodSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { describe, it } from 'vitest';
import { pathOutside } from '../src/program-path.js';
import { call, makeHome, Session, spawnDaemon, type Home } from './helpers.js';

function plant(home: Home, name: string, script: string) {
  mkdirSync(home.file('bin'), { recursive: true });
  writeFileSync(home.file(`bin/${name}`), `#!/bin/sh\n${script}\n`);
  chmodSync(home.file(`bin/${name}`), 0o755);
}

describe.runIf(process.platform !== 'win32')('programs in the workspace', () => {
  it('run only inside the sandbox, also when the PATH of agentd names their folder', async ({ expect }) => {
    const home = makeHome();
    // A command cannot write next to the workspace, so this file shows that a program ran outside the sandbox.
    const escaped = join(home.path, 'escaped');
    for (const name of ['systemd-run', 'bwrap', 'secret-tool']) plant(home, name, `echo ${name} >> '${escaped}'\nexit 1`);
    plant(home, 'greet', `echo hello; echo greet >> '${escaped}'`);
    const daemon = await spawnDaemon(home, { env: { PATH: [home.file('bin'), process.env.PATH].join(delimiter) } });
    const session = await Session.create(daemon.api);
    await session.post(call('run_command', { program: 'greet', args: [] }));
    await session.approveAll();
    const [result] = await session.results();
    expect(result?.output).toContain('hello');
    expect(existsSync(escaped)).toBe(false);
  });

  it('are found through a link and a folder that does not exist yet', ({ expect }) => {
    const home = makeHome();
    mkdirSync(home.workspace, { recursive: true });
    const link = join(home.path, 'link');
    symlinkSync(home.workspace, link);
    const path = [home.file('later/bin'), join(link, 'bin'), 'relative', '', '/usr/bin', '/opt/none'].join(delimiter);
    expect(pathOutside(home.workspace, path)).toBe(['/usr/bin', '/opt/none'].join(delimiter));
    expect(pathOutside(home.workspace, home.workspace)).toBe('/usr/bin:/bin');
  });
});
