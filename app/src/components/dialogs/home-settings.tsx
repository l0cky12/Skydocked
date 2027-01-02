import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "../../lib/store";
import { shell, troubleOf, type MoveFollowUp } from "../../native/bridge";
import { domainOf, draftsOnDevice, managedCloud, profileOf, syncWords } from "../../native/home";
import { core, home, mode, preferences, saveNow, useView, useWorld } from "../../ui/session";
import { lock } from "../vault/home";
import { allFilled, useEntry } from "./entry";
import { HistoryTransfer } from "./history-transfer";
import "./home-settings.css";
import { BigChoices, Buttons, Glyph, None, Page, Sheet, Status, Sure, Tell, Way } from "./setting-parts";
import { Row, Section, type Choice } from "./setting-rows";

type Sync = NonNullable<typeof home>;

/** True once `active` has lasted `ms`, so a save that finishes at once never flashes a banner. */
function useAfter(ms: number, active: boolean) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) return setLate(false);
    const timer = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return active && late;
}

export function HomeNotice({ sync, open }: { sync: Sync; open: () => void }) {
  const status = useStore(sync.status, (s) => s);
  const { state, unsaved } = status;
  const slow = useAfter(1500, state === "pending");
  if (state === "pending") {
    return slow ? <div className="home-notice" role="status">Saving Bot changes…</div> : null;
  }
  if (state !== "offline" && state !== "unsent" && state !== "conflict") return null;
  const { label } = syncWords(status);
  return (
    <div className="home-notice" role="alert">
      <button onClick={open}>
        {label}. {unsaved && state === "conflict" && "Your changes are on this device only. "}Open settings
      </button>
      {state !== "conflict" && (
        <button onClick={() => void sync.retry()}>{state === "unsent" ? "Save now" : "Try again"}</button>
      )}
    </div>
  );
}

/**
 * Changes the account of this device. A dialog covers the window meanwhile, because nothing may change here while it runs.
 * `work` says whether the window has to open other Bots afterwards. With a notice, the user reads that first.
 */
function useAccountChange() {
  const [busy, setBusy] = useState("");
  const [trouble, setTrouble] = useState("");
  const [switchTrouble, setSwitchTrouble] = useState("");
  const [notice, setNotice] = useState("");
  const open = async () => {
    setSwitchTrouble("");
    setNotice("");
    setBusy("Opening your Bots…");
    try {
      await shell.homeSwitch();
    } catch (reason) {
      setSwitchTrouble(troubleOf(reason));
    }
  };
  const run = async (what: string, work: () => Promise<"switch" | "stay" | { notice: string }>) => {
    if (busy) return;
    setBusy(what);
    setTrouble("");
    try {
      const next = await work();
      if (typeof next === "object") setNotice(next.notice);
      else if (next === "switch") await open();
      else setBusy("");
    } catch (reason) {
      setTrouble(troubleOf(reason));
      setBusy("");
    }
  };
  const progress = busy && (
    <dialog
      className="dialog dialog-small settings-look home-progress" aria-label="Skydocked Home" onCancel={(event) => event.preventDefault()}
      ref={(node) => { if (node && !node.open) node.showModal(); }}
    >
      <p role="status">{switchTrouble || notice || busy}</p>
      {notice && <button type="button" className="pill is-solid" onClick={() => void open()}>Continue</button>}
      {switchTrouble && <button type="button" className="pill is-solid" onClick={() => void open()}>Try again</button>}
    </dialog>
  );
  return { isBusy: busy !== "", run, progress, trouble: trouble && <Tell kind="bad">{trouble}</Tell> };
}
type AccountChange = ReturnType<typeof useAccountChange>;

async function saveDevice() {
  if ((!home || home.loaded()) && !(await saveNow())) throw new Error("Skydocked could not save changes on this device. Try again.");
}

function BotStatus({ sync }: { sync: Sync }) {
  const status = useStore(sync.status, (s) => s);
  const [asks, setAsks] = useState(false);
  const { state, unsaved } = status;
  const { label, note } = syncWords(status);
  const canLoad = unsaved && state !== "pending";
  const canRetry = state === "unsent" || state === "offline" || state === "saved";
  return (
    <>
      <Row label={<span role="status">{label}</span>} note={note}>
        {canLoad && <button type="button" className="pill" data-action="load-home-bots" onClick={() => setAsks(true)}>Load Home’s version</button>}
        {canRetry && (
          <button type="button" className={state === "unsent" ? "pill is-solid" : "pill"} onClick={() => void sync.retry()}>
            {state === "unsent" ? "Save now" : state === "offline" ? "Try again" : "Refresh"}
          </button>
        )}
      </Row>
      {asks && canLoad && (
        <Sure
          confirm="Load Home’s version" onCancel={() => setAsks(false)}
          onConfirm={() => {
            setAsks(false);
            void sync.refresh(true);
          }}
        >
          Load Home’s version? This throws away the Bot changes on this device. Message drafts stay.
        </Sure>
      )}
    </>
  );
}

function Drafts() {
  const drafts = useView((v) => v.drafts);
  const bots = useWorld((world) => world.bots);
  const count = draftsOnDevice(drafts, home?.loaded() ? bots : undefined);
  return (
    <Row
      label={<span role="status">{count === 0 ? "No message drafts" : count === 1 ? "1 message draft" : `${count} message drafts`}</span>}
      note={count === 0 ? "A message you start writing stays on this device until you send it" : "They stay on this device until you send them"}
    />
  );
}

const SIGN_OUT = "Sign out on this device? Skydocked opens the Bots on this computer. Your Home Bots stay in Skydocked Home, and drafts and unsaved Bot changes come back when you sign in again.";
const UNSAVED = "The Bot changes that are not saved to Home yet do not show on this computer until then.";
const UNCONFIRMED = "You are signed out on this device. Skydocked Home did not confirm it, so the old sign-in can stay valid there for up to 14 days.";
const MOVED = "If you moved this Skydocked to Home, the old copy stays as a backup and a new local workspace starts.";

/** Account while this window works in Skydocked Home. */
export function HomeAccount() {
  const change = useAccountChange();
  const [asks, setAsks] = useState(false);
  if (mode.kind !== "home" || !home) return null;
  const signOut = () => void change.run("Signing out…", async () => {
    await saveDevice();
    // Signing out must still work offline. The server expires an unreachable grant.
    await lock().catch(() => {});
    return (await shell.homeLogout()) ? "switch" : { notice: UNCONFIRMED };
  });
  return (
    <>
      <Section title="Skydocked Home">
        <Row lead={<Glyph icon="person" />} label={mode.account.email} note={`Skydocked Cloud, ${domainOf(mode.server)}`}>
          <button type="button" className="pill" data-action="home-sign-out" aria-label="Sign out of Skydocked Home" onClick={() => setAsks(true)}>Sign out</button>
        </Row>
        {asks && (
          <Sure
            confirm="Sign out" onCancel={() => setAsks(false)}
            onConfirm={() => {
              setAsks(false);
              signOut();
            }}
          >
            {[SIGN_OUT, home.status.get().unsaved && UNSAVED, MOVED].filter(Boolean).join(" ")}
          </Sure>
        )}
        {change.trouble}
        <p className="s-about">Skydocked Home is a shared workspace that runs on one box of your Skydocked Cloud plan. Sign in with the same email on your other devices to see the same Bots and chats.</p>
        <p className="s-about">To change your plan or billing, sign out of Skydocked Home first.</p>
      </Section>
      <Section title="On this device">
        <BotStatus sync={home} />
        <Drafts />
      </Section>
      {change.progress}
    </>
  );
}

const SYNCED = "Theme, accent, density, spell check and word wrap stay the same on all your devices. Chats, keys and sign-ins stay on this one.";

type Phase = ReturnType<typeof preferences.status.get>["phase"];
interface PhaseWords {
  readonly text: string;
  readonly kind?: "on" | "ask" | "bad";
  readonly note?: string;
  /** Another try cannot help before the user does something else. */
  readonly stuck?: true;
}
const PHASES: Readonly<Record<Phase, PhaseWords>> = {
  disconnected: { text: "Off" },
  syncing: { text: "Syncing…", stuck: true },
  current: { text: "Up to date", kind: "on" },
  offline: { text: "Offline. You can keep working on this device." },
  pending: { text: "Changes waiting to sync" },
  conflict: { text: "Two versions. Choose one.", kind: "ask", stuck: true },
  expired: { text: "Sign-in expired", kind: "bad", note: "Disconnect, then sign in again.", stuck: true },
  unsupported: { text: "Update the Home server to sync settings", kind: "bad" },
  deleted: { text: "Synced settings were removed from Home", kind: "ask", stuck: true },
  restored: { text: "Home has an earlier or different copy", kind: "ask", note: "Review it before you sync.", stuck: true },
  confirm: { text: "Check these settings before you sync", kind: "ask", note: "This account has not synced with this device before.", stuck: true },
  storage: { text: "Skydocked could not save the sync on this device", kind: "bad", note: "Check the settings that are saved on this device, then try again." },
};
const DAMAGED = "Cannot read the sync sign-in";

/** Leads from the Account page of a local Skydocked to the page below. */
export function SyncWay({ to, open }: { to: string; open: () => void }) {
  const { account, phase } = useStore(preferences.status, (s) => s);
  const isDamaged = !account && phase === "storage";
  const { text, kind } = PHASES[phase];
  return (
    <Section title="Sync settings">
      <Way
        to={to} lead={<Glyph icon="refresh" />} label="Same settings on every device" data={{ "data-action": "open-home" }} onOpen={open}
        note={account ? `Shared through Skydocked Home as ${account.email}` : `${SYNCED} This goes through Skydocked Home.`}
        right={<Status kind={kind}>{isDamaged ? DAMAGED : text}</Status>}
      />
    </Section>
  );
}

const SETTINGS = [["theme", "Theme"], ["accent", "Accent"], ["density", "Density"], ["spelling", "Spell check"], ["wordWrap", "Word wrap"]] as const;
const shown = (value: string | boolean | undefined) =>
  typeof value === "string" ? value.charAt(0).toUpperCase() + value.slice(1) : value ? "On" : "Off";

function Versions() {
  const comparison = useStore(preferences.status, (s) => s.comparison);
  if (!comparison) return null;
  const { local, remote: { appearance: remote } } = comparison;
  return (
    <>
      <table className="s-split">
        <caption className="sr">{remote ? "Settings that differ" : "Settings on this device"}</caption>
        <thead><tr><th scope="col">Setting</th><th scope="col">This device</th>{remote && <th scope="col">Home</th>}</tr></thead>
        <tbody>
          {SETTINGS.filter(([key]) => local[key] !== remote?.[key]).map(([key, name]) => (
            <tr key={key}><th scope="row">{name}</th><td>{shown(local[key])}</td>{remote && <td>{shown(remote[key])}</td>}</tr>
          ))}
        </tbody>
      </table>
      <Row
        label={remote ? "Which version should win when both changed?" : "Upload settings from this device?"}
        note={remote ? "Changes to different settings are combined by themselves." : "Sync waits for your choice. You can also disconnect."}
      >
        {remote && <button type="button" className="pill" data-action="use-home" onClick={() => void preferences.resolve("remote")}>Use Home</button>}
        <button type="button" className="pill" data-action="use-local" onClick={() => void preferences.resolve("local")}>
          {remote ? "Use this device" : "Upload settings"}
        </button>
      </Row>
    </>
  );
}

function SyncParts({ change }: { change: AccountChange }) {
  const { account, phase } = useStore(preferences.status, (s) => s);
  if (!account) return null;
  const { text, note = SYNCED, stuck } = PHASES[phase];
  const disconnect = () => void change.run("Disconnecting…", async () => {
    await preferences.disconnect();
    return "stay";
  });
  return (
    <>
      <Section title="Sync">
        <Row label={<span role="status">{text}</span>} note={note}>
          <button type="button" className="pill" data-action="sync-now" disabled={stuck} onClick={() => void preferences.refresh()}>Sync now</button>
        </Row>
        <Versions />
      </Section>
      <Section title="Connected account">
        <Row label={account.email} note={`${domainOf(account.server)}. Disconnecting stops sync and keeps your settings on this device.`}>
          <button type="button" className="pill" data-action="disconnect-sync" disabled={change.isBusy} onClick={disconnect}>Disconnect</button>
        </Row>
        {account.deviceId && <Row label="Sync device ID"><span className="fact s-mono">{account.deviceId}</span></Row>}
        {change.trouble}
      </Section>
      <HistoryTransfer key={account.session} account={account} />
    </>
  );
}

interface Queue {
  readonly messages: readonly MoveFollowUp[];
  readonly busy: boolean;
  readonly trouble: string;
}

/** The messages that wait to be sent. Skydocked cannot move to Home before they are sent or canceled. */
function useMoveQueue() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const working = useRef(false);
  const update = async (request: () => Promise<{ messages: MoveFollowUp[] }>) => {
    if (working.current) return;
    working.current = true;
    setQueue((old) => ({ messages: old?.messages ?? [], busy: true, trouble: "" }));
    const next = await request().then(
      ({ messages }) => ({ messages, busy: false, trouble: "" }),
      (reason: unknown) => ({ messages: [], busy: false, trouble: troubleOf(reason) }),
    );
    working.current = false;
    setQueue((old) => old && next);
  };
  return {
    queue, update, hide: () => setQueue(null),
    show: (messages: readonly MoveFollowUp[]) => setQueue({ messages, busy: false, trouble: "" }),
    blocks: queue !== null && (queue.busy || queue.trouble !== "" || queue.messages.length > 0),
  };
}

function QueuedMessage({ message, onDrop }: { message: MoveFollowUp; onDrop: () => void }) {
  const [asks, setAsks] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const chat = useWorld(({ bots }) => bots.find(({ id }) => id === message.sessionId)?.name);
  const wasAsked = useRef(false);
  useLayoutEffect(() => {
    if (asks || wasAsked.current) line.current?.querySelector("button")?.focus({ preventScroll: true });
    wasAsked.current = asks;
  }, [asks]);
  return (
    <div className="home-queued" ref={line} data-queued={message.id}>
      <Row label={message.text} note={chat ? `In the chat with ${chat}` : `In the chat ${message.sessionId}`}>
        {!asks && <button type="button" className="pill" aria-label={`Cancel queued message: ${message.text}`} onClick={() => setAsks(true)}>Cancel message</button>}
      </Row>
      {asks && (
        <div className="s-sure" role="alertdialog" aria-label="Cancel this message?">
          <p>Cancel this queued message? It leaves the queue.</p>
          <Buttons>
            <button type="button" className="pill" data-escape="" onClick={() => setAsks(false)}>Keep message</button>
            <button type="button" className="pill is-danger" onClick={onDrop}>Cancel it</button>
          </Buttons>
        </div>
      )}
    </div>
  );
}

function QueueDrawer({ queue: { messages, busy, trouble }, update }: { queue: Queue; update: ReturnType<typeof useMoveQueue>["update"] }) {
  return (
    <div className="s-drawer" data-queue="">
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {busy ? <p className="s-none" role="status">Checking queued messages…</p> : messages.map((message) => (
        <QueuedMessage key={message.revision} message={message} onDrop={() => void update(() => shell.cancelMoveFollowUp(message))} />
      ))}
      {!busy && !trouble && messages.length === 0 && <None>No queued messages on this device</None>}
      <Buttons end>
        <button type="button" className="pill" disabled={busy} onClick={() => void update(shell.homeMoveFollowUps)}>{busy ? "Checking…" : "Refresh list"}</button>
      </Buttons>
    </div>
  );
}

type HomeWay = "sync" | "open" | "move";
const WAYS: readonly (Choice<HomeWay> & { readonly note: string })[] = [
  { value: "sync", label: "Sync settings only", note: "Your Bots and chats stay on this computer." },
  { value: "open", label: "Work in a remote workspace", note: "Switches this window to the Bots and chats on Skydocked Home. Services on this computer pause until you sign out." },
  { value: "move", label: "Move this Skydocked to Home", note: "Sends Bots, chats, memories, rooms, routines, run history and tasks to an empty Skydocked Home. The copy here stays offline as a backup." },
];

function SignIn({ change }: { change: AccountChange }) {
  const [way, setWay] = useState<HomeWay>("sync");
  const { queue, update, show, hide, blocks } = useMoveQueue();
  const cloud = managedCloud(mode);
  const server = useEntry({
    name: "server", label: "Skydocked Cloud service address", type: "url", placeholder: "https://", note: "Skydocked Cloud runs your Home and checks this sign-in.",
  });
  const email = useEntry({ name: "email", label: "Email", type: "email", autoComplete: "username" });
  const password = useEntry({ name: "password", label: "Password", type: "password" });
  const moves = way === "move";
  const pick = (next: HomeWay) => {
    setWay(next);
    hide();
  };
  const signIn = () => {
    if (blocks || !allFilled(...(cloud ? [] : [server]), email, password)) return;
    const details = { server: cloud?.address ?? server.value.trim(), email: email.value.trim(), password: password.value };
    password.clear();
    void change.run(moves ? "Moving to Skydocked Home. This can take a few minutes." : "Signing in…", async () => {
      if (moves) {
        const { messages } = await shell.homeMoveFollowUps();
        if (messages.length) {
          show(messages);
          return "stay";
        }
      }
      await saveDevice();
      await shell.homeLogin({ ...details, ...(way === "open" && { remote: true }), move: moves, bots: moves ? core.snapshot().bots.map(profileOf) : [] });
      if (way !== "sync") return "switch";
      void preferences.connect();
      return "stay";
    });
  };
  return (
    <Section title="What should Skydocked Home do?">
      <BigChoices label="What should Skydocked Home do?" name="home-way" choices={WAYS} value={way} onPick={pick} disabled={change.isBusy} />
      <p className="s-about">
        Skydocked Home runs day and night on one box of your Skydocked Cloud plan.{" "}
        {way === "sync" ? `It passes your settings on to your other devices. ${SYNCED}` : "All your devices share its Bots and chats."}
      </p>
      {moves && (
        <>
          <Tell kind="warn">
            Finish active chats first. Event routines arrive paused, because their connections stay on this computer. Files, drafts, permissions, keys and sign-ins stay here.
          </Tell>
          <Row label="Queued messages" note="Send or cancel them before you move. The list includes chats that are no longer in your sidebar.">
            <button type="button" className="pill" data-action="review-queue" aria-expanded={queue !== null} onClick={() => queue ? hide() : void update(shell.homeMoveFollowUps)}>
              {queue ? "Hide list" : "Review queued messages"}
            </button>
          </Row>
          {queue && <QueueDrawer queue={queue} update={update} />}
        </>
      )}
      <Sheet title="Sign in to Skydocked Home" confirm={moves ? "Sign in and move" : "Sign in"} disabled={change.isBusy || blocks} onSubmit={signIn}>
        {cloud ? <p className="s-about">You will sign in to {cloud.domain}. Use your Skydocked Cloud email and password.</p> : server.field}
        <div className="s-two">{email.field}{password.field}</div>
      </Sheet>
      {change.trouble}
    </Section>
  );
}

function Damaged() {
  const [trouble, setTrouble] = useState("");
  const repair = () => {
    setTrouble("");
    void shell.repairSync().then(preferences.connect).catch((reason: unknown) => setTrouble(troubleOf(reason)));
  };
  return (
    <Section title={DAMAGED}>
      <Tell kind="bad" side={<button type="button" className="pill" onClick={repair}>Set aside damaged sign-in</button>}>
        Keep the unreadable file as a backup and sign in again. Revoke the old device on Home if you can.
      </Tell>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
    </Section>
  );
}

/** The Skydocked Home sign-in of a local Skydocked, and its sync once it is signed in. */
export function HomePage({ back }: { back: () => void }) {
  const { account, phase } = useStore(preferences.status, (s) => s);
  const change = useAccountChange();
  const view: "sync" | "damaged" | "sign-in" = account ? "sync" : phase === "storage" ? "damaged" : "sign-in";
  const parts: Record<typeof view, ReactNode> = { sync: <SyncParts change={change} />, damaged: <Damaged />, "sign-in": <SignIn change={change} /> };
  return (
    <>
      <Page key={view} title="Skydocked Home" back={{ label: "Account", go: back }}>{parts[view]}</Page>
      {change.progress}
    </>
  );
}
