import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { launch } from '../../tools/visual/browser.mjs';
import { daemonFlow, root, servePage, until } from './harness.mjs';

const OLD_KEY = 'sample-key-that-expires-1234';
const NEW_KEY = 'sample-key-that-works-5678';

/** Answers like the API of OpenAI, which accepts one key at a time. */
async function startApi() {
  let accepted = OLD_KEY;
  const server = createServer((request, response) => {
    const send = (status, type, body) => response.writeHead(status, { 'content-type': type }).end(body);
    request.resume();
    if (request.headers.authorization !== `Bearer ${accepted}`) {
      return send(401, 'application/json', JSON.stringify({ error: { message: 'Incorrect API key provided.', code: 'invalid_api_key' } }));
    }
    if (request.method === 'GET') return send(200, 'application/json', JSON.stringify({ data: [{ id: 'gpt-6.3-astra' }] }));
    const part = { model: 'gpt-6.3-astra', choices: [{ index: 0, delta: { content: 'Here is the first sketch.' }, finish_reason: 'stop' }] };
    send(200, 'text/event-stream', `data: ${JSON.stringify(part)}\n\ndata: [DONE]\n\n`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close(), renewKey: () => { accepted = NEW_KEY; } };
}

/** Answers the page like the Rust side of the desktop app, with the providers and one chat of the real agentd. */
export function standInShell(session) {
  const callbacks = new Map();
  const ask = async (path, body, method = body ? 'POST' : 'GET') => {
    const answer = await fetch(path, { method, ...(body && { body: JSON.stringify(body) }) });
    const value = await answer.json();
    if (!answer.ok) throw { kind: 'refused', message: value.error };
    return value;
  };
  const login = async (provider, path, body) => (await ask(`/v1/providers/${provider}/login${path}`, body)).login;
  const answers = {
    home_status: () => ({ kind: 'local' }),
    chat_reminders: () => ({ items: [] }),
    claim_reminders: () => ({ bots: [] }),
    load_documents: () => Object.fromEntries(Object.entries(sessionStorage).filter(([key]) => key.startsWith('saved:')).map(([key, text]) => [key.slice(6), text])),
    save_document: ({ key, text }) => sessionStorage.setItem(`saved:${key}`, text),
    desktop_status: () => ({ agentd: { state: 'connected', url: 'http://127.0.0.1' }, shortcut: { state: 'off' }, trayShown: false, notifications: null, hyprland: null, openAtLogin: false }),
    provider_overview: ({ configuredOnly }) => ask(`/v1/providers${configuredOnly ? '?configured=1' : ''}`),
    add_agent: ({ agent }) => ask('/v1/providers/agents', agent),
    remove_agent: ({ provider }) => ask(`/v1/providers/agents/${provider}`, undefined, 'DELETE'),
    provider_account: ({ provider, action }) => ask(`/v1/providers/${provider}/accounts`, action),
    save_provider_key: ({ provider, value }) => ask(`/v1/providers/${provider}/key`, { value }, 'PUT'),
    login_status: ({ provider }) => login(provider, ''),
    start_login: ({ provider, method }) => login(provider, '', { method }),
    submit_login_code: ({ provider, code }) => login(provider, '/code', { code }),
    send_message: ({ text, turnId, selection }) => ask(`/v1/sessions/${session}/messages`, { text, turnId, selection }).then(() => null),
    async follow({ updates }) {
      let index = 0;
      const send = (message) => callbacks.get(updates.id)({ index: index++, message });
      let after = 0;
      send({ kind: 'opening', lastSeq: (await ask(`/v1/sessions/${session}`)).lastSeq });
      const read = async () => {
        const { events } = await ask(`/v1/sessions/${session}/events?after=${after}`);
        after = events.at(-1)?.seq ?? after;
        if (events.length > 0) send({ kind: 'events', events });
        setTimeout(read, 50);
      };
      await read();
    },
  };
  globalThis.isTauri = true;
  globalThis.openedPages = [];
  globalThis.open = (url) => void globalThis.openedPages.push(url);
  globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  globalThis.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' } },
    transformCallback: (run) => callbacks.set(callbacks.size + 1, run).size,
    unregisterCallback: () => {},
    invoke: async (command, args) => (await answers[command]?.(args)) ?? null,
  };
}

async function useTab(tab, { agent, step, folder, page, session, api }) {
  const becomes = (expression) => until(expression, () => tab.evaluate(`Boolean(${expression})`));
  const sees = (selector, text) => becomes(`[...document.querySelectorAll(${JSON.stringify(selector)})].some((el) => el.checkVisibility() && el.innerText.includes(${JSON.stringify(text)}))`);
  const press = async (selector) => {
    await becomes(`document.querySelector(${JSON.stringify(selector)})?.matches(':not(:disabled)')`);
    await tab.click(selector);
  };
  const enterKey = async (scope, key) => {
    const field = `${scope} input[type="password"][name="key"]`;
    // A notice can cover the field for a few seconds.
    await becomes(`!document.querySelector('.toast')`);
    await press(field);
    assert.equal(await tab.evaluate(`document.activeElement.matches(${JSON.stringify(field)})`), true, 'the key field has focus before typing');
    await tab.type(key);
    assert.equal(await tab.evaluate(`document.querySelector(${JSON.stringify(field)}).value.length`), key.length, 'the key field received the whole input');
  };
  const pressButton = async (scope, label) => {
    const found = `[...document.querySelectorAll(${JSON.stringify(`${scope} button`)})].find((el) => [el.ariaLabel, el.innerText.trim()].includes(${JSON.stringify(label)}) && !el.disabled)`;
    await becomes(found);
    await tab.evaluate(`${found}.click()`);
  };
  const shoot = async (name) => {
    await tab.wait(400);
    writeFileSync(join(folder, `${name}.png`), await tab.screenshot());
  };
  const open = async () => {
    await tab.open(`${page.url}/?theme=dark`);
    await becomes(`document.querySelector('.composer .picker-trigger')`);
    await tab.wait(300);
    if (await tab.evaluate(`Boolean(document.querySelector('.dialog-onboarding[open]'))`)) await tab.key('Escape');
    await becomes(`!document.querySelector('dialog[open]')`);
    await press('[data-action="skip-interview"]');
  };
  const PAGE = 'dialog[open] .settings-page';
  const openProvider = async (brand) => {
    await tab.key(',', { ctrl: true });
    await press('dialog[open] [data-page="providers"]');
    await sees(`${PAGE} .s-top h2`, 'Providers');
    if (brand) await press(`${PAGE} [data-provider="${brand}"]`);
  };
  const close = async () => {
    await press('dialog[open] [data-action="close-dialog"]');
    await becomes(`!document.querySelector('dialog[open]')`);
  };
  const send = async (text) => {
    await tab.click('#composer-input');
    await tab.type(text);
    await tab.key('Enter');
  };
  const finishSignIn = async (scope) => {
    await press(`${scope} :is(.login-code, .sign-in-steps) input[type="text"]`);
    await tab.type('good-code');
    await tab.key('Enter');
  };
  const openAccount = async (label) => {
    const head = `[...document.querySelectorAll('.s-item-head')].find((el) => el.querySelector('b').firstChild.data === ${JSON.stringify(label)})`;
    await becomes(head);
    await tab.evaluate(`${head}.ariaExpanded === 'true' || ${head}.click()`);
  };
  const isDefault = (label) => becomes(`[...document.querySelectorAll('.s-item-head')].some((el) => el.querySelector('b').firstChild.data === ${JSON.stringify(label)} && el.querySelector('.s-chip')?.innerText === 'Default')`);
  /** Signs in to one more account of Claude Code and names it. */
  const addClaude = async (label, others) => {
    await pressButton(PAGE, 'Sign in: Claude Code');
    await finishSignIn(PAGE);
    const added = await until('the new account', async () => (await overview()).accounts.find((each) => each.provider === 'claude-cli' && !each.isNew && !others.includes(each.label)));
    await openAccount(added.label);
    await pressButton(PAGE, 'Rename');
    await press(`${PAGE} .s-sheet [name="label"]`);
    await tab.evaluate('document.activeElement.select()');
    await tab.type(label);
    await tab.key('Enter');
  };
  const overview = () => agent.http('GET', '/v1/providers');
  const names = async (provider) => (await overview()).accounts.filter((each) => each.provider === provider && !each.isNew).map(({ label, isDefault }) => label + (isDefault ? '*' : ''));
  const lastEnd = async () => (await agent.events(session)).findLast(({ kind }) => kind === 'turn_ended');
  const profiles = join(agent.home, 'provider-accounts');
  const expire = () => { for (const id of readdirSync(profiles)) writeFileSync(join(profiles, id, 'sign-in'), 'expired'); };

  await tab.call('Page.addScriptToEvaluateOnNewDocument', { source: `(${standInShell})(${JSON.stringify(session)})` });
  await step('nobody signed in, so every provider offers its ways in and none is in the picker', async () => {
    assert.deepEqual((await overview()).accounts, []);
    await open();
    await sees('.picker-trigger', 'Connect a provider');
    await press('.composer .picker-trigger');
    await sees('.picker', 'No providers connected');
    await shoot('1-picker-empty');
    await tab.key('Escape');
    await openProvider();
    await sees(PAGE, 'No provider is connected.');
    await sees(`${PAGE} [data-provider="anthropic"]`, 'or an API key');
    await shoot('2-providers');
    await press(`${PAGE} [data-provider="anthropic"]`);
    await sees(`${PAGE} button`, 'Sign in');
    await sees(`${PAGE} button`, 'Add API key');
    assert.equal(await tab.evaluate(`document.querySelectorAll('[data-item]').length`), 0);
    await shoot('3-claude-empty');
  });
  await step('name two accounts, switch the default and select a model', async () => {
    await pressButton(PAGE, 'Sign in: Claude Code');
    await becomes('globalThis.openedPages.length > 0');
    assert.deepEqual(await tab.evaluate('globalThis.openedPages'), [await tab.evaluate(`document.querySelector('.sign-in-steps a').href`)]);
    await pressButton('.sign-in-steps', 'Cancel');
    await addClaude('Work', []);
    await until('the account', async () => (await names('claude-cli')).join() === 'Work*');
    await sees(PAGE, 'Set in config.json');
    assert.equal(await tab.evaluate(`document.querySelectorAll('[aria-label^="Set default"]').length`), 0);
    await shoot('4-claude-one');
    await addClaude('Personal', ['Work']);
    await until('the second account', async () => (await names('claude-cli')).join() === 'Work*,Personal');
    await press('[aria-label="Set default: Personal"]');
    await until('Personal to be the default', async () => (await names('claude-cli')).join() === 'Work,Personal*');
    await isDefault('Personal');
    await shoot('5-claude-two');
    await close();
    await press('.composer .picker-trigger');
    await becomes(`document.querySelector('.picker [data-shelf="anthropic"]')`);
    assert.deepEqual(await tab.evaluate(`[...document.querySelectorAll('.picker-rail [data-shelf]')].map((el) => el.dataset.shelf)`), ['favorites', 'anthropic']);
    await press('.picker [data-model="claude-cli:opus"]');
    await shoot('6-picker');
    await tab.key('Escape');
  });
  await step('an expired sign-in asks to sign in again, and Send again gets the answer', async () => {
    expire();
    assert.deepEqual(await names('claude-cli'), ['Work', 'Personal*']);
    await send('Draw the seed swap poster');
    await sees('.access', 'Sign in to Claude Code again');
    await sees('.access', '“Personal”');
    const { status, access } = await lastEnd();
    assert.deepEqual([status, access.trouble, access.provider, access.account.label], ['failed', 'sign_in', 'claude-cli', 'Personal']);
    await shoot('7-sign-in-card');
    await pressButton('.access', 'Sign in again');
    await sees('.access', 'Open the sign-in page');
    await shoot('8-signing-in');
    await finishSignIn('.access');
    await sees('.access', 'Your message is still here.');
    await shoot('9-signed-in');
    await pressButton('.access', 'Send again');
    await sees('.bubble', "You'll have two directions");
    await becomes(`!document.querySelector('.access')`);
    await shoot('10-answered');
  });
  await step('the selected account survives a restart of agentd and the page', async () => {
    await tab.open('about:blank');
    await agent.shutDown();
    await agent.boot();
    assert.deepEqual(await names('claude-cli'), ['Work', 'Personal*']);
    await tab.open(`${page.url}/?theme=dark`);
    await becomes("document.querySelector('.composer .picker-trigger')");
    await openProvider('anthropic');
    await sees('.s-item-head', 'Work');
    await isDefault('Personal');
    await shoot('10-restarted');
    await close();
  });
  await step('removing the default moves it, and removing the last account leaves none', async () => {
    await openProvider('anthropic');
    for (const [label, left] of [['Personal', 'Work*'], ['Work', '']]) {
      await openAccount(label);
      await pressButton(PAGE, `Remove ${label}`);
      if (!left) await shoot('11-remove');
      await pressButton('.s-sure', 'Remove');
      await until(`${label} to go`, async () => (await names('claude-cli')).join() === left);
      await becomes(`![...document.querySelectorAll('.s-item-head b')].some((el) => el.firstChild.data === ${JSON.stringify(label)})`);
    }
    await sees(`${PAGE} button`, 'Sign in');
    await close();
    await send('Are you still there?');
    await sees('.access', 'Sign in to Claude Code');
    await shoot('12-no-account-card');
  });
  await step('a refused API key asks for a new one in the chat, and never records it', async () => {
    await openProvider('openai');
    await pressButton(PAGE, 'Add API key');
    await enterKey(`${PAGE} .s-sheet`, OLD_KEY);
    await press(`${PAGE} .s-sheet [type="submit"]`);
    await until('the account', async () => (await names('openai')).join() === 'API key*');
    await close();
    await press('.composer .picker-trigger');
    await press('.picker [data-model="openai:gpt-6.3-astra"]');
    await tab.key('Escape');
    await sees('.access', 'Send again');
    api.renewKey();
    await send('Make the seed packet bigger');
    await sees('.access', 'OpenAI needs a new API key');
    await sees('.access', '“API key”');
    assert.equal((await lastEnd()).access.trouble, 'api_key');
    await shoot('13-key-card');
    await tab.call('Emulation.setDeviceMetricsOverride', { width: 400, height: 820, deviceScaleFactor: 1, mobile: false });
    await tab.evaluate(`document.documentElement.dataset.theme = 'light'`);
    assert.equal(await tab.evaluate(`[...document.querySelectorAll('.access, .access *')].every((el) => el.getBoundingClientRect().right <= innerWidth)`), true, 'the card fits a narrow window');
    await shoot('13-key-card-narrow-light');
    // Exercise recovery in the narrow layout before resizing can move the input under the pointer.
    await enterKey('.access', NEW_KEY);
    await pressButton('.access', 'Save key');
    await sees('.access', 'Your message is still here.');
    await tab.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
    await tab.evaluate(`document.documentElement.dataset.theme = 'dark'`);
    await shoot('14-key-saved');
    await pressButton('.access', 'Send again');
    await sees('.bubble', 'Here is the first sketch.');
    const seen = JSON.stringify([await agent.events(session), await overview()]) + readFileSync(join(folder, 'daemon.log'), 'utf8')
      + (await tab.evaluate(`document.documentElement.outerHTML + JSON.stringify({ ...sessionStorage, ...localStorage })`));
    for (const key of [OLD_KEY, NEW_KEY]) assert.equal(seen.includes(key), false, 'a key left its account');
  });
  await step('the accounts are the same after agentd restarts', async () => {
    const before = (await overview()).accounts;
    await tab.open('about:blank');
    await agent.shutDown();
    await agent.boot();
    assert.deepEqual((await overview()).accounts, before);
  });
  await step('the page reported no error', () => assert.deepEqual(tab.errors, []));
}

/** Puts programs that nobody has signed in to in front of the ones on this computer. */
function installPrograms({ programs, home }) {
  mkdirSync(programs, { recursive: true });
  const install = (name, script, ...args) => writeFileSync(join(programs, name), `#!/bin/sh\nexec '${process.execPath}' '${join(root, script)}' ${args.map((arg) => `'${arg}'`).join(' ')} "$@"\n`, { mode: 0o755 });
  install('claude', 'test/stub-claude.mjs');
  for (const [name, state] of Object.entries({ codex: {}, grok: {}, opencode: { version: '1.0.0' } })) {
    writeFileSync(join(home, `${name}.json`), JSON.stringify({ signedIn: false, ...state }));
    install(name, 'test/stub-cli.mjs', home, name);
  }
}

export const providerAccountsFlow = {
  name: 'provider-accounts',
  async run(context) {
    const api = await startApi();
    const flow = daemonFlow({
      causes: ['model request failed'],
      config: () => ({ provider: { kind: 'claude-cli' }, providers: [{ kind: 'openai', baseURL: api.url }, { kind: 'ollama', baseURL: 'http://127.0.0.1:9/v1' }] }),
      async run({ agent, step, folder }) {
        installPrograms(agent);
        const session = await agent.cli('new', 'provider accounts');
        const [page, browser] = await Promise.all([servePage(agent), launch()]);
        try {
          await useTab(await browser.page({ width: 1280, height: 860 }), { agent, step, folder, page, session, api });
        } finally {
          await browser.close();
          page.close();
        }
      },
    });
    try {
      await flow.run(context);
    } finally {
      api.close();
    }
  },
};
