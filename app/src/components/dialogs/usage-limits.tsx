import { Fragment, useEffect, useState } from "react";
import { breakdown, type UsageCall, type Week } from "../../core/usage";
import { compactTokens, progressOf, tokensIn, typedTokens, type LimitChange, type LimitTarget, type UsageLimit, type UsageLimits } from "../../core/usage-limits";
import { agentdCall } from "../../native/agentd-call";
import { selectClient, shell, troubleOf } from "../../native/bridge";
import { openMenu, toast } from "../../ui/overlay-state";
import { mode, useWorld } from "../../ui/session";
import { Avatar } from "../Avatar";
import { Icon } from "../Icon";
import { LoadTrouble } from "./load-trouble";
import { Glyph, Loading, Meter, SettingField, Sheet } from "./setting-parts";
import { PickRow, Row, Section } from "./setting-rows";

interface Client {
  load(): Promise<UsageLimits>;
  change(change: LimitChange): Promise<UsageLimits>;
  /** Null when the window already knows every Bot and routine. */
  targets(): Promise<readonly LimitTarget[] | null>;
}

function sampleClient(): Client {
  let state: UsageLimits = { limits: [], model: null, models: ["qwen3:8b", "llama3.2:3b"], problem: null };
  return {
    load: async () => state,
    targets: async () => null,
    change: async (change) => {
      if ("model" in change) return (state = { ...state, model: change.model });
      const { kind, id, tokens } = change;
      const others = state.limits.filter((limit) => limit.kind !== kind || limit.id !== id);
      return (state = { ...state, limits: tokens === null ? others : [...others, { kind, id, tokens, used: 0 }] });
    },
  };
}

const client = selectClient<Client>(
  { load: shell.usageLimits, change: shell.changeUsageLimits, targets: async () => null },
  sampleClient,
  () => {
    const api = agentdCall("/v1");
    return {
      load: () => api("GET", "/usage-limits"),
      change: (change) => api("PUT", "/usage-limits", change),
      targets: async () => {
        const [{ agents }, { routines }] = await Promise.all([
          api<{ agents: { id: string; name: string }[] }>("GET", "/agents"),
          api<{ routines: { id: string; title: string }[] }>("GET", "/routines"),
        ]);
        return [...agents.map(({ id, name }) => ({ kind: "bot" as const, id, name })), ...routines.map(({ id, title }) => ({ kind: "routine" as const, id, name: title }))];
      },
    };
  },
);

type Loaded =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "ready"; readonly view: UsageLimits; readonly listed: readonly LimitTarget[] | null };

const keyOf = ({ kind, id }: Pick<LimitTarget, "kind" | "id">) => `${kind}:${id}`;
export type ReachedLimit = LimitTarget;

/** The limits and who can have one. The chart above them names the limits that are reached. */
export function useLimits() {
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const bots = useWorld((world) => world.bots);
  useEffect(() => {
    let stale = false;
    Promise.all([client.load(), client.targets()]).then(
      ([view, listed]) => { if (!stale) setLoaded({ kind: "ready", view, listed }); },
      () => { if (!stale) setLoaded({ kind: "error" }); },
    );
    return () => { stale = true; };
  }, [attempt]);
  const targets: readonly LimitTarget[] = (loaded.kind === "ready" && loaded.listed) || [
    ...bots.map(({ id, name }) => ({ kind: "bot" as const, id, name })),
    ...bots.flatMap(({ routines }) => routines.map(({ id, title }) => ({ kind: "routine" as const, id, name: title }))),
  ];
  const limits = new Map(loaded.kind === "ready" ? loaded.view.limits.map((limit) => [keyOf(limit), limit]) : []);
  const limited = targets.flatMap((target) => {
    const limit = limits.get(keyOf(target));
    return limit ? [{ target, limit }] : [];
  });
  return {
    loaded, limited,
    open: targets.filter((target) => !limits.has(keyOf(target))),
    reached: limited.filter(({ limit }) => limit.used >= limit.tokens).map(({ target }) => target),
    show: (view: UsageLimits) => setLoaded((now) => (now.kind === "ready" ? { ...now, view } : now)),
    retry: () => {
      setLoaded({ kind: "loading" });
      setAttempt(attempt + 1);
    },
  };
}
type LimitState = ReturnType<typeof useLimits>;

interface FormProps {
  target: LimitTarget;
  limit?: UsageLimit;
  save: (target: LimitTarget, tokens: number | null) => Promise<void>;
  onCancel: () => void;
}
function LimitForm({ target, limit, save, onCancel }: FormProps) {
  const [text, setText] = useState(limit ? typedTokens(limit.tokens) : "");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const submit = async () => {
    if (busy) return;
    const tokens = tokensIn(text);
    if (tokens === null && (text.trim() || !limit)) return setTrouble("Enter a number of tokens, such as 3M or 500k.");
    setBusy(true);
    setTrouble(undefined);
    try {
      await save(target, tokens);
    } catch (error) {
      setTrouble(troubleOf(error));
      setBusy(false);
    }
  };
  return (
    <Sheet title={`Weekly limit for ${target.name}`} confirm={busy ? "Saving…" : "Save"} disabled={busy} onSubmit={() => void submit()} onCancel={onCancel}>
      <SettingField label="Tokens each week" trouble={trouble} note={`The week starts on Monday. Local models never count.${limit ? " Leave this empty to remove the limit." : ""}`}>
        {(ids) => <input {...ids} name="tokens" placeholder="3M or 500k" autoComplete="off" autoFocus disabled={busy} value={text} onChange={(event) => setText(event.target.value)} />}
      </SettingField>
    </Sheet>
  );
}

interface LimitsProps {
  limits: LimitState;
  /** The usage of this week, once it is known. */
  calls: readonly UsageCall[] | undefined;
  week: Week | undefined;
}
function Limits({ limits, view, calls, week }: LimitsProps & { view: UsageLimits }) {
  const { limited, open, show } = limits;
  const bots = useWorld((world) => world.bots);
  const [editing, setEditing] = useState<string | null>(null);
  const close = (focus: string) => {
    setEditing(null);
    setTimeout(() => document.querySelector<HTMLElement>(`[data-limit="${CSS.escape(focus)}"], [data-action="${CSS.escape(focus)}"]`)?.focus());
  };
  const save = async (target: LimitTarget, tokens: number | null) => {
    const [first] = view.models;
    let next = await client.change({ kind: target.kind, id: target.id, tokens });
    show(next);
    // The first limit starts with a local model, so that a Bot goes on. The user sees it here and can change it.
    if (mode.kind !== "home" && tokens !== null && !view.limits.length && next.model === null && first) {
      next = await client.change({ model: first });
      show(next);
    }
    toast(tokens === null ? `Limit for ${target.name} removed` : "Weekly limit saved");
    close(tokens === null ? "add-limit" : keyOf(target));
  };
  const pickModel = (model: string | null) => void client.change({ model }).then(show, (error: unknown) => toast(troubleOf(error)));
  const models = [...new Set([...(view.model ? [view.model] : []), ...view.models])];
  const missing = view.problem ? "Start Ollama to choose a free model on this computer" : "Install an Ollama model that can use tools to go on for free";

  const names = new Map(open.filter(({ kind }) => kind === "bot").map(({ id, name }) => [id, name]));
  const used = new Map(calls && week ? (["bot", "routine"] as const).flatMap((by) => breakdown(calls, week, names, by).groups.map(({ key, tokens }) => [key, tokens] as const)) : []);
  const choices = open.map((target) => ({ target, tokens: used.get(keyOf(target)) ?? 0 })).sort((one, other) => other.tokens - one.tokens);
  const adding = open.find((target) => keyOf(target) === editing);
  const entries = choices.map(({ target, tokens }) => ({
    label: target.name,
    note: [target.kind === "routine" && "Routine", tokens > 0 && `${compactTokens(tokens)} tokens`].filter(Boolean).join(" · "),
    run: () => setEditing(keyOf(target)),
  }));
  return (
    <>
      {limited.map(({ target, limit }) => {
        const key = keyOf(target);
        const bot = target.kind === "bot" ? bots.find(({ id }) => id === target.id) : undefined;
        const isFull = limit.used >= limit.tokens;
        const progress = isFull
          ? <span className="is-trouble">{progressOf(limit)}. {view.model ? `It goes on with ${view.model}.` : "It stops until Monday."}</span>
          : progressOf(limit);
        return (
          <Fragment key={key}>
            <Row lead={bot ? <Avatar bot={bot} size="36px" still /> : <Glyph icon={target.kind === "routine" ? "clock" : "bars"} />} label={target.name} note={<>{target.kind === "routine" && "Routine. "}{progress}</>}>
              <button type="button" className="pill" data-limit={key} aria-label={`Change the limit for ${target.name}`} onClick={() => setEditing(key)}>Change</button>
            </Row>
            <Meter label={`${target.name}, tokens used this week`} part={limit.used} total={limit.tokens} kind={isFull ? "full" : limit.used / limit.tokens >= 0.8 ? "near" : undefined} />
            {editing === key && <LimitForm target={target} limit={limit} save={save} onCancel={() => close(key)} />}
          </Fragment>
        );
      })}
      <Row label="Add a limit" note="For a Bot or a routine. A reply that already runs can go a little over.">
        <button
          type="button" className="select" data-action="add-limit" aria-label="Add a limit" aria-haspopup="menu" disabled={!open.length}
          onClick={(event) => openMenu(event.currentTarget, entries, { side: "end", width: 300 })}
        >
          Choose<Icon name="chevronDown" size={13} />
        </button>
      </Row>
      {adding && <LimitForm key={editing} target={adding} save={save} onCancel={() => close("add-limit")} />}
      {mode.kind === "home" ? (
        <Row label="At the limit" note="Skydocked Home decides this"><span className="fact">{view.model ? `Continue with ${view.model}` : "Stop until the new week starts"}</span></Row>
      ) : (
        <PickRow
          label="At the limit" name="limit-model" value={view.model} onPick={pickModel}
          note={models.length ? "A model on this computer is free, but slower and less capable" : missing}
          choices={[{ value: null, label: "Stop", note: "Until the new week starts on Monday" }, ...models.map((model) => ({ value: model, label: `Use ${model}` }))]}
        />
      )}
    </>
  );
}

export function WeeklyLimits(props: LimitsProps) {
  const { loaded, retry } = props.limits;
  const reach = mode.kind === "home" ? "Limits apply on all your Home devices." : "Bots on a cloud box have no limit.";
  return (
    <Section title="Weekly limits" about={`A limit stops a Bot or routine from using too much in one week. ${reach}`}>
      {loaded.kind === "loading" ? <Loading what="your limits" /> : loaded.kind === "error" ? <LoadTrouble what="your limits" onRetry={retry} /> : <Limits {...props} view={loaded.view} />}
    </Section>
  );
}
