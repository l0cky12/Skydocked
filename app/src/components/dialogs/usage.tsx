import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { sampleUsage } from "../../core/sample-usage";
import { breakdown, providerName, summarizeGroups, usageWeek, type Grouping, type UsageCall, type UsageGroup, type Week } from "../../core/usage";
import { colorSlots, wholeShares } from "../../core/usage-chart";
import { agentdCall } from "../../native/agentd-call";
import { isSimulated, selectClient, shell } from "../../native/bridge";
import { showsSample } from "../../ui/params";
import { useWorld } from "../../ui/session";
import { Avatar } from "../Avatar";
import { Icon } from "../Icon";
import { LoadTrouble } from "./load-trouble";
import { Loading, None, Page, useVisit } from "./setting-parts";
import { PickButton, Section, type Choice } from "./setting-rows";
import { useLimits, WeeklyLimits, type ReachedLimit } from "./usage-limits";
import "./usage.css";

const GROUPINGS: readonly (Choice<Grouping> & { readonly column: string })[] = [
  { value: "bot", label: "By Bot", column: "Bot" },
  { value: "source", label: "By source", column: "Source" },
  { value: "routine", label: "By routine", column: "Routine" },
  { value: "provider", label: "By provider", column: "Provider" },
  { value: "model", label: "By model", column: "Model" },
];
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const date = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric" });
const longDay = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? "token" : "tokens"}`;
const sum = (numbers: readonly number[]) => numbers.reduce((one, other) => one + other, 0);

const GRAY = "var(--usage-0)";
type Series = UsageGroup & { readonly color: string };

const STEPS: Readonly<Record<string, (at: number, last: number) => number>> = {
  ArrowLeft: (at) => at - 1,
  ArrowRight: (at) => at + 1,
  Home: () => 0,
  End: (_, last) => last,
};
function moveDay(event: KeyboardEvent<HTMLElement>) {
  const days = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")];
  const step = STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  days[Math.min(Math.max(step(days.findIndex((day) => day === event.target), days.length - 1), 0), days.length - 1)]?.focus();
}

interface ChartProps {
  week: Week;
  daily: readonly number[];
  groups: readonly Series[];
  day: number | null;
  onPick: (day: number | null) => void;
}
function DailyChart({ week, daily, groups, day, onPick }: ChartProps) {
  const top = Math.max(1, ...daily);
  const gray = groups.filter(({ color }) => color === GRAY);
  const colored = groups.filter(({ color }) => color !== GRAY).sort((one, other) => one.tokens - other.tokens);
  return (
    <div className="s-chart" role="group" aria-label="Tokens each day. Choose a day to see its numbers." onKeyDown={moveDay}>
      {week.days.map((each, index) => {
        const isAhead = index > week.today;
        const used = count(daily[index] ?? 0);
        const parts = [{ key: "gray", color: GRAY, tokens: sum(gray.map((group) => group.daily[index] ?? 0)) },
          ...colored.map((group) => ({ key: group.key, color: group.color, tokens: group.daily[index] ?? 0 }))];
        return (
          <button
            type="button" className="s-col" key={index} disabled={isAhead} aria-pressed={day === index} title={isAhead ? "Still to come" : used}
            aria-label={`${shortDay.format(each)} ${date.format(each)}, ${isAhead ? "still to come" : used}`} onClick={() => onPick(day === index ? null : index)}
          >
            <span className="s-stack" style={{ height: `${((daily[index] ?? 0) / top) * 100}%` }}>
              {parts.map(({ key, color, tokens }) => tokens > 0 && <i key={key} style={{ flex: tokens, background: color }} />)}
            </span>
            <small>{shortDay.format(each)}</small>
          </button>
        );
      })}
    </div>
  );
}

const REFRESH_MS = 60_000;

type Snapshot = { calls: UsageCall[]; bots?: { id: string; name: string }[] };

function UsageWeek({ calls, week, bots, reached }: Snapshot & { week: Week; reached: readonly ReachedLimit[] }) {
  const roster = useWorld((world) => world.bots);
  const visit = useVisit();
  const labels = bots ?? roster;
  const [by, setBy] = useState<Grouping>("bot");
  const [filter, setFilter] = useState<string | null>();
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const day = picked !== null && picked <= week.today ? picked : null;
  const select = (group: Grouping) => {
    setExpanded(false);
    setBy(group);
  };
  /** The button that was pressed goes away, so the focus moves to the grouping. */
  const toGrouping = () => bar.current?.querySelector("button")?.focus();
  const filterTo = (provider: string | null | undefined, group = by) => {
    select(group);
    setFilter(provider);
    toGrouping();
  };
  const { total, daily, groups, estimated, missing } = useMemo(
    () => breakdown(calls, week, new Map(labels.map(({ id, name }) => [id, name])), by, filter), [calls, week, labels, by, filter],
  );
  const slots = useMemo(() => colorSlots(groups), [groups]);
  const colorOf = (key: string) => `var(--usage-${slots.get(key) ?? 0})`;
  const rows = expanded ? groups : summarizeGroups(groups);
  const valueOf = (group: UsageGroup) => (day === null ? group.tokens : group.daily[day] ?? 0);
  const shares = wholeShares(rows.map(valueOf));
  const shown = day === null ? total : daily[day] ?? 0;
  const grouping = GROUPINGS.find(({ value }) => value === by);
  const faceOf = (key: string) => (by === "bot" ? roster.find(({ id }) => key === `bot:${id}`) : undefined);
  const firstReached = reached[0];

  const scope = isSimulated ? "Demo data." : "Counts chats, rooms and routines. Screen questions, Computer Use and dictation cleanup are not in it.";
  const untold = missing > 0 && ` ${missing.toLocaleString()} ${missing === 1 ? "call has" : "calls have"} no token count, so the real total is a little higher.`;
  const about = <p className="s-about is-after">{scope}{estimated && " Includes estimates."}{untold}</p>;
  if (total === 0 && filter === undefined) {
    return <><None>{missing ? "No token counts available." : "No tokens recorded this week."}</None>{missing > 0 && about}</>;
  }
  return (
    <>
      <p className="s-total" role="status"><b>{shown.toLocaleString()}</b> {shown === 1 ? "token" : "tokens"}{day !== null && week.days[day] && ` on ${longDay.format(week.days[day])}`}</p>
      <div className="s-bar s-usage-bar" ref={bar}>
        <PickButton label="Group by" name="usage" choices={GROUPINGS} value={by} onPick={select} />
        {filter !== undefined && (
          <button type="button" className="pill" data-action="clear-provider" aria-label={`Clear the provider filter ${providerName(filter)}`} onClick={() => filterTo(undefined)}>
            <Icon name="close" size={15} />Clear: {providerName(filter)}
          </button>
        )}
        {day !== null ? (
          <button type="button" className="pill is-whole" onClick={() => { setPicked(null); toGrouping(); }}>Show the whole week</button>
        ) : firstReached && (
          <button type="button" className="s-link is-trouble" onClick={() => visit({ page: "usage", seek: [{ text: "Weekly limits" }] })}>
            {reached.length === 1 ? `${firstReached.name} reached its limit` : `${reached.length} limits reached`}
          </button>
        )}
      </div>
      <DailyChart week={week} daily={daily} groups={groups.map((group) => ({ ...group, color: colorOf(group.key) }))} day={day} onPick={setPicked} />
      <table className="s-split">
        <caption className="sr">Tokens {grouping?.label.replace("By", "by")}</caption>
        <thead><tr><th scope="col">{grouping?.column}</th><th scope="col">Tokens</th><th scope="col">Share</th></tr></thead>
        <tbody>
          {rows.map((group, index) => {
            const face = faceOf(group.key);
            return (
              <tr key={group.key}>
                <th scope="row">
                  <span className="s-entity">
                    <i className="s-key" style={{ background: colorOf(group.key) }} />
                    {face && <Avatar bot={face} size="22px" still />}
                    {by === "provider" && group.key !== "other" ? (
                      <button type="button" className="s-link" aria-label={`Show the models of ${group.name}`} onClick={() => filterTo(group.provider, "model")}>{group.name}</button>
                    ) : <bdi>{group.name}</bdi>}
                  </span>
                </th>
                <td>{valueOf(group).toLocaleString()}</td>
                <td>{shares[index]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {groups.length > 9 && (
        <div className="s-under">
          <button type="button" className="pill" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${groups.length.toLocaleString()}`}</button>
        </div>
      )}
      {groups.filter(({ key }) => !slots.get(key)).length > 1 && <p className="s-about is-after">In the chart, gray is the sum of all rows with a gray mark.</p>}
      {about}
    </>
  );
}

const loadUsage = selectClient<(week: Week) => Promise<Snapshot>>(
  ({ start, end }) => shell.weeklyUsage(start, end),
  () => async (week) => ({ calls: showsSample ? sampleUsage(week) : [] }),
  () => async ({ start, end }) => {
    const api = agentdCall("/v1");
    const [{ calls }, { agents }] = await Promise.all([
      api<Snapshot>("GET", "/usage?" + new URLSearchParams({ start, end })),
      api<{ agents: { id: string; name: string }[] }>("GET", "/agents"),
    ]);
    return { calls, bots: agents };
  },
);

export function Usage() {
  const limits = useLimits();
  const [data, setData] = useState<(Snapshot & { week: Week }) | "error">();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stale = false;
    const load = () => {
      if (document.hidden) return;
      const week = usageWeek(new Date());
      loadUsage(week).then(
        (snapshot) => { if (!stale) setData({ ...snapshot, week }); },
        () => { if (!stale) setData((shown) => (shown === undefined ? "error" : shown)); },
      );
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      stale = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [attempt]);
  const again = () => {
    setData(undefined);
    setAttempt(attempt + 1);
  };
  const loaded = data === "error" ? undefined : data;
  const { days } = loaded?.week ?? usageWeek(new Date());
  return (
    <Page title="Usage">
      <Section title="This week" about={`${date.format(days[0])} to ${date.format(days[6])}, in your local time`}>
        {data === undefined ? <Loading what="your usage" /> : data === "error" ? <LoadTrouble what="your usage" onRetry={again} /> : <UsageWeek {...data} reached={limits.reached} />}
      </Section>
      <WeeklyLimits limits={limits} calls={loaded?.calls} week={loaded?.week} />
    </Page>
  );
}
