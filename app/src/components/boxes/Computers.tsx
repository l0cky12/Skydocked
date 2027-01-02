import { useState } from "react";
import type { Box, BoxHost } from "../../core/boxes/types";
import type { Bot } from "../../core/types";
import { toast } from "../../ui/overlay-state";
import { Avatar } from "../Avatar";
import { Buttons, Chip, Glyph, Item, Status, Sure, Tell, useVisit } from "../dialogs/setting-parts";
import { Row, Section } from "../dialogs/setting-rows";
import { Icon } from "../Icon";
import { client, type BoxesClient } from "./client";
import { Connect } from "./Connect";
import { listOf, platformOf, same, someOf, type Directory, type SelectedTarget } from "./placement";
import type { Place, Shown } from "./places";
import { changeOrTell } from "./state";
import { badgeOf, canCreate, hasFailed } from "./words";

/** agentd would refuse, so this says which Bots are in the way and leads to where they can move. */
export function InUse({ data, targets, what, then, openDefault, onCancel }: {
  data: Directory; targets: readonly SelectedTarget[]; what: string; then: string; openDefault: () => void; onCancel: () => void;
}) {
  const visit = useVisit();
  const main = targets.find((target) => same(target, data.defaultBox));
  if (main) {
    return (
      <Sure plain confirm="Change the default" onConfirm={openDefault} onCancel={onCancel}>
        {main.box} is the default computer. Choose another default before you {then}.
      </Sure>
    );
  }
  const bots = data.bots.filter(({ id }) => targets.some((target) => same(data.assigned(id), target)));
  return (
    <Sure plain confirm="Open Bot assignments" onConfirm={() => { onCancel(); visit({ page: "boxes", seek: [{ text: "Bot assignments" }] }); }} onCancel={onCancel}>
      {listOf(bots)} still {bots.length === 1 ? "works" : "work"} {what}. Choose another computer for each of them, then {then}.
    </Sure>
  );
}

function Faces({ bots }: { bots: readonly Bot[] }) {
  if (bots.length === 0) return <span className="s-faces"><Glyph icon="box" /></span>;
  const size = bots.length === 1 ? "36px" : bots.length === 2 ? "26px" : "18px";
  return (
    <span className="s-faces" aria-hidden="true">
      {bots.slice(0, bots.length > 2 ? 1 : 2).map((bot) => <Avatar key={bot.id} bot={bot} size={size} />)}
      {bots.length > 2 && <small>+{bots.length - 1}</small>}
    </span>
  );
}

const KINDS = { running: "on", starting: "ask", unhealthy: "bad", stopped: undefined } as const satisfies Record<Box["state"], unknown>;

function whoWorks(data: Directory, target: SelectedTarget, members: readonly Bot[]): string {
  const owner = data.owner(target);
  if (members.length > 0) return same(target, data.defaultBox) ? `For every Bot that follows the default, such as ${someOf(members)}` : `${someOf(members)} ${members.length > 1 ? "work" : "works"} here`;
  if (!owner) return "No Bot works here";
  const bot = data.bots.find(({ id }) => id === owner);
  return bot ? `Reserved for ${bot.name}` : "Reserved for a Bot that is archived or deleted";
}

/** What is open below or inside a computer. */
type Asked = { readonly kind: "delete" | "use" | "connect" } | { readonly kind: "screen"; readonly bot: Bot };

function Computer({ data, open, host, box }: Shown & { host: BoxHost; box: Box }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const { name, state, detail, instanceId } = box;
  const id = `${host.name}/${name}`;
  const target = { host: host.name, box: name, instanceId };
  const owner = data.owner(target);
  const isDefault = same(data.defaultBox, target);
  const members = data.members(target);
  const failed = hasFailed(box);
  const inUse = !failed && data.inUse(target);
  const answers = state === "running" || (state === "unhealthy" && !failed);
  const ownerBot = data.bots.find((bot) => bot.id === owner);
  const close = () => setAsked(null);
  const go = (place: Place) => open(place, id);
  const run = (label: string, action: (boxes: BoxesClient) => Promise<void>) => {
    setBusy(label);
    return changeOrTell(action).finally(() => setBusy(null));
  };
  const remove = () => {
    if (inUse) return setAsked({ kind: "use" });
    if (!instanceId) return toast("Update Skydocked on the server and refresh the list before deleting this computer.");
    setAsked({ kind: "delete" });
  };
  const destroy = () => {
    if (!instanceId) return;
    close();
    void run("Deleting", async (boxes) => {
      await boxes.destroy(host.name, name, instanceId);
      toast(`${name} deleted`);
    });
  };
  const note = (
    <>
      {data.placeOf(host.name)}, {platformOf(host) === "docker" ? "container" : "virtual machine"}<br />
      {whoWorks(data, target, members)}
      {detail && <><br /><span className={failed && !box.conflict ? "is-trouble" : undefined} data-detail={name}>{detail}</span></>}
    </>
  );
  const side = state === "stopped" ? (
    <button type="button" className="pill" data-start={name} aria-label={`Start ${name}`} disabled={busy !== null} onClick={() => void run("Starting", (boxes) => boxes.start(host.name, name))}>Start</button>
  ) : answers && (
    <button type="button" className="pill" data-connect={name} aria-label={`Connect to ${name}`} disabled={data.inHome || busy !== null} onClick={() => setAsked({ kind: "connect" })}>Connect</button>
  );
  const fileNote = !owner ? "Shares files and installed software here. Has its own screen and browser sign-ins."
    : members.length > 1 ? `${someOf(members)} can reach the files here` : "Nobody else can reach its files";
  return (
    <>
      <Item
        id={id} label={<>{name}{(isDefault || owner) && <Chip>{isDefault ? "Default" : "Private"}</Chip>}</>} note={note} lead={<Faces bots={members} />} side={side}
        right={<Status kind={busy ? "ask" : box.conflict ? "bad" : KINDS[state]}><span data-box={name} data-state={state} role="status">{busy ?? badgeOf(box)}</span></Status>}
      >
        {members.map((bot) => (
          <Row key={bot.id} label={bot.name} note={fileNote} lead={<Avatar bot={bot} size="36px" />}>
            <button type="button" className="pill" data-screen={bot.id} aria-label={`Open ${bot.name}’s screen`} disabled={data.inHome || state !== "running"} onClick={() => setAsked({ kind: "screen", bot })}>Screen</button>
            <button type="button" className="pill" data-way={`bot:${bot.id}`} aria-label={`Move ${bot.name}`} onClick={() => go({ kind: "bot", id: bot.id })}>Move</button>
          </Row>
        ))}
        {asked?.kind === "use" ? (
          <InUse data={data} targets={[target]} what="here" then={isDefault ? "delete it" : `delete ${name}`} openDefault={() => go({ kind: "default", target: null })} onCancel={close} />
        ) : asked?.kind === "delete" ? (
          <Sure confirm="Delete" onConfirm={destroy} onCancel={close}>
            Delete {name}? This deletes the computer on {data.placeOf(host.name)} with its files, its conversations and its sign-ins. You cannot undo it.
          </Sure>
        ) : (
          <Buttons end>
            <button type="button" className="pill" data-delete={name} aria-label={`Delete ${name}`} disabled={busy !== null || (box.conflict && !inUse)} onClick={remove}>Delete</button>
            {answers && <button type="button" className="pill" data-stop={name} aria-label={`Stop ${name}`} disabled={busy !== null} onClick={() => void run("Stopping", (boxes) => boxes.stop(host.name, name))}>Stop</button>}
            {isDefault ? <button type="button" className="pill" data-way="default" onClick={() => go({ kind: "default", target: null })}>Stop using as default</button>
              : !owner && !failed && <button type="button" className="pill" data-default={name} data-way={`default:${id}`} aria-label={`Set ${name} as default`} onClick={() => go({ kind: "default", target })}>Set as default</button>}
            {!owner ? <button type="button" className="pill" data-assign={name} data-way={`assign:${id}`} aria-label={`Assign a Bot to ${name}`} disabled={failed} onClick={() => go({ kind: "assign", target })}>Assign a Bot</button>
              : ownerBot && !failed && !members.includes(ownerBot) && (
                <button type="button" className="pill" data-assign={name} data-way={`bot:${ownerBot.id}`} onClick={() => go({ kind: "bot", id: ownerBot.id, onto: target })}>Move {ownerBot.name} back here</button>
              )}
          </Buttons>
        )}
      </Item>
      {asked?.kind === "connect" && (
        <Connect key="box" title={`Connect to ${name}`} name={name} load={() => client.connect(host.name, name)} onClose={close}
          phones="To use this computer from your iPhone, type these in the Skydocked app. They work while this PC is off." />
      )}
      {asked?.kind === "screen" && <Connect key={asked.bot.id} title={`${asked.bot.name}’s screen`} name={name} load={() => client.screen(asked.bot.id)} onClose={close} />}
    </>
  );
}

const ABOUT = "A box is a computer for your Bots, with its own desktop, files and browser. Your own PC stays out of their way. This page updates by itself when a computer connects. To use an old laptop or a server, add it as a host below.";

function Empty({ data, open }: Shown) {
  const addHost = <button type="button" className="pill" data-way="host" onClick={() => open({ kind: "host" })}>Add host</button>;
  if (data.hosts.some(canCreate)) {
    return (
      <Tell side={<button type="button" className="pill" data-action="new-computer" data-way="new" onClick={() => open({ kind: "new" })}>Create computer</button>}>
        No computers yet. Create the first one and Skydocked sets it up for you.
      </Tell>
    );
  }
  if (data.hosts.length > 0) return <Tell side={addHost}>No computers yet, and none of your hosts can create one now. Check them below, or add a host.</Tell>;
  return <Tell side={addHost}>No computers yet. Your Bots work directly on {data.here}. To give them a computer of their own, attach a platform or add a host first.</Tell>;
}

/** The boxes in the cloud, which are in lists of their own. */
function CloudLists({ byoCloud, account }: { byoCloud: boolean; account: boolean }) {
  const visit = useVisit();
  const byo = <button type="button" className="s-link" onClick={() => visit({ page: "boxes", seek: [{ text: "BYO Cloud" }] })}>BYO Cloud</button>;
  const cloud = <button type="button" className="s-link" onClick={() => visit({ page: "account", seek: [{ text: "Skydocked Cloud" }] })}>Skydocked Cloud</button>;
  if (!byoCloud && !account) return null;
  return (
    <p className="s-about is-after">
      Boxes in the cloud have lists of their own: {byoCloud && <>{byo} below</>}{byoCloud && account && ", and "}{account && <>{cloud} in Account</>}.
    </p>
  );
}

export function Computers({ data, open, byoCloud }: Shown & { byoCloud: boolean }) {
  const computers = data.hosts.flatMap((host) => host.boxes.map((box) => ({ host, box })));
  const any = computers.length > 0;
  return (
    <Section title="Computers" about={ABOUT} side={any && (
      <button type="button" className="pill" data-action="new-computer" data-way="new" onClick={() => open({ kind: "new" })}><Icon name="plus" />Create computer</button>
    )}>
      {data.inHome && any && <Tell>Connect and Screen need a desktop link on the computer that runs Skydocked. Home cannot forward those links to this device.</Tell>}
      {any ? (
        <>
          <div className="s-items">
            {computers.map(({ host, box }) => <Computer key={`${host.name}/${box.name}`} data={data} open={open} host={host} box={box} />)}
          </div>
          <CloudLists byoCloud={byoCloud} account={!data.inHome} />
        </>
      ) : <Empty data={data} open={open} />}
    </Section>
  );
}
