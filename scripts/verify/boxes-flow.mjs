import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../../tools/visual/browser.mjs';
import { daemonFlow, readyHelper, root, servePage, until } from './harness.mjs';

const realHost = process.env.SKYDOCKED_BOX_TEST_HOST;
const box = `verify-${randomUUID().slice(0, 8)}`;

async function startMockEngine() {
  const child = spawn(process.execPath, ['--import', 'tsx', 'test/serve-docker-engine.ts'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  return readyHelper(child);
}

async function useTab(tab, { agent, step, folder, address, openDesktop }) {
  const becomes = (expression) => until(expression, () => tab.evaluate(`Boolean(${expression})`), 40_000);
  const shows = (selector) => becomes(`document.querySelector(${JSON.stringify(selector)})`);
  const hides = (selector) => becomes(`!document.querySelector(${JSON.stringify(selector)})`);
  const says = (selector, text) => becomes(`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`);
  const shoot = async (name) => {
    await tab.wait(400);
    writeFileSync(join(folder, `${name}.png`), await tab.screenshot());
  };
  const click = async (selector) => {
    await shows(selector);
    await tab.click(selector);
  };
  const fill = async (name, text) => {
    const field = `.settings-page .s-sheet [name="${name}"]`;
    await click(field);
    await tab.evaluate(`document.querySelector(${JSON.stringify(field)}).select()`);
    await tab.type(text);
  };
  // The form that was checked stays in the page behind the review, so only the visible one counts.
  const buttonNamed = (name) => `[...document.querySelectorAll('.settings-page button')].find((each) => each.offsetParent && !each.disabled && each.textContent === ${JSON.stringify(name)})`;
  const press = async (name) => {
    await becomes(buttonNamed(name));
    await tab.evaluate(`${buttonNamed(name)}.click()`);
  };
  const pick = async (name, label) => {
    await click(`[data-pick="${name}"]`);
    const item = `[...document.querySelectorAll('[role^="menuitem"]')].find((each) => each.textContent === ${JSON.stringify(label)})`;
    await becomes(item);
    await tab.evaluate(`${item}.click()`);
  };
  const choose = async (label) => {
    const choice = `[...document.querySelectorAll('.settings-page [role="radio"]')].find((each) => each.querySelector('b').textContent === ${JSON.stringify(label)})`;
    await becomes(choice);
    await tab.evaluate(`${choice}.click()`);
  };
  const goBack = () => click('[data-action="settings-back"]');
  const itemOf = (name) => `[data-item="homelab/${name}"]`;
  const inComputer = async (name, selector) => {
    const head = `${itemOf(name)} .s-item-head`;
    await shows(head);
    if (await tab.evaluate(`document.querySelector(${JSON.stringify(head)}).ariaExpanded !== 'true'`)) await tab.click(head);
    await shows(`${itemOf(name)} .s-inside`);
    return `${itemOf(name)} ${selector}`;
  };
  const isIn = (state, name = box) => shows(`[data-box="${name}"][data-state="${state}"]`);
  const placement = async () => (await agent.http('GET', '/v1/boxes/placement')).placement;
  const hosts = async () => (await agent.http('GET', '/v1/boxes')).hosts;
  const target = { host: 'homelab', box };
  const own = `${box}-own`;
  let bot;

  const readLink = async () => {
    await shows('[data-action="open-desktop"]');
    const link = await tab.evaluate('document.querySelector(\'[data-action="open-desktop"]\').href');
    assert.match(link, /^http:\/\/127\.0\.0\.1:\d+\/desktop\/vnc\.html#/);
    return link;
  };
  const closeDialog = async () => {
    await tab.key('Escape');
    await hides('[data-connection]');
    await shows('.settings-page');
  };

  await step('Settings looks for hosts on this PC, and leads to other hosts and shows BYO Cloud', async () => {
    await tab.evaluate('Skydocked.openSettings("boxes")');
    for (const place of ['[data-scan]', '[data-action="add-host"]', '[data-cloud]']) await shows(place);
    await becomes('!document.querySelector(\'[data-action="scan"]\').disabled');
    await shoot('1-no-hosts');
  });
  await step('a host that does not answer is refused with the reason, and the form stays open', async () => {
    await click('[data-action="add-host"]');
    await pick('platform', 'Docker');
    await fill('name', 'homelab');
    await fill('address', 'unix:///run/no-docker-here.sock');
    await press('Check connection');
    await says('.settings-page .s-sheet [role="alert"]', 'Docker is not running at this address');
    await shoot('2-host-refused');
  });
  await step('the check saves nothing, and Save host attaches the host', async () => {
    await fill('address', address);
    await press('Check connection');
    await says('.settings-page', 'Host connected');
    assert.deepEqual(await hosts(), []);
    await press('Save host');
    await shows('[data-detach="homelab"]');
  });
  await step('a new shared computer is reviewed first, and then sets itself up', async () => {
    await click('[data-action="new-computer"]');
    await shows('.settings-page .s-sheet [name="name"]');
    await goBack();
    await shows('[data-action="scan"]');
    // A second scan would add rows late and move the buttons below them.
    assert.equal(await tab.evaluate('document.querySelector(\'[data-action="scan"]\').disabled'), false);
    await click('[data-action="new-computer"]');
    await fill('name', box);
    await shoot('3-new-computer');
    await press('Review computer');
    await says('.settings-page', 'Assign later');
    assert.deepEqual((await hosts())[0].boxes.filter(({ name }) => name === box), []);
    await press('Create container');
    await isIn('running');
    await shoot('4-running');
  });
  if (!realHost) await step('replacing the computer during Bot selection requires a new choice', async () => {
    await click(await inComputer(box, `[data-assign="${box}"]`));
    await shows('.settings-page [data-bot]:enabled');
    const path = '/v1/boxes/hosts/homelab/boxes';
    const previous = (await hosts())[0].boxes.find(({ name }) => name === box);
    await agent.http('DELETE', `${path}/${box}/instances/${previous.instanceId}`);
    const { box: replacement } = await agent.http('POST', path, { name: box });
    assert.notEqual(replacement.instanceId, previous.instanceId);
    await says('.settings-page', 'select it again');
    await hides('.settings-page [data-bot]:enabled');
    assert.deepEqual((await placement()).assignments, []);
    await goBack();
    await isIn('running');
  });
  await step('a new default computer names the Bots that move to it', async () => {
    await click(await inComputer(box, `[data-default="${box}"]`));
    await says('.settings-page', 'Bots that follow the default');
    await shoot('5-change-default');
    await press('Change default');
    const screen = await inComputer(box, '[data-screen]');
    await shows(screen);
    bot = await tab.evaluate(`document.querySelector(${JSON.stringify(screen)}).dataset.screen`);
    assert.deepEqual((await placement()).defaultBox, target);
    // The desktop app tells agentd its Bots. A page in a browser does not.
    const { id: sessionId } = await agent.http('POST', '/v1/sessions', {});
    await agent.http('PUT', '/v1/agents', { agents: [{ id: bot, name: 'Verify', instructions: 'Help.', sessionId }] });
  });
  await step('Connect gives a desktop link on this computer that does not hold the token', async () => {
    await click(`[data-connect="${box}"]`);
    const link = await readLink();
    await shoot('6-connect');
    const { connection } = await agent.http('POST', `/v1/boxes/hosts/homelab/boxes/${box}/connect`, {});
    if (connection.phone) assert.ok(!link.includes(connection.phone.token));
    await closeDialog();
  });
  await step('a Bot has its own screen', async () => {
    await click(await inComputer(box, `[data-screen="${bot}"]`));
    const link = await readLink();
    await closeDialog();
    if (realHost) await openDesktop(link);
  });
  await step('Stop stops the computer, and Start runs it again', async () => {
    await click(await inComputer(box, `[data-stop="${box}"]`));
    await isIn('stopped');
    await shoot('8-stopped');
    await click(`[data-start="${box}"]`);
    await isIn('running');
  });
  await step('the default computer is not deleted before its Bots have another place to work', async () => {
    await click(await inComputer(box, `[data-delete="${box}"]`));
    await says('.s-sure', 'is the default computer');
    await shoot('9-in-use');
    await press('Change the default');
    await press('Stop using a default');
    await hides(await inComputer(box, '[data-screen]'));
    assert.equal((await placement()).defaultBox, null);
  });
  if (!realHost) await step('a new private reservation interrupts a second setup with a recovery action', async () => {
    await click(`.settings-page [data-bot="${bot}"]`);
    await choose('Create a private computer');
    await press('Set up computer');
    await shows('.settings-page .s-sheet [name="name"]');
    const name = `${box}-peer`;
    await agent.http('POST', '/v1/boxes/hosts/homelab/provision', { name, bot, isPrivate: true });
    await says('.settings-page', 'already has a private computer');
    await shows('.settings-page .s-sheet [type="submit"]:disabled');
    await shoot('10-already-private');
    await click('[data-action="review-reservation"]');
    await isIn('running', name);
    await agent.http('PUT', `/v1/boxes/placement/bots/${bot}`, { target: null });
    const peer = (await hosts())[0].boxes.find((item) => item.name === name);
    await agent.http('DELETE', `/v1/boxes/hosts/homelab/boxes/${name}/instances/${peer.instanceId}`);
    await hides(`[data-box="${name}"]`);
  });
  await step('a Bot gets a private computer from its own page', async () => {
    await click(`.settings-page [data-bot="${bot}"]`);
    await choose('Create a private computer');
    await press('Set up computer');
    await fill('name', own);
    await shoot('11-private');
    await press('Review computer');
    await press('Create container');
    await isIn('running', own);
    const { assignments, privateBoxes } = await placement();
    const expected = [{ bot, target: { host: 'homelab', box: own } }];
    assert.deepEqual([assignments, privateBoxes], [expected, expected]);
  });
  await step('the Bot moves to the shared computer, and then back to the default', async () => {
    await click(await inComputer(own, `[data-way="bot:${bot}"]`));
    await choose('Use an existing computer');
    await press('Review change');
    await press('Save assignment');
    await shows(await inComputer(box, `[data-screen="${bot}"]`));
    assert.deepEqual((await placement()).assignments, [{ bot, target }]);
    await click(await inComputer(box, `[data-way="bot:${bot}"]`));
    await choose('Use the default computer');
    await press('Review change');
    await press('Save assignment');
    await hides(await inComputer(box, `[data-screen="${bot}"]`));
    assert.deepEqual((await placement()).assignments, []);
  });
  await step('Delete asks first, then removes the computer', async () => {
    for (const name of [own, box]) {
      await click(await inComputer(name, `[data-delete="${name}"]`));
      await says('.s-sure', `Delete ${name}?`);
      await isIn('running', name);
      await click('.s-sure .is-danger');
      await hides(`[data-box="${name}"]`);
    }
    assert.deepEqual((await hosts())[0].boxes.filter(({ name }) => name === box || name === own), []);
  });
  await step('Detach forgets the host', async () => {
    await click('[data-detach="homelab"]');
    await says('.s-sure', 'keep running');
    await click('.s-sure .is-solid');
    await hides('[data-detach="homelab"]');
    assert.deepEqual(await hosts(), []);
  });
  await step('the page reported no error', () => assert.deepEqual(tab.errors, []));
}

export const boxesFlow = daemonFlow({
  name: 'boxes',
  async run({ agent, step, folder }) {
    const engine = realHost ? { address: realHost, close() {} } : await step('mock Docker engine starts', startMockEngine);
    let page, browser;
    try {
      page = await servePage(agent);
      browser = await launch();
      const openDesktop = async (link) => {
        const desktop = await browser.page({ width: 1440, height: 900 });
        await desktop.open(link);
        await until('the desktop to appear', () => desktop.evaluate('document.documentElement.classList.contains("noVNC_connected")'));
        await desktop.wait(6_000);
        writeFileSync(join(folder, '7-desktop.png'), await desktop.screenshot());
      };
      const tab = await browser.page({ width: 1536, height: 912 });
      await tab.open(`${page.url}/?agentd&theme=dark`);
      await useTab(tab, { agent, step, folder, address: engine.address, openDesktop }).catch(async (error) => {
        writeFileSync(join(folder, 'failed.png'), await tab.screenshot());
        throw error;
      });
    } finally {
      page?.close();
      await Promise.all([browser?.close(), engine.close()]);
    }
  },
});
