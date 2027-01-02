import { useState, type ReactNode } from "react";
import { matches, type KeyPreset, type VaultCategory, type VaultEntry, type VaultOverview } from "../../core/vault";
import { useStore } from "../../lib/store";
import { isNative, isSimulated } from "../../native/bridge";
import { useHomeCapabilities } from "../../ui/home-capabilities";
import { openMenu, toast } from "../../ui/overlay-state";
import { StoredCloudTokens } from "../byo-boxes/ByoCloudPage";
import { Finder, Glyph, Loading, None, Page, Tell, useItems } from "../dialogs/setting-parts";
import { Row, Section } from "../dialogs/setting-rows";
import { WebsiteLogins } from "../dialogs/site-logins";
import { Icon } from "../Icon";
import { KeyForm, NewForm } from "./entry-forms";
import { EntryRow, entryIcons } from "./EntryRow";
import { access } from "./home";
import { HomeUnlock } from "./HomeUnlock";
import { change, isHome, readable, refresh, useVault, vault } from "./state";
import { BackupSheet, ImportSheet, RestoreSheet } from "./transfer";
import "./vault.css";

interface Kind {
  readonly id: VaultCategory;
  readonly title: string;
  /** What a Bot gets from it. */
  readonly note: string;
}
const KINDS: readonly Kind[] = [
  { id: "contact", title: "Contact info", note: "Bots can read all of this without asking you." },
  { id: "login", title: "Logins for you only", note: "A Bot sees just the website’s name and cannot sign in with these. To let a Bot sign in, add a website login above." },
  { id: "card", title: "Payments", note: "A Bot sees the card type, the last 4 digits and the name. It cannot pay with the card." },
  { id: "api_key", title: "Keys", note: "A Bot sees only the name. An MCP server that you set up with a key can use it." },
];
const TABS = [
  { id: "all", label: "All" },
  { id: "login", label: "For you only" },
  { id: "card", label: "Payments" },
  { id: "contact", label: "Contact info" },
  { id: "api_key", label: "Keys" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const TYPES = [
  ["login", "Login"],
  ["card", "Card"],
  ["contact", "Contact info"],
  ["api_key", "Environment secret"],
] as const;

/** The form that is open. Only one is at a time. */
type Form =
  | { readonly kind: "new"; readonly category: VaultCategory }
  | { readonly kind: "service"; readonly preset: KeyPreset }
  | { readonly kind: "import"; readonly at: "items" | "tools" }
  | { readonly kind: "backup" | "restore" | "site" };

const ADD = '[data-action="add-entry"]';
const focusOn = (selector: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`.settings-look ${selector}`)?.focus());

function Body() {
  const support = useHomeCapabilities();
  const session = useStore(access, (state) => state.session);
  if (support.kind === "loading") return <Loading what="the Vault" />;
  if (support.kind === "unavailable") return <Tell kind="bad">{support.message}</Tell>;
  if (support.kind === "home") {
    if (!support.vault) return <Tell kind="warn">Update your Home server to use the Vault.</Tell>;
    if (!session) return <HomeUnlock />;
  }
  return <Vault />;
}

const LOCK = '[data-action="toggle-vault-lock"]';

function Vault() {
  const { overview, trouble } = useVault();
  const [busy, setBusy] = useState(false);
  const [lockError, setLockError] = useState("");
  const locked = !isHome && overview?.locked === true;
  const toggle = async () => {
    if (busy) return;
    if (isHome) {
      await vault.setLocked(true).catch(() => toast("Locked on this device. Home could not confirm the lock. The session expires after 15 minutes."));
      return;
    }
    setLockError("");
    setBusy(true);
    try {
      await change(vault.setLocked(!locked));
      focusOn(LOCK);
    } catch (error) {
      setLockError(readable(error));
    }
    setBusy(false);
  };
  return (
    <>
      <p className="sr" role="status">{overview && (locked ? "The Vault is locked" : "The Vault is open")}</p>
      {lockError && <Tell kind="bad">{lockError}</Tell>}
      {trouble && <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void refresh()}>Try again</button>}>{trouble}</Tell>}
      {!overview && !trouble && <Loading what="the Vault" />}
      {overview && (locked ? <LockedDoor busy={busy} onUnlock={toggle} /> : <Open overview={overview} busy={busy} onLock={toggle} />)}
    </>
  );
}

const Stops = ({ title, children }: { title: string; children: readonly string[] }) => (
  <div><h4>{title}</h4><ul>{children.map((text) => <li key={text}>{text}</li>)}</ul></div>
);

const LockedDoor = ({ busy, onUnlock }: { busy: boolean; onUnlock: () => Promise<void> }) => (
  <div className="s-door">
    <span className="s-lockmark"><Icon name="lock" size={30} /></span>
    <h3>The Vault is locked</h3>
    <p>It stays locked until you unlock it, also after a restart.</p>
    <button type="button" className="pill is-solid" data-action="toggle-vault-lock" aria-disabled={busy} onClick={() => void onUnlock()}>Unlock Vault</button>
    <small>There is no passphrase. Anyone who uses this app on this computer can unlock it.</small>
    <div className="s-stops">
      <Stops title="Stops while it is locked">
        {["Bots cannot read your contact info", "Bots cannot sign in with a website login", "An MCP server that needs a key cannot start", "You cannot see, add or back up items"]}
      </Stops>
      <Stops title="Keeps going">
        {["Websites where a Bot is already signed in", "MCP servers that already run", "AI models, speech and connected apps"]}
      </Stops>
    </div>
  </div>
);

interface OpenProps {
  overview: VaultOverview;
  busy: boolean;
  onLock: () => Promise<void>;
}
function Open({ overview: { entries, presets }, busy, onLock }: OpenProps) {
  const [form, setForm] = useState<Form | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const { setItem } = useItems();
  const close = (next: string) => {
    setForm(null);
    focusOn(next);
  };
  const focusItem = (id: string) => focusOn(`[data-item="${CSS.escape(id)}"] .s-item-head`);
  const show = (id: string) => {
    setTab("all");
    setQuery("");
    setItem(id);
    focusItem(id);
  };
  const openAddMenu = (anchor: HTMLElement) =>
    openMenu(anchor, [
      ...TYPES.map(([category, label]) => ({
        label, icon: entryIcons[category], run: () => setForm({ kind: "new", category }),
        ...(category === "login" && { note: "For you only. Bots cannot sign in with it" }),
      })),
      "-",
      { label: "Import", icon: "download", run: () => setForm({ kind: "import", at: "items" }) },
    ], { className: "vault-menu", width: 250, side: "end" });

  return (
    <>
      {isSimulated && <Tell>In this preview the Vault is simulated. Skydocked throws away any secret that you type here.</Tell>}
      <Section title={isHome ? "Home Vault" : "Lock"}>
        <Row
          lead={<Glyph icon="vault" />} label="Unlocked"
          note={isHome ? "It locks by itself 15 minutes after you unlock it. Bots have no access." : "Stored on this device. Lock it to hide your saved items, here and from Bots. It never locks by itself."}
        >
          <button type="button" className="pill" data-action="toggle-vault-lock" aria-disabled={busy} onClick={() => void onLock()}><Icon name="lock" size={16} />Lock Vault</button>
        </Row>
      </Section>
      {!isHome && <WebsiteLogins isAdding={form?.kind === "site"} onAdd={() => setForm({ kind: "site" })} onClose={() => close('[data-action="add-site-login"]')} />}
      <Section title="Saved items">
        <div className="s-bar">
          <Finder label="Search saved items" value={query} onType={setQuery} />
          <button type="button" className="pill is-solid" data-action="add-entry" aria-haspopup="menu" onClick={({ currentTarget }) => openAddMenu(currentTarget)}>
            <Icon name="plus" size={16} />Add item
          </button>
        </div>
        {form?.kind === "new" && (
          <NewForm
            key={form.category} category={form.category} presets={presets} onCancel={() => close(ADD)}
            onDone={(id) => {
              close(ADD);
              if (id !== undefined) show(id);
            }}
          />
        )}
        {form?.kind === "import" && form.at === "items" && <ImportSheet onDone={() => close(ADD)} onCancel={() => close(ADD)} />}
        {entries.length === 0 ? (
          <Tell side={<button type="button" className="pill" onClick={() => setForm({ kind: "import", at: "items" })}>Import</button>}>
            Nothing is saved yet. Add a login, a card or a key, or import what you have.
          </Tell>
        ) : (
          <SavedItems entries={entries} presets={presets} query={query} tab={tab} setTab={setTab} onClosed={focusItem} onDeleted={() => focusOn(ADD)} />
        )}
      </Section>
      <Tools form={form} setForm={setForm} close={close} isEmpty={entries.length === 0} />
      <ServiceKeys presets={presets} entries={entries} onShow={show} onAdd={(preset) => setForm({ kind: "service", preset })}>
        {form?.kind === "service" && (
          <KeyForm
            key={form.preset.id} preset={form.preset} presets={presets}
            onDone={() => close(`[data-preset="${CSS.escape(form.preset.id)}"]`)} onCancel={() => close(`[data-preset="${CSS.escape(form.preset.id)}"]`)}
          />
        )}
      </ServiceKeys>
      {!isHome && <StoredCloudTokens />}
    </>
  );
}

interface SavedItemsProps {
  entries: readonly VaultEntry[];
  presets: readonly KeyPreset[];
  query: string;
  tab: Tab;
  setTab: (tab: Tab) => void;
  onClosed: (id: string) => void;
  onDeleted: () => void;
}
function SavedItems({ entries, presets, query, tab, setTab, ...rest }: SavedItemsProps) {
  const inTab = (id: Tab) => entries.filter((entry) => id === "all" || entry.category === id);
  const tabs = TABS.map((each) => ({ ...each, count: inTab(each.id).length })).filter(({ count }) => count > 0);
  const chosen = tabs.some(({ id }) => id === tab) ? tab : "all";
  const found = inTab(chosen).filter((entry) => matches(entry, query.trim()));
  return (
    <>
      <div className="s-tabs" role="group" aria-label="Show">
        {tabs.map(({ id, label, count }) => (
          <button key={id} type="button" className="s-tab" data-vault-tab={id} aria-pressed={id === chosen} onClick={() => setTab(id)}>{label} <small>{count}</small></button>
        ))}
      </div>
      {found.length === 0 && <div role="status"><None>Nothing matches.</None></div>}
      {KINDS.map(({ id, title, note }) => {
        const own = found.filter((entry) => entry.category === id);
        if (own.length === 0) return null;
        return (
          <div key={id} data-group={id}>
            <h4 className="s-group">{title}<small>{isHome ? "For you only. Bots cannot read or use these." : note}</small></h4>
            <div>{own.map((entry) => <EntryRow key={entry.id} entry={entry} presets={presets} {...rest} />)}</div>
          </div>
        );
      })}
    </>
  );
}

interface ToolsProps {
  form: Form | null;
  setForm: (form: Form) => void;
  close: (next: string) => void;
  isEmpty: boolean;
}
function Tools({ form, setForm, close, isEmpty }: ToolsProps) {
  const back = (action: string) => {
    const leave = () => close(`[data-action="${action}"]`);
    return { onDone: leave, onCancel: leave };
  };
  return (
    <Section title="Vault tools">
      <Row label="Import" note="From a .env file, 1Password, Bitwarden or Chrome">
        <button type="button" className="pill" data-action="import-vault" aria-label="Import into the Vault" onClick={() => setForm({ kind: "import", at: "tools" })}>Import</button>
      </Row>
      {form?.kind === "import" && form.at === "tools" && <ImportSheet {...back("import-vault")} />}
      <Row label="Back up" note={`Saves one encrypted file${isNative && !isHome ? ". Website logins are not in it." : ""}`}>
        <button type="button" className="pill" data-action="back-up-vault" aria-label="Back up the Vault" disabled={isEmpty} onClick={() => setForm({ kind: "backup" })}>Back up</button>
      </Row>
      {form?.kind === "backup" && <BackupSheet {...back("back-up-vault")} />}
      <Row label="Restore" note="Adds what is missing and keeps the newer version of each item. Deletes nothing.">
        <button type="button" className="pill" data-action="restore-vault" aria-label="Restore the Vault from a backup" onClick={() => setForm({ kind: "restore" })}>Restore</button>
      </Row>
      {form?.kind === "restore" && <RestoreSheet {...back("restore-vault")} />}
    </Section>
  );
}

interface ServiceKeysProps {
  presets: readonly KeyPreset[];
  entries: readonly VaultEntry[];
  onShow: (id: string) => void;
  onAdd: (preset: KeyPreset) => void;
  children: ReactNode;
}
/** A service with a saved key opens that key, because its name is taken. */
function ServiceKeys({ presets, entries, onShow, onAdd, children }: ServiceKeysProps) {
  const about = `${isHome ? "Add a key here and test it." : "For MCP servers that need a key. Add one here and test it."} A check mark means that the Vault has one.${isHome ? "" : " Manage model keys in Providers."}`;
  return (
    <Section title="Service keys" about={about}>
      <div className="s-chips">
        {presets.map((preset) => {
          const saved = entries.find((entry) => entry.category === "api_key" && entry.title === preset.keyName);
          return (
            <button
              key={preset.id} type="button" className="pill" data-preset={preset.id} aria-label={saved ? `Show the saved key for ${preset.label}` : `Add a key for ${preset.label}`}
              onClick={() => (saved ? onShow(saved.id) : onAdd(preset))}
            >
              <Icon name={saved ? "check" : "plus"} size={16} />{preset.label}
            </button>
          );
        })}
      </div>
      {children}
    </Section>
  );
}

export const VaultPage = () => <Page title="Vault"><Body /></Page>;
