import { useState } from "react";
import type { Target } from "../../core/boxes/types";
import type { Bot } from "../../core/types";
import { toast } from "../../ui/overlay-state";
import { Avatar } from "../Avatar";
import { BigChoices, Buttons, None, Status, Tell, useVisit, Way } from "../dialogs/setting-parts";
import { Fact, PickRow, Section } from "../dialogs/setting-rows";
import { Confirm, Stage } from "./forms";
import { listOf, same, type Directory, type SelectedTarget } from "./placement";
import type { Below, Shown } from "./places";
import { change } from "./state";

const OWN_SCREENS = "Each Bot has its own screen and browser sign-ins.";

const ReviewAgain = () => <Tell kind="warn">Skydocked can’t verify this computer. Go back and select it again. If the problem continues, update Skydocked on the server.</Tell>;

const nameOf = (data: Directory, target: Target | null) => target ? target.box : data.directly;

function whereOf(data: Directory, bot: Bot): string {
  const assigned = data.assigned(bot.id);
  if (assigned) return data.labelOf(assigned);
  return data.defaultBox ? `Follows the default, ${data.defaultBox.box}` : `Works directly on ${data.here}`;
}

export function Assignments({ data, open }: Shown) {
  return (
    <Section title="Bot assignments" about={data.bots.length > 0 && "Choose a Bot to change where it works."}>
      <Way to="default" label="Default computer" note="For every Bot without a computer of its own" onOpen={() => open({ kind: "default" })} right={<span className="fact">{nameOf(data, data.defaultBox)}</span>} />
      {data.bots.map((bot) => {
        const assigned = data.assigned(bot.id);
        return (
          <Way key={bot.id} to={`bot:${bot.id}`} label={bot.name} note={whereOf(data, bot)} lead={<Avatar bot={bot} size="36px" />} data={{ "data-bot": bot.id }}
            right={<Status>{!assigned ? "Default" : data.owner(assigned) ? "Private" : "Shared"}</Status>} onOpen={() => open({ kind: "bot", id: bot.id })} />
        );
      })}
      {data.bots.length === 0 && <None>Create a Bot to assign it to a computer.</None>}
    </Section>
  );
}

const sharing = (bot: Bot, peers: readonly Bot[]) =>
  peers.length ? `${bot.name} shares files and installed software with ${listOf(peers)}. ${OWN_SCREENS}` : "No other Bot uses this computer yet.";

function ReviewAssignment({ data, bot, target, back, leave }: { data: Directory; bot: Bot; target: SelectedTarget | null; back: () => void; leave: () => void }) {
  const reviewed = data.review(target);
  const now = data.current(bot.id);
  const next = target ?? data.defaultBox;
  const owner = target ? data.owner(target) : undefined;
  const moves = !same(now, next);
  const reserved = data.reserved(bot.id);
  const save = async () => {
    if (reviewed === undefined) return;
    await change((boxes) => boxes.assign(bot.id, reviewed));
    toast(`${bot.name} now works ${next ? `on ${next.box}` : `directly on ${data.here}`}`);
  };
  return (
    <Stage title={moves ? "Change computer?" : "Change assignment?"}>
      {reviewed === undefined && <ReviewAgain />}
      <Fact label="Computer now" value={now ? data.labelOf(now) : data.directly} />
      <Fact label="New computer" value={next ? data.labelOf(next) : data.directly} />
      <Fact label="Assignment" value={!target ? "Follows the default" : owner ? "Private computer" : "Stays on this computer"} />
      <p className="s-about">
        {next && `${owner ? `Only ${bot.name} can use ${next.box}.` : sharing(bot, data.members(next).filter(({ id }) => id !== bot.id))} `}
        {moves && `${bot.name} keeps its conversations. Files and browser sign-ins stay on ${now ? now.box : data.here}. `}
        {reserved && !owner && `${reserved.box} stays reserved for ${bot.name}.`}
      </p>
      <Confirm back={back} confirm="Save assignment" busyLabel="Saving…" disabled={reviewed === undefined || (!!owner && owner !== bot.id)} act={save} done={leave} />
    </Stage>
  );
}

type Use = "default" | "shared" | "private";

export function BotPage({ data, open, leave, bot, onto }: Below & { bot: Bot; onto?: SelectedTarget | undefined }) {
  const visit = useVisit();
  const assigned = data.assigned(bot.id);
  const now = data.current(bot.id);
  const reserved = data.reserved(bot.id);
  const isPrivate = !!reserved && same(reserved, assigned);
  const [use, setUse] = useState<Use>(() => onto ? (same(onto, reserved) ? "private" : "shared") : !assigned ? "default" : isPrivate ? "private" : "shared");
  const [privateTarget, setPrivateTarget] = useState(() => onto && same(onto, reserved) ? onto : reserved && data.select(reserved));
  const [shared, setShared] = useState(() => onto ?? data.shared.find((item) => assigned && !isPrivate ? same(item, assigned) : same(item, now)) ?? data.shared[0]);
  const [reviewing, setReviewing] = useState(!!onto);
  const create = use === "private" && !reserved;
  const target = use === "default" ? null : use === "private" ? privateTarget : shared;
  const stale = !!target && (!data.review(target) || (use === "private" ? !same(target, reserved) : !!data.owner(target)));
  const unchanged = target !== undefined && same(target, assigned) && !create;
  const next = target ?? data.defaultBox;

  if (reviewing && target !== undefined) return <ReviewAssignment data={data} bot={bot} target={target} back={() => setReviewing(false)} leave={leave} />;

  const pick = (value: Use) => {
    if (value === "private") setPrivateTarget(reserved && data.select(reserved));
    setUse(value);
  };
  const isMissing = !!reserved && !data.hosts.some(({ name, boxes }) => name === reserved.host && boxes.some((box) => box.name === reserved.box));
  const effect = create ? "Skydocked creates a new computer. Files and browser sign-ins stay where they are now."
    : !next ? `${bot.name} uses the files and programs on ${data.here}.`
    : use === "private" ? `Only ${bot.name} can use this computer.`
    : sharing(bot, data.members(next).filter(({ id }) => id !== bot.id));
  const choices = data.shared.map((item) => ({ value: data.labelOf(item), label: data.labelOf(item) }));
  return (
    <Section title="Where it works" about={now ? `Works on ${data.labelOf(now)}` : `Works directly on ${data.here}`}>
      {use === "private" && isMissing && reserved && (
        <Tell kind="warn" side={<button type="button" className="pill" data-action="review-reservation" onClick={() => { leave(); visit({ page: "boxes", seek: [{ text: "Hosts" }] }); }}>View hosts</button>}>
          {bot.name} already has a private computer, named {reserved.box}, on a host that is not connected. Add that host again before you create another one.
        </Tell>
      )}
      <BigChoices<Use> label="Where it works" name="use" value={use} onPick={pick} choices={[
        { value: "default", label: "Use the default computer", note: data.defaultBox ? `${data.defaultBox.box} now. Follows your default when you change it.` : `Directly on ${data.here}, until you choose a default computer.` },
        { value: "shared", label: "Use an existing computer", note: "Stays there, also when the default changes." },
        {
          value: "private", label: isPrivate ? "Keep private computer" : reserved ? "Use reserved computer" : "Create a private computer",
          note: reserved ? `${data.labelOf(reserved)}. Only ${bot.name} can use it.` : `Only ${bot.name} can use it.`,
        },
      ]} />
      {use === "shared" && (data.shared.length ? (
        <PickRow label="Computer" name="computer" value={shared && !stale ? data.labelOf(shared) : ""} onPick={(label) => setShared(data.shared.find((item) => data.labelOf(item) === label))}
          choices={shared && !stale ? choices : [{ value: "", label: "Choose a computer" }, ...choices]} />
      ) : (
        <Tell side={<button type="button" className="pill" data-way="new" onClick={() => open({ kind: "new" })}>Create computer</button>}>You have no shared computer yet.</Tell>
      ))}
      {stale && !(isMissing && use === "private") && <ReviewAgain />}
      {(create || target !== undefined) && (
        <p className="s-about">{effect}{reserved && use !== "private" && ` ${reserved.box} stays reserved for ${bot.name}.`}</p>
      )}
      {!unchanged && (
        <Buttons end>
          <button type="button" className="pill" onClick={leave}>Cancel</button>
          {create ? <button type="button" className="pill is-solid" data-way="new" onClick={() => open({ kind: "new", bot: bot.id })}>Set up computer</button>
            : <button type="button" className="pill is-solid" disabled={target === undefined || stale} onClick={() => setReviewing(true)}>Review change</button>}
        </Buttons>
      )}
    </Section>
  );
}

/** `first` is the computer that the page suggests. Null suggests to have no default. */
export function DefaultPage({ data, leave, first }: Below & { first: SelectedTarget | null | undefined }) {
  const now = data.defaultBox && data.select(data.defaultBox);
  const [target, setTarget] = useState(first === undefined ? now : first);
  const reviewed = data.review(target);
  const unchanged = same(target, now);
  const isStale = !unchanged && (reviewed === undefined || (!!target && !data.shared.some((item) => same(item, target))));
  const followers = data.bots.filter((bot) => !data.assigned(bot.id));
  const peers = target ? data.members(target).filter((bot) => data.assigned(bot.id)) : [];
  const offered = [...data.shared, ...[now, target].flatMap((item) => item && !data.shared.some((other) => same(other, item)) ? [item] : [])]
    .filter((item, index, all) => all.findIndex((other) => same(other, item)) === index);
  const save = async () => {
    if (reviewed === undefined) return;
    await change((boxes) => boxes.setDefault(reviewed));
    toast(target ? `${target.box} is the default computer now` : `Bots that follow the default work directly on ${data.here} now`);
  };
  const who = followers.length ? ` Now that is ${listOf(followers)}.` : "";
  return (
    <Section title="Default computer">
      <PickRow label="Computer" name="default-computer" value={target ? data.labelOf(target) : ""} onPick={(label) => setTarget(offered.find((item) => data.labelOf(item) === label) ?? null)}
        choices={[{ value: "", label: data.directly }, ...offered.map((item) => ({ value: data.labelOf(item), label: data.labelOf(item) }))]} />
      {isStale && <ReviewAgain />}
      <p className="s-about">
        {target ? `Bots that follow the default work on ${target.box}.${who} They share files and installed software there${peers.length ? ` with ${listOf(peers)}` : ""}. ${OWN_SCREENS}`
          : `Bots that follow the default work directly on ${data.here}, with its files and programs.${who}`}
        {" "}Files stay where they are now. Bots with a computer of their own do not move.
      </p>
      <Confirm back={leave} backLabel="Cancel" confirm={target || unchanged ? "Change default" : "Stop using a default"} busyLabel="Changing…" disabled={unchanged || isStale} act={save} done={leave} />
    </Section>
  );
}

export function AssignPage({ data, open, target }: Below & { target: SelectedTarget }) {
  const nowAt = (bot: Bot) => {
    const assigned = data.assigned(bot.id);
    if (assigned) return `Now on ${assigned.box}`;
    return data.defaultBox ? `Now on ${data.defaultBox.box}, the default` : `Now directly on ${data.here}`;
  };
  const isStale = !data.review(target);
  const bots = data.bots.filter(({ id }) => !same(data.assigned(id), target));
  return (
    <Section title={`Assign a Bot to ${target.box}`} about="Choose a Bot. You can check the change before it is saved.">
      {isStale && <ReviewAgain />}
      {bots.map((bot) => (
        <Way key={bot.id} to={`bot:${bot.id}`} label={bot.name} note={nowAt(bot)} lead={<Avatar bot={bot} size="36px" />} disabled={isStale} data={{ "data-bot": bot.id }}
          onOpen={() => open({ kind: "bot", id: bot.id, onto: target })} />
      ))}
      {bots.length === 0 && <None>{data.bots.length ? `Every Bot already works on ${target.box}.` : "Create a Bot to assign it to a computer."}</None>}
    </Section>
  );
}
