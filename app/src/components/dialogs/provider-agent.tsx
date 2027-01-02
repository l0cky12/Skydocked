import { useRef, useState, type FormEvent } from "react";
import { readRegistry } from "../../core/providers/acp-registry";
import type { AgentAction, CliStatus, NewAgent } from "../../core/providers/types";
import { troubleOf } from "../../native/bridge";
import { providers } from "../../ui/models";
import { toast } from "../../ui/overlay-state";
import { textIn } from "./form";
import { Buttons, Finder, None, SettingField, Status, Sure, Tick } from "./setting-parts";
import { Row, Section } from "./setting-rows";

/** The only other variables that an agent may get, because they are saved as plain text. */
const VARIABLES = ["ACP_REGION", "ACP_MODEL", "LANG", "TZ", "NO_COLOR"];
const FIRST_AGENTS = 6;

/** A problem with what somebody typed, and the field to go back to. */
class Mistake extends Error {
  readonly field: string;
  constructor(field: string, message: string) {
    super(message);
    this.field = field;
  }
}

const linesOf = (text: string) => text.split("\n").map((line) => line.replace(/\r$/, "")).filter((line) => line.trim());

function readVariables(text: string) {
  return Object.fromEntries(linesOf(text).map((line) => {
    const at = line.indexOf("=");
    const name = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (at < 1 || !VARIABLES.includes(name)) throw new Mistake("environment", "Use only ACP_REGION, ACP_MODEL, LANG, TZ and NO_COLOR, such as LANG=en.");
    if (value.length > 128) throw new Mistake("environment", `${name} can have at most 128 characters.`);
    return [name, value];
  }));
}

function readAgent(data: FormData, initial: NewAgent | undefined): NewAgent {
  const text = (name: string) => textIn(data, name).trim();
  const [name, command, accent, directory, keyVariable] = [text("name"), text("command"), text("accent"), text("directory"), text("keyVariable")];
  const typed = textIn(data, "args").replaceAll("\r\n", "\n");
  const args = initial && typed === initial.args.join("\n") ? initial.args : linesOf(typed);
  if (!name) throw new Mistake("name", "Enter a name.");
  if (!command) throw new Mistake("command", "Enter an npm package with its version, such as my-agent@1.2.3, or the full path of a program.");
  if (args.length > 50 || args.some((arg) => arg.length > 1000)) throw new Mistake("args", "Use at most 50 arguments, each with at most 1,000 characters.");
  if (accent && !/^#[0-9a-f]{6}$/i.test(accent)) throw new Mistake("accent", "Enter a color such as #5b3bd6.");
  if (directory && !/^[\w-][\w .-]*$/.test(directory)) throw new Mistake("directory", "Use only letters, numbers, spaces, dots, dashes and underscores for the folder.");
  const environment = readVariables(textIn(data, "environment"));
  if (!data.has("trust")) throw new Mistake("trust", "Confirm that you trust this program first.");
  return { name, command, args, environment, ...(keyVariable && { keyVariable }), ...(directory && { directory }), ...(accent && { accent }) };
}

interface CommandFormProps {
  initial?: NewAgent | undefined;
  /** Whether `initial` is an agent that the user trusted before. */
  editing?: boolean;
  onSave: (agent: NewAgent) => Promise<void>;
  onCancel: () => void;
}
function CommandForm({ initial, editing = false, onSave, onCancel }: CommandFormProps) {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [trusts, setTrusts] = useState(editing);
  const advanced = useRef<HTMLDetailsElement>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setTrouble("");
    try {
      const data = new FormData(form);
      if (trusts) data.set("trust", "on");
      const agent = readAgent(data, initial);
      setBusy(true);
      await onSave(agent);
    } catch (error) {
      setTrouble(error instanceof Mistake ? error.message : troubleOf(error));
      setBusy(false);
      if (!(error instanceof Mistake)) return;
      const field = error.field === "trust" ? form.querySelector<HTMLInputElement>('input[type="checkbox"]') : form.querySelector<HTMLElement>(`[name="${error.field}"]`);
      if (field && advanced.current?.contains(field)) advanced.current.open = true;
      field?.focus();
    }
  };
  // Trust belongs to one exact command.
  const distrust = () => setTrusts(false);
  const environment = Object.entries(initial?.environment ?? {}).map(([name, value]) => `${name}=${value}`).join("\n");
  return (
    <form noValidate className="s-sheet agent-form" aria-label="Agent" onSubmit={(event) => void onSubmit(event)}>
      <p className="s-about">Only add an agent that you trust. It runs in a Linux sandbox with internet access, and can read its program folder and its own account.</p>
      <div className="s-two">
        <SettingField label="Name">{(ids) => <input {...ids} name="name" defaultValue={initial?.name} autoFocus={editing} maxLength={60} autoComplete="off" />}</SettingField>
        <SettingField label="Command" note="An npm package with its version, or the full path of a program">
          {(ids) => <input {...ids} name="command" defaultValue={initial?.command} placeholder="package@1.2.3" maxLength={500} autoComplete="off" spellCheck={false} onChange={distrust} />}
        </SettingField>
      </div>
      <SettingField label="Arguments" note="One on each line. Keep keys and passwords out of them.">
        {(ids) => <textarea {...ids} name="args" rows={2} defaultValue={initial?.args.join("\n")} spellCheck={false} onChange={distrust} />}
      </SettingField>
      <details className="s-log" ref={advanced}>
        <summary>Advanced settings</summary>
        <SettingField label="Accent color">{(ids) => <input {...ids} name="accent" defaultValue={initial?.accent} placeholder="#5b3bd6, optional" maxLength={7} autoComplete="off" spellCheck={false} />}</SettingField>
        <SettingField label="Working folder inside the sandbox" note="Each session gets an empty folder. Your workspace stays outside the sandbox.">
          {(ids) => <input {...ids} name="directory" defaultValue={initial?.directory} maxLength={80} autoComplete="off" spellCheck={false} />}
        </SettingField>
        <SettingField label="Environment variable for the account API key" note="Only its name. Add the key itself under Accounts after this.">
          {(ids) => <input {...ids} name="keyVariable" defaultValue={initial?.keyVariable} placeholder="AGENT_API_KEY" autoComplete="off" spellCheck={false} />}
        </SettingField>
        <SettingField label="Other environment variables" note="ACP_REGION, ACP_MODEL, LANG, TZ and NO_COLOR, one on each line. They are saved as plain text, so keep keys out of them.">
          {(ids) => <textarea {...ids} name="environment" rows={3} defaultValue={environment} placeholder="ACP_MODEL=…" spellCheck={false} />}
        </SettingField>
      </details>
      <Tick on={trusts} onToggle={() => setTrusts(!trusts)}>I trust this program. It may run on this computer when Skydocked checks providers or starts a chat.</Tick>
      {trouble && <p className="is-trouble provider-trouble" role="alert">{trouble}</p>}
      <Buttons>
        <button type="button" className="pill" data-escape="" onClick={onCancel}>Cancel</button>
        <button type="submit" className="pill is-solid" disabled={busy}>{busy ? "Saving…" : editing ? "Save agent" : "Add agent"}</button>
      </Buttons>
    </form>
  );
}

interface AgentFormProps {
  agents: readonly CliStatus[];
  /** Opens the page of an agent that Skydocked knows or has just added. */
  onOpen: (provider: string) => void;
  onCancel: () => void;
}
export function AgentForm({ agents, onOpen, onCancel }: AgentFormProps) {
  const [query, setQuery] = useState("");
  const [listed, setListed] = useState<readonly NewAgent[]>([]);
  const [all, setAll] = useState(false);
  const [filled, setFilled] = useState<{ readonly agent: NewAgent; readonly turn: number }>();
  const [trouble, setTrouble] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const found = [
    ...listed.filter(({ name, command }) => matches(`${name} ${command}`)).map((agent) => ({
      id: `${agent.command} ${agent.args.join(" ")}`, name: agent.name, hint: agent.command,
      use: () => {
        setFilled({ agent, turn: (filled?.turn ?? 0) + 1 });
        setTimeout(() => form.current?.querySelector<HTMLElement>('[name="name"]')?.focus());
      },
    })),
    ...agents.filter(({ agent, name }) => agent && !agent.isCustom && matches(name)).map(({ provider, name }) => ({ id: provider, name, hint: undefined, use: () => onOpen(provider) })),
  ];
  const shown = found.slice(0, all ? 200 : query ? 50 : FIRST_AGENTS);
  async function read(chosen: File) {
    setTrouble("");
    try {
      if (chosen.size > 2_000_000) throw new Error("Choose a JSON file smaller than 2 MB.");
      setListed(readRegistry(JSON.parse(await chosen.text())));
    } catch (problem) {
      setListed([]);
      setTrouble(problem instanceof SyntaxError ? "Choose a valid JSON registry file." : `Could not read this registry. ${troubleOf(problem)}`);
    }
  }
  return (
    <>
      <Section title="Find an agent" about="From the ACP registry. A list of your own needs fixed npm versions, and Skydocked uses it for this visit only.">
        <div className="s-bar"><Finder label="Search agents" value={query} onType={setQuery} /></div>
        <div className="s-chips">
          {shown.map(({ id, name, hint, use }, index) => <button key={`${id} ${index}`} type="button" className="pill" aria-label={`Use ${name}`} title={hint} onClick={use}>{name}</button>)}
          {!found.length && <None>No agent matches</None>}
        </div>
        {found.length > shown.length && all && <p className="s-about">Search to find the other {(found.length - shown.length).toLocaleString()} agents.</p>}
        <div className="s-under">
          {(all || found.length > shown.length) && <button type="button" className="pill" onClick={() => setAll(!all)}>{all ? "Show fewer agents" : "Show more agents"}</button>}
          <button type="button" className="pill" onClick={() => file.current?.click()}>Add a list from a JSON file</button>
          <input ref={file} type="file" hidden accept=".json,application/json" aria-label="List of agents" onChange={({ target }) => {
            const chosen = target.files?.[0];
            target.value = "";
            if (chosen) void read(chosen);
          }} />
        </div>
        {trouble && <p className="is-trouble provider-trouble" role="alert">{trouble}</p>}
      </Section>
      <div ref={form}>
        <CommandForm
          key={filled?.turn ?? 0} initial={filled?.agent} onCancel={onCancel}
          onSave={async (agent) => {
            const provider = await providers.addAgent(agent);
            toast(`${agent.name} added`);
            onOpen(provider);
          }}
        />
      </div>
    </>
  );
}

interface AgentSectionProps {
  cli: CliStatus;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onRemoved: () => void;
}
/** What belongs to an agent of the user's own, apart from its accounts and models. */
export function AgentSection({ cli, editing, onEdit, onRemoved }: AgentSectionProps) {
  const { provider, name, agent, path, install, problem } = cli;
  const config = agent?.configuration;
  const [busy, setBusy] = useState<"state" | "test" | "remove" | null>(null);
  const [asks, setAsks] = useState(false);
  const [result, setResult] = useState("");
  const [trouble, setTrouble] = useState("");
  const act = async (kind: "state" | "test" | "remove", request: () => Promise<void>) => {
    setBusy(kind);
    setTrouble("");
    setResult("");
    try {
      await request();
    } catch (error) {
      setTrouble(troubleOf(error));
    } finally {
      setBusy(null);
    }
  };
  const manage = async (action: AgentAction) => {
    const answer = await providers.manageAgent(provider, action);
    if (providers.get().isStale) throw new Error("Could not refresh the connection. Reload Providers to check its status.");
    return answer;
  };
  const remove = () => void act("remove", async () => {
    await providers.removeAgent(provider);
    toast(`${name} removed`);
    onRemoved();
  });
  if (editing && config) {
    return <CommandForm initial={config} editing onCancel={() => onEdit(false)} onSave={async (next) => {
      await providers.manageAgent(provider, { action: "edit", config: next });
      onEdit(false);
      toast("Agent saved");
    }} />;
  }
  const isOff = config?.disabled ?? false;
  return (
    <Section title="This agent">
      {config && <>
        <Row
          label={<>{config.accent && <i className="agent-dot" aria-hidden="true" style={{ backgroundColor: config.accent }} />}{isOff ? "Off" : "On"}</>}
          note={<>This computer, <span className="s-mono">{[config.command, ...config.args].join(" ")}</span></>}
        >
          <button type="button" className="pill" aria-label={isOff ? "Enable agent" : "Disable agent"} disabled={busy !== null}
            onClick={() => void act("state", async () => void await manage({ action: isOff ? "enable" : "disable" }))}>{isOff ? "Enable" : "Disable"}</button>
          <button type="button" className="pill" aria-label="Edit agent" disabled={busy !== null} onClick={() => onEdit(true)}>Edit</button>
        </Row>
        <Row label="Test connection" note={<span role="status">{busy === "test" ? "Testing…" : result || (!isOff && path && problem) || "Starts the program and asks for its models"}</span>}>
          {result && <Status kind="on">Works</Status>}
          <button type="button" className="pill" aria-label="Test connection" disabled={busy !== null || isOff || (!path && !!install)}
            onClick={() => void act("test", async () => {
              const answer = await manage({ action: "test" });
              setResult(`Connected. ${answer.models} ${answer.models === 1 ? "model" : "models"}. ${answer.images ? "Accepts images." : "Text only."}`);
            })}>Test</button>
        </Row>
      </>}
      <Row label="Remove" note="Bots that use it will need another model">
        <button type="button" className="pill" disabled={busy !== null} onClick={() => setAsks(true)}>Remove this agent</button>
      </Row>
      {asks && <Sure confirm="Remove agent" busy={busy !== null} onConfirm={remove} onCancel={() => setAsks(false)}>
        Remove {name} and its accounts from Skydocked? Bots that use it will need another model.
      </Sure>}
      {trouble && <p className="is-trouble provider-trouble" role="alert">{trouble}</p>}
    </Section>
  );
}
