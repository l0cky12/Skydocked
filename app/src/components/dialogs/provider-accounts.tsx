import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isUsable } from "../../core/providers/catalog";
import type { AccountAction, CliStatus, LoginMethod, Overview, ProviderAccount } from "../../core/providers/types";
import { isSimulated } from "../../native/bridge";
import { aimAt, opensSignIn, providers, useProviders } from "../../ui/models";
import { toast } from "../../ui/overlay-state";
import { textIn } from "./form";
import { AgentSection } from "./provider-agent";
import { cliNoteOf, installNoteOf, LOGIN_ENDINGS, otherMethodText, useRequest } from "./provider-cli";
import {
  accountStanding, canAddKey, countOf, CUSTOM, flowOf, keySource, leftBehind, PLANS, PRIMARY, signsIn, troubleWith, wayOf, worksWithoutAccount,
  type Entry, type Flow, type ProviderGroup,
} from "./provider-entries";
import { keyTroubleOf } from "./provider-keys";
import { Models } from "./provider-models";
import { InstallerOutput, Steps } from "./provider-steps";
import { Buttons, Chip, Finder, Item, None, SettingField, Sheet, Status, Sure, Tell, useItems } from "./setting-parts";
import { Row, Section } from "./setting-rows";

const SEARCH_FROM = 6;
const keyNameOf = ({ cli, name }: Entry) => cli?.agent?.keyName ?? (cli ? `${name} API key` : `${name.replace(/ API$/, "")} API key`);

/** Reads the form around it, and never leaves a key in its field. */
function takeKey(form: HTMLFormElement) {
  const data = new FormData(form);
  const field = form.querySelector<HTMLInputElement>('[name="key"]');
  if (field) field.value = "";
  return { field, value: textIn(data, "key").trim(), label: textIn(data, "label").trim(), endpoint: textIn(data, "endpoint").trim() };
}

const KeyInput = ({ ids, hint }: { ids: object; hint?: string }) => <input {...ids} type="password" name="key" placeholder={hint} autoComplete="off" spellCheck={false} />;

/** A `Sheet` whose fields are read when it is sent, so that a key never sits in the state of the page. */
function FormSheet({ title, confirm, busy, trouble, onSend, onCancel, children }: {
  title: string;
  confirm: string;
  busy: boolean;
  trouble: string;
  onSend: (form: HTMLFormElement) => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const from = useRef<Element | null>(null);
  useLayoutEffect(() => {
    from.current = document.activeElement;
    root.current?.querySelector("input")?.focus();
  }, []);
  const cancel = () => {
    onCancel();
    const asked = from.current;
    if (asked instanceof HTMLElement) setTimeout(() => asked.isConnected && asked.focus());
  };
  return (
    <div ref={root}>
      <Sheet title={title} confirm={busy ? "Saving…" : confirm} disabled={busy} onCancel={cancel} onSubmit={() => {
        const form = root.current?.querySelector("form");
        if (form && !busy) onSend(form);
      }}>
        {children}
        {trouble && <p className="is-trouble provider-trouble" role="alert">{trouble}</p>}
      </Sheet>
    </div>
  );
}

type Edit = "rename" | "replace" | "remove";

function AccountDetails({ entry, account, overview, home, onRemoved }: { entry: Entry; account: ProviderAccount; overview: Overview; home: boolean; onRemoved: () => void }) {
  const { provider, cli, api, accounts } = entry;
  const { id, label, isDefault, isNew, endpoint, key } = account;
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState<AccountAction["action"] | null>(null);
  const [trouble, setTrouble] = useState("");
  const [invalid, setInvalid] = useState("");
  const [tested, setTested] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const isPrimary = id === PRIMARY;
  const problem = troubleWith(entry, account);
  const close = () => {
    setEdit(null);
    setInvalid("");
    setTrouble("");
  };
  const send = async (action: AccountAction["action"], request: () => Promise<unknown>, done: () => void, inForm = false) => {
    setBusy(action);
    setTrouble("");
    setInvalid("");
    setTested(false);
    try {
      await request();
      done();
    } catch (error) {
      (inForm ? setInvalid : setTrouble)(keyTroubleOf(error));
    } finally {
      setBusy(null);
    }
  };
  const rename = (form: HTMLFormElement) => {
    const { label: next } = takeKey(form);
    if (!next) return setInvalid("Enter a name.");
    void send("rename", () => providers.account(provider, { action: "rename", id, label: next }), () => {
      close();
      toast("Account renamed");
    }, true);
  };
  const replace = (form: HTMLFormElement) => {
    const { value, field } = takeKey(form);
    if (!value) {
      field?.focus();
      return setInvalid("Paste a key.");
    }
    void send("replace", () => isPrimary ? providers.saveKey(provider, value) : providers.account(provider, { action: "replace", id, value }), () => {
      close();
      toast("Key replaced");
    }, true);
  };
  const remove = () => void send("remove", () => providers.account(provider, { action: "remove", id }), () => {
    toast(`${label} removed`);
    onRemoved();
  });
  const makeDefault = () => void send("default", () => providers.account(provider, { action: "default", id }), () => {
    toast(`${label} is the default now`);
    root.current?.closest(".s-item")?.querySelector("button")?.focus();
  });
  const canSignIn = cli && isUsable(cli) && signsIn(entry) && !(overview.privateHomeCli && isPrimary);
  const signIn = (method: LoginMethod) => void send("login", () => {
    if (!isPrimary) return providers.account(provider, { action: "login", id, method });
    aimAt(provider);
    opensSignIn(provider);
    return providers.start(provider, method);
  }, () => {});
  const [method, other] = cli?.methods ?? [];
  const canReplace = isPrimary ? key?.configured && key.source !== "environment" : api || (cli?.agent && !signsIn(entry));
  const isSignedIn = accountStanding(entry, account)[0] === "on";
  const canSetDefault = !isDefault && !isNew && accounts.filter((each) => !each.isNew).length > 1;
  const source = isPrimary && key ? keySource(key) : api?.key || (cli?.agent?.keyName && !signsIn(entry)) ? keySource({ name: "", configured: true, source: "provider-keys.enc", shadowedBy: null }) : null;
  return (
    <div ref={root} data-account={id} data-account-of={provider}>
      {problem && (
        <Tell kind="bad" side={canSignIn && method ? <button type="button" className="pill" disabled={busy !== null} onClick={() => signIn(method)}>Sign in again</button>
          : api && <button type="button" className="pill" onClick={() => void providers.load()}>Check again</button>}>{problem}</Tell>
      )}
      {endpoint && <Row label="Server address"><span className="fact s-mono">{endpoint}</span></Row>}
      {source && <p className="s-about">{source}</p>}
      {api && !api.key && provider !== "ollama" && !endpoint && <p className="s-about">This server uses the connection in config.json.</p>}
      {edit === "rename" && (
        <FormSheet title="Rename account" confirm="Rename" busy={busy !== null} trouble="" onSend={rename} onCancel={close}>
          <SettingField label="Account name" trouble={invalid}>{(ids) => <input {...ids} name="label" defaultValue={label} maxLength={60} autoComplete="off" />}</SettingField>
        </FormSheet>
      )}
      {edit === "replace" && (
        <FormSheet title="Replace key" confirm="Replace key" busy={busy !== null} trouble="" onSend={replace} onCancel={close}>
          <SettingField label={keyNameOf(entry)} trouble={invalid}>{(ids) => <KeyInput ids={ids} />}</SettingField>
        </FormSheet>
      )}
      {edit === "remove" ? (
        <Sure confirm="Remove" busy={busy !== null} onConfirm={remove} onCancel={close}>
          Remove {label}? Bots that use this account will need another one. {leftBehind(entry, account, home)}
        </Sure>
      ) : (
        <Buttons end>
          <button type="button" className="pill" aria-label={`Remove ${label}`} disabled={busy !== null} onClick={() => setEdit("remove")}>Remove</button>
          <button type="button" className="pill" disabled={busy !== null} onClick={() => setEdit("rename")}>Rename</button>
          {canReplace && <button type="button" className="pill" disabled={busy !== null} onClick={() => setEdit("replace")}>Replace key</button>}
          {canSignIn && method && !problem && <button type="button" className="pill" disabled={busy !== null} onClick={() => signIn(method)}>{isSignedIn ? "Reconnect" : "Sign in"}</button>}
          {canSignIn && other && <button type="button" className="pill" disabled={busy !== null} onClick={() => signIn(other)}>{otherMethodText(other)}</button>}
          {api && !home && (
            <button type="button" className="pill" disabled={busy !== null} onClick={() => void send("check", () => providers.account(provider, { action: "check", id }), () => setTested(true))}>
              {busy === "check" ? "Testing…" : "Test connection"}
            </button>
          )}
          {canSetDefault && <button type="button" className="pill" aria-label={`Set default: ${label}`} disabled={busy !== null} onClick={makeDefault}>Set default</button>}
        </Buttons>
      )}
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {tested && <Tell kind="good">{isSimulated ? "Sample models only. Test in the desktop app." : "Model list received"}</Tell>}
    </div>
  );
}

const focusTitle = () => document.querySelector<HTMLElement>(".settings-look .s-top h2")?.focus({ preventScroll: true });

const itemOf = ({ provider, id }: ProviderAccount) => `${provider}:${id}`;

function Accounts({ group, overview, home }: { group: ProviderGroup; overview: Overview; home: boolean }) {
  const { entries } = group;
  const { setItem } = useItems();
  const [query, setQuery] = useState("");
  const all = entries.flatMap((entry) => entry.accounts.filter((each) => !(each.isNew && each.login?.state === "pending")).map((account) => ({ entry, account })));
  const shown = all.filter(({ account }) => account.label.toLowerCase().includes(query.trim().toLowerCase()));
  const only = all.length === 1 ? all[0]?.account : undefined;
  const first = useRef(only && itemOf(only));
  // One account has nothing to choose from, so it starts open.
  useLayoutEffect(() => {
    if (first.current) setItem(first.current);
  }, [setItem]);
  const onRemoved = () => {
    setItem(null);
    setTimeout(focusTitle);
  };
  const ways = entries.filter((entry) => countOf(entry) > 0).length;
  if (!all.length) return null;
  return (
    <Section title="Accounts" about={`Bots use the default account unless you choose another one in their settings.${ways > 1 ? " Each way to sign in has its own default." : ""}`}>
      {all.length >= SEARCH_FROM && <div className="s-bar"><Finder label="Find an account" value={query} onType={setQuery} /></div>}
      <div className="s-items">
        {shown.map(({ entry, account }) => {
          const [kind, text] = accountStanding(entry, account);
          const { plan } = entry.cli ?? {};
          return (
            <Item
              key={itemOf(account)} id={itemOf(account)} label={<>{account.label}{account.isDefault && <> <Chip>Default</Chip></>}</>}
              note={`${wayOf(entry, account)}${account.isDefault && plan ? `, reported plan ${plan}` : ""}`} right={<Status kind={kind}>{text}</Status>}
            >
              <AccountDetails entry={entry} account={account} overview={overview} home={home} onRemoved={onRemoved} />
            </Item>
          );
        })}
        {!shown.length && <None>No matching accounts</None>}
      </div>
    </Section>
  );
}

/** What is known about a program. It opens by itself when an install has to come first. */
function AboutProgram({ cli }: { cli: CliStatus }) {
  const { provider, name, path, version, install, methods } = cli;
  const note = cli.agent || provider === "opencode-cli" ? cliNoteOf(cli) : undefined;
  return (
    <details className="s-log" open={!isUsable(cli)}>
      <summary>About {name}</summary>
      <p className="s-about">
        {note && `${note.replace(/\.$/, "")}. `}
        {path ? <>{version ? `Version ${version}, in ` : "In "}<span className="s-mono">{path}</span>.</> : "Not installed yet."}
        {install && ` Install runs this command${methods.length ? ", then opens the sign-in page" : ""}:`}
      </p>
      {install && <pre className="s-code">{install.command}</pre>}
      {provider === "opencode-cli" && <p className="s-about">It can also reach OpenRouter and DeepSeek models once you connect them in a terminal with <code>opencode auth login</code>.</p>}
    </details>
  );
}

function ProgramRow({ entry, brand, solid }: { entry: Entry; brand: string; solid: boolean }) {
  const { cli, name, provider } = entry;
  const { overview } = useProviders();
  const [busy, run] = useRequest();
  if (entry.requiresLocalSignIn) return <Row label={name} note="This agent needs a sign-in on the server. Use Skydocked on your own computer, or choose an agent with a device sign-in or an API key." />;
  if (!cli || cli.agent?.configuration?.disabled) return null;
  const { install, methods: [method, other], problem, path } = cli;
  const usable = isUsable(cli);
  const count = countOf(entry);
  const add = (chosen: LoginMethod) => {
    aimAt(provider);
    if (chosen === method) opensSignIn(provider);
    void run(providers.account(provider, { action: "add", method: chosen, ...(!overview?.takesAgents && { label: `Account ${entry.accounts.length + 1}` }) }));
  };
  const setUp = () => {
    aimAt(provider);
    opensSignIn(provider);
    void run(providers.install(provider));
  };
  const ended = install?.run && install.run.state !== "pending" && !usable ? install.run : undefined;
  const login = entry.accounts.some(({ id }) => id === PRIMARY) ? null : cli.login;
  const stopped = login && login.state !== "pending" && login.state !== "completed" ? { kind: login.state === "cancelled" ? "info" as const : "bad" as const, text: login.error ?? LOGIN_ENDINGS[login.state] } : undefined;
  const plan = PLANS[brand];
  const pill = solid ? "pill is-solid" : "pill";
  return (
    <>
      {path && problem && !count && <Tell kind="bad">{problem}</Tell>}
      {ended && <>
        <Tell kind={ended.state === "cancelled" ? "info" : "bad"}>{installNoteOf(cli, ended)}</Tell>
        {ended.output && <InstallerOutput text={ended.output} />}
      </>}
      {stopped && <Tell kind={stopped.kind}>{stopped.text}</Tell>}
      {(method || !usable) && (
        <Row label={name} note={count && usable ? "Add one more sign-in" : !method && cli.agent ? `Install ${name}, then add a key` : plan ? `Use your plan: ${plan}` : `Sign in with ${name}`}>
          {usable ? <>
            {method && <button type="button" className={pill} aria-label={`Sign in: ${name}`} disabled={busy} onClick={() => add(method)}>Sign in</button>}
            {other && <button type="button" className="pill" disabled={busy} onClick={() => add(other)}>{otherMethodText(other)}</button>}
          </> : install ? (
            <button type="button" className={pill} disabled={busy} onClick={setUp}>{ended && ended.state !== "completed" ? "Try again" : method || !cli.agent ? "Install and sign in" : "Install"}</button>
          ) : <Status>{path ? "Not usable" : "Not installed"}</Status>}
        </Row>
      )}
      <AboutProgram cli={cli} />
    </>
  );
}

function AddKey({ entry, home, onDone }: { entry: Entry; home: boolean; onDone: () => void }) {
  const { provider, name, api } = entry;
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [missing, setMissing] = useState<"key" | "endpoint" | null>(null);
  const hasAddress = provider === CUSTOM && !home;
  const keyName = keyNameOf(entry);
  const send = async (form: HTMLFormElement) => {
    const { field, value, label, endpoint } = takeKey(form);
    setTrouble("");
    const without = hasAddress ? (endpoint ? null : "endpoint") : value ? null : "key";
    setMissing(without);
    if (without) return form.querySelector<HTMLInputElement>(`[name="${without}"]`)?.focus();
    setBusy(true);
    aimAt(provider);
    const fallback = providers.get().overview?.takesAgents ? "" : `Account ${entry.accounts.length + 1}`;
    try {
      await providers.account(provider, {
        action: "add", ...((label || fallback) && { label: label || fallback }), ...(value && { value }), ...(hasAddress && { endpoint }), ...(api && { verify: true }),
      });
      toast(api ? "Key saved. The model list arrived." : "Key saved");
      onDone();
    } catch (error) {
      setTrouble(keyTroubleOf(error));
      setBusy(false);
      field?.focus();
    }
  };
  return (
    <FormSheet title={`Add ${/^[aeiou]/i.test(keyName) ? "an" : "a"} ${keyName}`} confirm={api ? "Verify and save" : "Save key"} busy={busy} trouble={trouble} onSend={(form) => void send(form)} onCancel={onDone}>
      <div className="s-two">
        <SettingField label="Account name">{(ids) => <input {...ids} name="label" placeholder="Optional" maxLength={60} autoComplete="off" />}</SettingField>
        <SettingField label={keyName} trouble={missing === "key" ? "Paste a key." : undefined}>
          {(ids) => <KeyInput ids={ids} {...(hasAddress && { hint: "Optional. Leave it empty if the server needs no key" })} />}
        </SettingField>
      </div>
      {hasAddress ? (
        <SettingField
          label="Server address" trouble={missing === "endpoint" ? "Enter the address of the server." : undefined}
          note="Use HTTPS or a local server like LM Studio. Only send keys to a server that you trust. Skydocked checks the model list. Some providers verify keys on the first message."
        >
          {(ids) => <input {...ids} type="url" name="endpoint" placeholder="http://127.0.0.1:1234/v1" autoComplete="off" spellCheck={false} />}
        </SettingField>
      ) : api && <p className="s-about">{name} gets this key to check the model list. Some providers verify keys on the first message.</p>}
    </FormSheet>
  );
}

function KeyRow({ entry, home, startsOpen, isOnly }: { entry: Entry; home: boolean; startsOpen: boolean; isOnly: boolean }) {
  const [open, setOpen] = useState(startsOpen);
  const label = entry.cli?.agent?.keyName ?? (isOnly ? "API key" : keyNameOf(entry));
  return (
    <>
      <Row label={label} note="You pay for what your Bots use">
        <button type="button" className="pill" data-action="add-key" aria-expanded={open} onClick={() => setOpen(!open)}>Add API key</button>
      </Row>
      {open && <AddKey entry={entry} home={home} onDone={() => setOpen(false)} />}
    </>
  );
}

function Restore({ entry, home }: { entry: Entry; home: boolean }) {
  const { provider, name, cli } = entry;
  const [busy, run] = useRequest();
  const where = home ? "server" : "computer";
  const what = cli ? `the ${name} sign-in` : "the key";
  return (
    <Row label={`Use ${what} of this ${where}`} note={cli ? "You removed it here. It is still signed in outside Skydocked." : "You removed it here. It is still on that computer."}>
      <button type="button" className="pill" aria-label={`Use ${what} again`} disabled={busy} onClick={() => void run(providers.account(provider, { action: "restore" }).then(() => toast(`${name} uses ${cli ? "the sign-in" : "the key"} of this ${where}`)))}>Use</button>
    </Row>
  );
}

function AddAccount({ group: { brand, entries }, overview, home, flow }: { group: ProviderGroup; overview: Overview; home: boolean; flow: Flow | undefined }) {
  const { checking } = useProviders();
  const count = entries.reduce((sum, entry) => sum + countOf(entry), 0);
  const keys = entries.filter((entry) => canAddKey(entry, entries, home));
  // "This agent" already tells all about an agent that needs no account.
  if (!flow && !keys.length && entries.every(({ cli }) => cli?.agent?.isCustom && isUsable(cli) && !cli.methods.length)) return null;
  return (
    <Section title={count ? "Add an account" : "Connect"}>
      {flow ? <Steps flow={flow} /> : <>
        {entries.map((entry, index) => (entry.cli || entry.requiresLocalSignIn) && <ProgramRow key={entry.provider} entry={entry} brand={brand.id} solid={!count && index === 0} />)}
        {home && brand.cli && !entries.some(({ cli }) => cli) && (
          <p className="s-about">Signing in with a plan is not available here. Ask the owner of this Home to turn it on and to install the program of the provider on the server.</p>
        )}
        {entries.filter(({ provider }) => overview.setAside?.includes(provider)).map((entry) => <Restore key={entry.provider} entry={entry} home={home} />)}
        {entries.some(({ provider }) => provider === "ollama") && (
          <Row label="On this computer" note="Start Ollama on the computer that runs Skydocked’s service. Local models need no key.">
            <button type="button" className="pill" disabled={checking} onClick={() => void providers.load()}>{checking ? "Checking…" : "Check again"}</button>
          </Row>
        )}
        {keys.map((entry) => <KeyRow key={entry.provider} entry={entry} home={home} isOnly={keys.length === 1} startsOpen={entry.provider === CUSTOM && !home && !count && !entry.api?.key} />)}
      </>}
    </Section>
  );
}

/** Says that a sign-in worked, and keeps the focus on the page when its steps go away. */
function useEnding(flow: Flow | undefined, name: string) {
  const before = useRef(flow);
  useEffect(() => {
    const ended = before.current;
    before.current = flow;
    if (flow || ended?.kind !== "login") return;
    const { overview } = providers.get();
    const { provider } = ended.cli;
    const login = ended.account
      ? overview?.accounts?.find((each) => each.provider === provider && each.id === ended.account)?.login
      : overview?.cli.find((each) => each.provider === provider)?.login;
    if (login?.state === "completed") toast(`Signed in to ${name}`);
    if (document.activeElement === document.body) focusTitle();
  }, [flow, name]);
}

/** Everything about one provider, or about an agent of the user's own. */
export function ProviderPage({ group, overview, home, onLeave }: { group: ProviderGroup; overview: Overview; home: boolean; onLeave: () => void }) {
  const { brand, entries } = group;
  const flow = flowOf(entries);
  useEnding(flow, brand.name);
  const own = home ? undefined : entries.find(({ cli }) => cli?.agent?.isCustom)?.cli;
  const count = entries.reduce((sum, entry) => sum + countOf(entry), 0);
  const [editing, setEditing] = useState(false);
  const agent = own && <AgentSection cli={own} editing={editing} onEdit={setEditing} onRemoved={onLeave} />;
  if (editing || own?.agent?.configuration?.disabled) return agent;
  return (
    <>
      {agent}
      <Accounts group={group} overview={overview} home={home} />
      <AddAccount group={group} overview={overview} home={home} flow={flow} />
      {count > 0 || worksWithoutAccount(group, overview) ? <Models group={group} overview={overview} /> : <p className="s-about">Its models show up in the model picker once you connect.</p>}
    </>
  );
}
