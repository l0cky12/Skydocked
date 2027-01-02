import { useState } from "react";
import { hasUpdate, matchesPack, packChange, packEntries, packUpdate, type PackChange, type PackEntry } from "../../core/skills/packs";
import { troubleOf } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { market, useMarket, useSkills } from "../../ui/skills";
import { Buttons, Chip, Item, Log, None, Status, Sure, Tell } from "../dialogs/setting-parts";
import { Fact, Row, Section } from "../dialogs/setting-rows";
import { useGitHub } from "./Catalog";
import { focusItem, SkillText, useReading } from "./reading";

const FIRST_SKILLS = 5;
export const packItem = (repository: string, id: string) => `pack:${repository}/${id}`;

const counted = (count: number) => `${count} ${count === 1 ? "skill" : "skills"}`;
const inWords = new Intl.ListFormat("en");

/** What the update does, such as "It changes 2 skills, adds 1 and removes Fax cover." */
function updateNote(entry: PackEntry): string {
  const { added, changed, removed } = packUpdate(entry);
  const steps = [
    ...(changed.length > 0 ? [`changes ${counted(changed.length)}`] : []),
    ...(added.length > 0 ? [`adds ${changed.length > 0 ? added.length : counted(added.length)}`] : []),
    ...(removed.length > 0 ? [`removes ${inWords.format(removed.map(({ name }) => name))}`] : []),
  ];
  return steps.length > 0 ? `It ${inWords.format(steps)}. ` : "";
}

/** A declined update stays away until the page opens again or the user asks for it. */
function usePackState(entry: PackEntry) {
  const [declined, setDeclined] = useState<string | null>(null);
  const { version } = entry.pack;
  return {
    isReady: hasUpdate(entry) && declined !== version,
    isDeclined: hasUpdate(entry) && declined === version,
    decline: () => setDeclined(version),
    review: () => setDeclined(null),
  };
}

function PackBody({ entry, state }: { entry: PackEntry; state: ReturnType<typeof usePackState> }) {
  const { repository, download, offline } = entry;
  const saved = useSkills().list?.skills ?? [];
  const { shown, read, hide } = useReading();
  const [expanded, setExpanded] = useState(false);
  const [asks, setAsks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);

  const pack = state.isReady ? entry.pack : download?.pack ?? entry.pack;
  const skills = download && (offline || state.isDeclined) ? pack.skills.filter(({ id }) => download.skills.includes(id)) : pack.skills;
  const { added, changed } = packUpdate(entry);
  const decision = packChange(entry, { skills: entry.pack.skills.map(({ id }) => id), bots: null }, state.isReady);
  const isLimited = !!download && (download.bots !== null || download.skills.length !== download.pack.skills.length);

  const item = packItem(repository, pack.id);
  const apply = async (request: PackChange) => {
    setBusy(true);
    setTrouble(null);
    try {
      await market.change(request);
      hide();
      toast(request.kind === "remove" ? `Uninstalled ${pack.name}` : `${pack.name} connected for all Bots`);
    } catch (error) {
      setTrouble(troubleOf(error));
    }
    setAsks(false);
    setBusy(false);
    focusItem(item);
  };
  const decline = () => {
    state.decline();
    hide();
    toast(`${pack.name} stays as it is`);
    focusItem(item);
  };
  const review = () => {
    state.review();
    focusItem(item);
  };
  const connect = () => decision && void apply(decision);

  return (
    <div className="skill-pack" aria-busy={busy}>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {state.isReady && (
        <div className="skill-update">
          <Tell>
            An update is ready. {updateNote(entry)}Bots keep using the installed copy until you approve.
            {isLimited && " Approving connects the whole pack for all Bots."}
          </Tell>
          <Buttons end>
            <button type="button" className="pill" disabled={busy} onClick={decline}>Decline update</button>
            <button type="button" className="pill" disabled={busy || !decision} onClick={connect}>Approve update</button>
          </Buttons>
        </div>
      )}
      <p className="s-about">
        {!download ? "Connecting makes every skill in this pack available to all Bots." : isLimited ? "This pack has limited access." : "Connected for all Bots."}
        {" Skills use the permissions of the tools they call."}
        {offline && " The catalog is unavailable. You can still read or uninstall the downloaded skills."}
      </p>
      {(expanded ? skills : skills.slice(0, FIRST_SKILLS)).map(({ id, name, description }) => {
        const isShown = shown?.id === id;
        const slug = `${pack.id}-${id}`;
        const isShadowed = saved.some((skill) => skill.slug === slug && !skill.provider);
        const mark = !state.isReady ? null : added.some((skill) => skill.id === id) ? "New" : changed.some((skill) => skill.id === id) ? "Changed" : null;
        const load = () => market.preview({ repository, packId: pack.id, version: pack.version, skillId: id }).then(({ source }) => [{ name: "SKILL.md", text: source }]);
        return (
          <div key={id} data-pack-skill={id}>
            <Row label={<>{name}{mark && <Chip>{mark}</Chip>}</>} note={isShadowed ? `Your personal ${slug} skill takes priority.` : description}>
              <button type="button" className="pill" aria-expanded={isShown} aria-label={`${isShown ? "Hide" : "Read skill"}: ${name}`} onClick={() => (isShown ? hide() : read(id, load))}>
                {isShown ? "Hide" : "Read skill"}
              </button>
            </Row>
            {isShown && <SkillText shown={shown} />}
          </div>
        );
      })}
      {skills.length > FIRST_SKILLS && (
        <button type="button" className="s-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : `Show ${skills.length - FIRST_SKILLS} more`}
        </button>
      )}
      <Log title="Developer information">
        <Fact label="Developer" value={pack.author} />
        <Fact label="Catalog" value={repository} />
        {pack.category && <Fact label="Category" value={pack.category} />}
        {pack.source && <Fact label="Source" value={pack.source} />}
      </Log>
      {asks && download ? (
        <Sure confirm="Uninstall" busy={busy} onCancel={() => setAsks(false)}
          onConfirm={() => void apply({ kind: "remove", repository, packId: pack.id, previous: download.revision })}>
          Uninstall {pack.name}? This removes the pack for all Bots. Your own skills stay.
        </Sure>
      ) : (
        <Buttons end>
          {download && <button type="button" className="pill" disabled={busy} onClick={() => setAsks(true)}>Uninstall</button>}
          {state.isDeclined && <button type="button" className="pill" disabled={busy} onClick={review}>Review update</button>}
          {!hasUpdate(entry) && decision && <button type="button" className="pill is-solid" disabled={busy} onClick={connect}>{busy ? "Saving…" : "Connect"}</button>}
        </Buttons>
      )}
    </div>
  );
}

function PackRow({ entry }: { entry: PackEntry }) {
  const state = usePackState(entry);
  const { repository, pack, download } = entry;
  return (
    <Item
      id={packItem(repository, pack.id)} icon="folderPlus" label={pack.name} note={pack.description}
      right={<Status kind={state.isReady ? "ask" : download ? "on" : undefined}>{state.isReady ? "Update ready" : download ? "Connected" : "Not connected"}</Status>}
    >
      <PackBody entry={entry} state={state} />
    </Item>
  );
}

function Catalog() {
  const { loading, market: { problems }, trouble } = useMarket();
  const github = useGitHub();
  const hasFailed = !loading && (trouble !== null || problems.length > 0);
  const refresh = async () => {
    await market.refresh();
    const now = market.get();
    if (!now.loading && !now.trouble && now.market.problems.length === 0) toast("The catalog is up to date");
  };
  const note = loading ? "Checking catalogs…" : hasFailed ? (
    <span className="is-trouble" role="alert">
      {trouble} {problems.map(({ repository, message }) => `${repository} could not be read. ${message}`).join(" ")}
    </span>
  ) : github?.isConnected ? "Packs come from GitHub." : "Packs come from GitHub. With limited access, you see only public packs.";
  return (
    <Row label="Catalog" note={note}>
      {github && <button type="button" className="pill" onClick={github.open}>{github.isConnected ? "Manage GitHub" : "Connect GitHub"}</button>}
      {/* A disabled button would drop the focus. */}
      <button type="button" className="pill" aria-label={hasFailed ? "Retry the catalog" : "Refresh the catalog"} aria-disabled={loading} onClick={() => !loading && void refresh()}>
        {hasFailed ? "Retry" : "Refresh"}
      </button>
    </Row>
  );
}

export function PackList({ query }: { query: string }) {
  const { market: data } = useMarket();
  const packs = packEntries(data).filter((entry) => matchesPack(query, entry));
  return (
    <Section title="Skill packs">
      {packs.map((entry) => <PackRow key={packItem(entry.repository, entry.pack.id)} entry={entry} />)}
      {query && packs.length === 0 && <None>No matching packs</None>}
      <Catalog />
    </Section>
  );
}
