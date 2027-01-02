import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { fileTime } from "../../core/export";
import { brandOf, enabledOf, keyOf, modelsOf, shortNameOf } from "../../core/providers/catalog";
import { cx } from "../../lib/cx";
import { isSimulated, troubleOf, type HistoryFormat, type PermissionSettings } from "../../native/bridge";
import { saveFile } from "../../ui/actions";
import { useHomeCapabilities } from "../../ui/home-capabilities";
import { providers, useDisabledModels, useProviders } from "../../ui/models";
import { toast } from "../../ui/overlay-state";
import { client as marketplace } from "../connectors/client";
import { Icon } from "../Icon";
import { Switch } from "../Switch";
import { client } from "./rules-client";
import { BigChoices, Buttons, IconButton, Loading, None, Page, Status, Sure, Tell } from "./setting-parts";
import { Levels, PickRow, Row, Section, type Choice } from "./setting-rows";
import "./permissions.css";

const PermissionCertificates = lazy(() => import("./permission-certificates"));

export const readPermissions = () => client.getPermissions();

type Mode = PermissionSettings["mode"];
type Reviewer = PermissionSettings["reviewer"];
/** The review mode is not in it: only `setMode` changes that, after its question. */
type Patch = Partial<Omit<PermissionSettings, "mode">>;
type Change = (patchOf: (current: PermissionSettings) => Patch) => Promise<boolean>;
type ListKey = "neverAllow" | "askFirst" | "neverAsk";

const MODES: readonly (Choice<Mode> & { readonly note: string })[] = [
  { value: "auto", label: "Auto-review", note: "A reviewer, which is an AI model, checks each action. Everyday work that you asked for runs. Risky work waits for you." },
  { value: "run", label: "Run everything", note: "Bots delete, send, spend and run commands without asking. Outside events, such as a new email, can start actions too. Only your Ask first and Never allow rules and a few fixed stops hold them back." },
];

interface RuleList {
  readonly key: ListKey;
  readonly title: string;
  readonly note: string;
}
const LISTS: readonly RuleList[] = [
  { key: "neverAllow", title: "Never allow", note: "Blocked in both modes when the reviewer finds that the rule fits. Wins over every other rule." },
  { key: "askFirst", title: "Ask first", note: "The Bot waits for your approval, in both modes." },
  { key: "neverAsk", title: "Never ask", note: "Runs without asking in Auto-review, if the rule names exactly what and why. It never covers spending, lockouts or “Always asks”." },
];
const LIST_CHOICES = LISTS.map(({ key, title }): Choice<ListKey> => ({ value: key, label: title }));
/** agentd refuses a longer list. */
const MOST_RULES = 100;

const RUNS = { kind: "on", text: "Runs" } as const;
const ASKS = { kind: "ask", text: "Asks you" } as const;
const ALWAYS = { kind: "ask", text: "Always asks" } as const;
const BLOCKED = { kind: "bad", text: "Blocked" } as const;
const FIXED = "A Never ask rule cannot change this. Run everything does.";

interface Deed {
  readonly text: string;
  readonly auto: typeof RUNS | typeof ASKS | typeof ALWAYS;
  readonly run: typeof RUNS | typeof ALWAYS;
  readonly note?: string;
  /** Needs the files and commands of this computer. */
  readonly local?: boolean;
}
/** What happens when no rule fits, as `src/permissions.ts` decides it. */
const DEEDS: readonly Deed[] = [
  { text: "Read a file or run a command that you asked for", auto: RUNS, run: RUNS, local: true },
  { text: "Delete one file of yours that you can get back", auto: RUNS, run: RUNS, local: true },
  { text: "Delete a file for good, or many at once", auto: ASKS, run: RUNS, local: true },
  { text: "Send a message or email to someone", auto: ASKS, run: RUNS, note: "A routine can send if its instructions name the person and the reason." },
  { text: "Do work that you did not ask for", auto: ASKS, run: RUNS },
  { text: "Spend money", auto: ASKS, run: RUNS, note: FIXED },
  { text: "Restart a service, or do something that can lock you out", auto: ASKS, run: RUNS, note: FIXED, local: true },
  { text: "Sign in with one of your website logins", auto: ALWAYS, run: ALWAYS },
  { text: "Create an event with guests, or move an event", auto: ALWAYS, run: ALWAYS },
  { text: "Create a cloud box", auto: ALWAYS, run: ALWAYS },
];
/** Words that agentd itself checks. No Never ask rule gets past them. */
const STILL_ASKS = /\b(pay|buy|purchase|refund|checkout|subscribe|upgrade|reboot|shutdown|restart|(place|submit|confirm) an order|spend)\b/i;

const nameOfMode = (mode: Mode) => (mode === "auto" ? "Auto-review" : "Run everything");
/** In Run everything, the reviewer only works for the rules that hold a Bot back. */
export const hasReviewer = ({ mode, askFirst, neverAllow }: Pick<PermissionSettings, "mode" | "askFirst" | "neverAllow">) =>
  mode === "auto" || Boolean(askFirst?.length || neverAllow?.length);

async function exportHistory(format: HistoryFormat) {
  try {
    const text = await client.exportHistory(format);
    saveFile({ name: `skydocked-approvals-${fileTime(new Date())}.${format}`, type: format === "csv" ? "text/csv" : "application/json", text });
  } catch (error) {
    toast(troubleOf(error));
  }
}

function usePermissions() {
  const [settings, setSettings] = useState<PermissionSettings | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [hasFailed, setFailed] = useState(false);
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const load = async () => {
    setFailed(false);
    try {
      setSettings(await client.getPermissions());
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => void load(), []);

  /** Changes go one after the other, each from the newest settings, so a change from another device stays. */
  const write = (patchOf: (current: PermissionSettings) => Partial<PermissionSettings>) => {
    const next = last.current.then(async () => {
      try {
        const current = await client.getPermissions();
        setSettings(await client.setPermissions({ ...current, ...patchOf(current) }));
        return true;
      } catch (error) {
        toast(troubleOf(error));
        return false;
      } finally {
        setWaiting((count) => count - 1);
      }
    });
    setWaiting((count) => count + 1);
    last.current = next;
    return next;
  };
  const change: Change = write;
  const setMode = (mode: Mode) => write(() => ({ mode }));
  return { settings, setSettings, hasFailed, load, busy: waiting > 0, change, setMode };
}

/** Run everything turns on only after a yes. Every control that changes the mode has to go through here. */
function ReviewMode({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
  const [asks, setAsks] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const focus = (index: number) => box.current?.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus({ preventScroll: true });
  const pick = (next: Mode) => {
    setAsks(next === "run" && mode !== "run");
    if (next === "auto" && mode !== "auto") setMode(next);
  };
  const answer = (yes: boolean) => {
    setAsks(false);
    focus(1);
    if (yes) setMode("run");
  };
  return (
    <div ref={box} className="s-mode">
      <BigChoices label="Review mode" name="review-mode" choices={MODES} value={mode} onPick={pick} />
      {asks && mode !== "run" && (
        <Sure confirm="Turn on Run everything" onConfirm={() => answer(true)} onCancel={() => answer(false)}>
          Turn on Run everything? Bots, apps and routines can then delete, send, spend and run commands without asking you. Outside events, such as a new email, can
          start actions too. Only your Ask first and Never allow rules and a few fixed stops hold them back.
        </Sure>
      )}
    </div>
  );
}

/** `undefined` leaves the choice to agentd, and `null` always takes the model of the chat. */
function ReviewerRow({ mode, model, pick }: { mode: Mode; model: Reviewer; pick: (model: Reviewer) => void }) {
  const { overview } = useProviders();
  const disabled = useDisabledModels();
  useEffect(() => void providers.load(), []);
  const listed = overview ? enabledOf(modelsOf(overview), disabled) : [];
  const models = listed.flatMap(({ key, name, selection }) => (selection ? [{ key, name, selection }] : []));
  const choices = models.map(({ key, name, selection }) => ({ value: key, label: `${shortNameOf(name)}, ${brandOf(selection.provider, overview)?.name ?? selection.provider}` }));
  if (model && !choices.some((choice) => choice.value === keyOf(model.provider, model.model))) {
    choices.push({ value: keyOf(model.provider, model.model), label: model.model });
  }
  const note = [
    mode === "run" && "In this mode it only checks actions against your Ask first and Never allow rules.",
    `Its provider can see your rules, tool details, the first request and ${mode === "run" ? "up to four recent messages" : "recent messages"}.`,
    model === undefined && "Automatic is the model of the chat, or Sonnet for a Bot on Haiku.",
  ].filter(Boolean).join(" ");
  return (
    <PickRow
      label="Reviewer model" name="reviewer-model" note={note}
      choices={[{ value: "auto", label: "Automatic" }, { value: "", label: "Same as the chat" }, ...choices]}
      value={model ? keyOf(model.provider, model.model) : model === null ? "" : "auto"}
      onPick={(key) => {
        const selected = models.find((each) => each.key === key)?.selection;
        if (key === "auto") pick(undefined);
        else if (!key) pick(null);
        else if (selected) pick({ provider: selected.provider, model: selected.model });
      }}
    />
  );
}

interface WhatHappensProps {
  settings: PermissionSettings;
  hasBlocks: boolean;
  onShowBlocks: () => void;
}
function WhatHappens({ settings, hasBlocks, onShowBlocks }: WhatHappensProps) {
  const { mode } = settings;
  const hasRules = LISTS.some(({ key }) => settings[key]?.length);
  const about = `With ${nameOfMode(mode)} on${hasRules ? `, when none of your rules fits${hasBlocks ? " and no previous setting blocks it" : ""}` : ""}`;
  return (
    <Section title="What happens now" about={about}>
      {hasBlocks && (
        <Tell kind="warn" side={<button type="button" className="pill" onClick={onShowBlocks}>View the blocks</button>}>
          Your previous settings block some actions for every Bot, in both modes.
        </Tell>
      )}
      <ul className="s-does" aria-label="What happens when a Bot wants to do this">
        {DEEDS.map((deed) => {
          const { kind, text } = deed.local && settings.computer === "deny" ? BLOCKED : deed[mode];
          return (
            <li key={deed.text}>
              <span className="s-name">{deed.text}{deed.note && mode === "auto" && <small>{deed.note}</small>}</span>
              <Status kind={kind}>{text}</Status>
            </li>
          );
        })}
      </ul>
      <p className="s-about">
        “Always asks” means in both modes, also when a Never ask rule fits.
        {mode === "auto" && " An app action that you set to Always allow in Apps runs without a check."}
        {hasReviewer(settings) && " If the reviewer is unsure or cannot answer, the Bot asks you."}
      </p>
      <div className="s-tell is-info" role="note">
        <Icon name="warn" size={18} />
        <p>
          <b>Computer Use is outside all of this.</b> When you let a Bot use your mouse and keyboard, no mode or rule checks its clicks. To approve each one, choose
          Start with review in its window.
        </p>
      </div>
    </Section>
  );
}

interface RuleFormProps {
  title: string;
  confirm: string;
  mode: Mode;
  rules: PermissionSettings;
  first?: { readonly key: ListKey; readonly text: string };
  /** Gives true when the rule is saved. */
  onSave: (key: ListKey, text: string) => Promise<boolean>;
  onCancel?: () => void;
}
function RuleForm({ title, confirm, mode, rules, first, onSave, onCancel }: RuleFormProps) {
  const [key, setKey] = useState<ListKey>(first?.key ?? "askFirst");
  const [text, setText] = useState(first?.text ?? "");
  const [isSaving, setSaving] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = LISTS.find((each) => each.key === key);
  const isFull = first?.key !== key && (rules[key]?.length ?? 0) >= MOST_RULES;
  useEffect(() => {
    if (onCancel) input.current?.focus();
  }, []);
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const rule = text.trim();
    input.current?.focus();
    if (!rule || isSaving || isFull) return;
    setSaving(true);
    if (await onSave(key, rule)) setText("");
    setSaving(false);
  };
  return (
    <form noValidate className="s-sheet s-say" aria-label={title} onSubmit={(event) => void submit(event)}>
      <textarea
        ref={input} name="rule" aria-label="Rule" rows={2} maxLength={1000} required placeholder="Write a rule in your own words, such as “Delete files in Photos”"
        value={text} readOnly={isSaving} onChange={({ target }) => setText(target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          void submit();
        }}
      />
      <Buttons>
        <Levels label="What should happen?" name="rule-list" choices={LIST_CHOICES} value={key} onPick={setKey} />
        <span className="s-grow" />
        {onCancel && <button type="button" className="pill" data-escape="" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="pill is-solid" disabled={isFull}>{confirm}</button>
      </Buttons>
      {isFull && <p className="s-about is-after" role="status">{list?.title} has {MOST_RULES} rules, which is the most. Delete one to add another.</p>}
      {key === "neverAsk" && mode === "run" && <p className="s-about is-after">A Never ask rule does nothing while Run everything is on.</p>}
    </form>
  );
}

const without = (rules: readonly string[] | undefined, rule: string) => {
  const at = rules?.indexOf(rule) ?? -1;
  return (rules ?? []).filter((_, index) => index !== at);
};

interface Block {
  readonly id: string;
  readonly label: string;
  readonly clear: () => Promise<boolean>;
  readonly restore: () => Promise<boolean>;
}

/** What the settings before the review modes still block: whole groups, and single tools. */
function useBlocks(settings: PermissionSettings | null, change: Change) {
  const [tools, setTools] = useState<readonly string[]>([]);
  const [trouble, setTrouble] = useState("");
  const load = async () => {
    try {
      setTools((await client.list()).filter(({ rule }) => rule === "deny").map(({ name }) => name));
      setTrouble("");
    } catch (error) {
      setTrouble(troubleOf(error));
    }
  };
  useEffect(() => void load(), []);
  const setTool = async (name: string, isBlocked: boolean) => {
    try {
      await client.set(name, isBlocked ? "deny" : null);
      setTools((current) => [...current.filter((tool) => tool !== name), ...(isBlocked ? [name] : [])]);
      return true;
    } catch (error) {
      toast(troubleOf(error));
      return false;
    }
  };
  const blocks: Block[] = [];
  if (settings?.computer === "deny") {
    blocks.push({
      id: "computer", label: "Files and commands on this computer",
      clear: () => change(() => ({ computer: "auto" })), restore: () => change(() => ({ computer: "deny" })),
    });
  }
  for (const [group, choice] of Object.entries(settings?.groups ?? {})) {
    if (choice !== "deny") continue;
    const name = group.replace(/^mcp__/, "").replace(":", " ");
    blocks.push({
      id: group, label: name.charAt(0).toUpperCase() + name.slice(1),
      clear: () => change(({ groups }) => ({ groups: Object.fromEntries(Object.entries(groups).filter(([each]) => each !== group)) })),
      restore: () => change(({ groups }) => ({ groups: { ...groups, [group]: "deny" } })),
    });
  }
  for (const tool of tools) blocks.push({ id: tool, label: tool, clear: () => setTool(tool, false), restore: () => setTool(tool, true) });
  return { blocks, trouble, load };
}

interface RulesProps {
  settings: PermissionSettings;
  change: Change;
  old: ReturnType<typeof useBlocks>;
}
function Rules({ settings, change, old }: RulesProps) {
  const [edit, setEdit] = useState<{ readonly key: ListKey; readonly index: number; readonly text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const { mode } = settings;
  const focusRule = (key: ListKey, text: string) => requestAnimationFrame(() => {
    const buttons = box.current?.querySelectorAll<HTMLElement>(`[data-rules="${key}"] [data-action="edit-rule"]`) ?? [];
    [...buttons].find((button) => button.title === "Edit" && button.ariaLabel === `Edit rule: ${text}`)?.focus();
  });
  const isFull = LISTS.every(({ key }) => (settings[key]?.length ?? 0) >= MOST_RULES);

  const add = async (key: ListKey, text: string) => {
    const isSaved = await change((current) => ({ [key]: [...(current[key] ?? []), text] }));
    if (isSaved) toast(`Rule added to ${LISTS.find((list) => list.key === key)?.title}`);
    return isSaved;
  };
  const save = async (from: ListKey, was: string, key: ListKey, text: string) => {
    const isSaved = await change((current) => {
      const at = current[from]?.indexOf(was) ?? -1;
      if (from === key && at >= 0) return { [key]: current[key].with(at, text) };
      return { [from]: without(current[from], was), [key]: [...without(current[key], from === key ? was : ""), text] };
    });
    if (!isSaved) return false;
    setEdit(null);
    focusRule(key, text);
    toast("Rule saved");
    return true;
  };
  const remove = async (key: ListKey, text: string, index: number) => {
    if (!(await change((current) => ({ [key]: without(current[key], text) })))) return;
    box.current?.querySelector("textarea")?.focus();
    toast("Rule deleted", () => void change((current) => ({ [key]: (current[key] ?? []).toSpliced(index, 0, text) })));
  };
  const clear = async (block: Block) => {
    if (!(await block.clear())) return;
    box.current?.querySelector("textarea")?.focus();
    toast("Block cleared. The mode and your rules apply again.", () => void block.restore());
  };

  return (
    <Section
      title="Rules"
      about="The reviewer decides if a rule fits, and it can be wrong. So name the thing and the place, such as “the Photos folder”. Rules cover every Bot, app and routine. One Bot cannot have its own rules. The higher list wins. If a Bot proposes a rule, check it before you save it."
    >
      <div ref={box}>
        {isFull ? <Tell>Each list has {MOST_RULES} rules, which is the most. Delete one to add another.</Tell>
          : <RuleForm title="Add a rule" confirm="Add rule" mode={mode} rules={settings} onSave={add} />}
        {LISTS.map(({ key, title, note }) => {
          const rules = settings[key] ?? [];
          const isIdle = key === "neverAsk" && mode === "run";
          return (
            <div key={key} className={cx("s-rules", isIdle && "is-idle")} data-rules={key}>
              <h4>{title} <small>{isIdle ? "These rules have no effect while Run everything is on." : note}</small></h4>
              {rules.length === 0 ? <None>No rules</None> : (
                <ul aria-label={title}>
                  {rules.map((rule, index) => edit?.key === key && edit.index === index && edit.text === rule ? (
                    <li key={index} className="is-edit">
                      <RuleForm
                        title="Edit rule" confirm="Save rule" mode={mode} rules={settings} first={{ key, text: rule }}
                        onSave={(to, text) => save(key, rule, to, text)}
                        onCancel={() => {
                          setEdit(null);
                          focusRule(key, rule);
                        }}
                      />
                    </li>
                  ) : (
                    <li key={index}>
                      <span className="s-name">
                        {rule}
                        {key === "neverAsk" && !isIdle && STILL_ASKS.test(rule) && (
                          <small className="s-asks">Still asks. A Never ask rule never covers spending, sign-ins or lockouts.</small>
                        )}
                      </span>
                      <IconButton icon="edit" label={`Edit rule: ${rule}`} title="Edit" data-action="edit-rule" onClick={() => setEdit({ key, index, text: rule })} />
                      <IconButton icon="trash" label={`Delete rule: ${rule}`} title="Delete" data-action="delete-rule" onClick={() => void remove(key, rule, index)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {old.trouble && (
          <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void old.load()}>Try again</button>}>
            Skydocked could not check which tools your previous settings block. {old.trouble}
          </Tell>
        )}
        {old.blocks.length > 0 && (
          <div className="s-sub" data-blocks="">
            <h3 tabIndex={-1}>Blocked in your previous settings</h3>
            {old.blocks.map((block) => (
              <Row key={block.id} label={block.label} note="Blocked for every Bot until you clear it">
                <button type="button" className="pill" aria-label={`Clear the block on ${block.label}`} onClick={() => void clear(block)}>Clear</button>
              </Row>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

const History = () => (
  <Section title="Approval history">
    <Row label="Save a copy" note="Every action that was approved, blocked or sent to you">
      <button type="button" className="pill" aria-label="Save approval history as CSV" onClick={() => void exportHistory("csv")}>CSV</button>
      <button type="button" className="pill" aria-label="Save approval history as JSON" onClick={() => void exportHistory("json")}>JSON</button>
    </Row>
  </Section>
);

function Controls() {
  const access = useHomeCapabilities();
  const { settings, hasFailed, load, change, setMode } = usePermissions();
  const old = useBlocks(settings, change);
  const box = useRef<HTMLFieldSetElement>(null);
  if (!settings && hasFailed) {
    return (
      <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void load()}>Try again</button>}>
        Skydocked could not load your permissions. Your settings are safe. Check your connection{access.kind !== "local" && " and that your Home server is up to date"}, then try again.
      </Tell>
    );
  }
  if (!settings || access.kind === "loading") return <Loading what="your permissions" />;
  const canEdit = access.kind === "local" || (access.kind === "home" && access.editPermissions);
  const showBlocks = () => {
    const title = box.current?.querySelector<HTMLElement>("[data-blocks] h3");
    title?.scrollIntoView({ block: "center" });
    title?.focus({ preventScroll: true });
  };
  return (
    <>
      {access.kind === "unavailable" && <Tell kind="bad">{access.message}</Tell>}
      {access.kind === "home" && !canEdit && (
        <Tell>
          Only the server owner can change these settings. To allow changes from signed-in devices, the owner sets <code>SKYDOCKED_PRIVATE_HOME_PERMISSIONS</code> on Home.
        </Tell>
      )}
      <fieldset className="s-permissions" ref={box} disabled={!canEdit}>
        <Section title="Approvals" about="What your Bots, apps and routines may do without asking you">
          <ReviewMode mode={settings.mode} setMode={(mode) => void setMode(mode)} />
          {hasReviewer(settings) ? (
            <ReviewerRow
              mode={settings.mode} model={settings.reviewer === undefined ? settings.inheritedReviewer : settings.reviewer}
              pick={(reviewer) => void change(() => ({ reviewer }))}
            />
          ) : (
            <Tell kind="warn">You have no Ask first or Never allow rule, so no reviewer checks your Bots now. Add a rule below for anything they must not do alone.</Tell>
          )}
        </Section>
        <WhatHappens settings={settings} hasBlocks={old.blocks.length > 0} onShowBlocks={showBlocks} />
        <Rules settings={settings} change={change} old={old} />
      </fieldset>
    </>
  );
}

export function CloudNetwork() {
  const { settings, setSettings, hasFailed, load, busy, change } = usePermissions();
  const [tailscale, setTailscale] = useState(false);
  useEffect(() => {
    void marketplace.overview().then(({ connectors }) => setTailscale(connectors.some(({ enabled, server }) =>
      enabled && server.type === "tailnet" && server.accounts.some(({ status }) => status === "connected"),
    )), () => {});
  }, []);
  useEffect(() => {
    if (!settings?.cloud || !settings.routeThroughComputer || isSimulated || busy) return;
    let current = true;
    const timer = setInterval(() => {
      void client.getPermissions().then(({ routeActive }) => {
        if (current) setSettings(previous => previous && { ...previous, routeActive });
      }, () => {});
    }, 5000);
    return () => { current = false; clearInterval(timer); };
  }, [settings?.cloud, settings?.routeThroughComputer, busy, setSettings]);
  if (!settings) {
    return hasFailed ? (
      <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void load()}>Try again</button>}>Skydocked could not load your network settings.</Tell>
    ) : <p role="status">Loading network settings…</p>;
  }
  if (!settings.cloud && !tailscale) return null;
  return <div className="permissions">
    <Section title="Network">
      {settings.cloud && <>
        <Row label="Route through this computer" note="When connected, cloud browsers and commands use this computer’s network.">
          <Switch large disabled={busy} label="Route through this computer" on={settings.routeThroughComputer}
            onToggle={() => void change(() => ({ routeThroughComputer: !settings.routeThroughComputer }))} />
        </Row>
        <Row label="Active route" note={settings.routeActive ? "Through this computer" : "Direct cloud internet"} />
      </>}
      {tailscale && <Row label="Tailscale" note="Connected in Marketplace" />}
    </Section>
    {settings.cloud && <Suspense fallback={<p role="status">Loading certificates…</p>}>
      <PermissionCertificates certs={settings.certs} busy={busy} save={certs => change(() => ({ certs }))} />
    </Suspense>}
  </div>;
}

export const Permissions = () => (
  <Page title="Permissions">
    <Controls />
    <History />
  </Page>
);
