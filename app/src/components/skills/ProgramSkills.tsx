import { useEffect, useState } from "react";
import { CATEGORIES, commonBots, whoCan } from "../../core/skills/access";
import { matchesCatalog } from "../../core/skills/packs";
import type { AccessChange, Category, PulledSkill, PulledSkills, SkillSummary } from "../../core/skills/types";
import { useWorld } from "../../ui/session";
import { pulledSkills, usePulledSkills, useSkills } from "../../ui/skills";
import { Finder, Item, Loading, None, Status, Tell } from "../dialogs/setting-parts";
import { PickRow, Row, Section, SwitchRow } from "../dialogs/setting-rows";
import { BotPicker } from "./BotAccess";
import { focusItem, Problems, SkillText, useReading } from "./reading";

const SORTING_POLL_MS = 1_500;

export const programItem = (slug: string) => `program:${slug}`;
const change = (request: AccessChange) => pulledSkills.change(request);
const CHOICES = CATEGORIES.map(({ id, label }) => ({ value: id, label }));

/** Says which copy the Bots get when there is more than one. */
function copyNote({ slug, others }: PulledSkill, usable: readonly SkillSummary[]): string {
  const winner = usable.find((skill) => skill.slug === slug && (!skill.provider || skill.pack || skill.provider === "Obsidian"));
  if (winner) return winner.provider ? ` Bots get the copy from ${winner.provider} instead.` : ` Bots get your own ${slug} skill instead.`;
  return others.length > 0 ? ` ${new Intl.ListFormat("en").format(others)} ${others.length > 1 ? "have" : "has"} a different version, which is not used.` : "";
}

function ProgramSkill({ skill, groupOn }: { skill: PulledSkill; groupOn: boolean }) {
  const usable = useSkills().list?.skills ?? [];
  const { shown, read, hide } = useReading();
  const { id, slug, name, category, provider, folder, enabled, bots } = skill;
  const move = async (to: Category) => {
    if (to === category) return;
    await change({ kind: "skill", slug, category: to });
    focusItem(programItem(slug));
  };
  const load = () => pulledSkills.read(id).then(({ source, files }) => [{ name: "SKILL.md", text: source }, ...files]);
  return (
    <>
      <p className="s-about">From {provider}. Skydocked only reads it. Change it in that program.{copyNote(skill, usable)}</p>
      <SwitchRow label="Bots can use this skill" on={enabled && groupOn} disabled={!groupOn} onToggle={() => void change({ kind: "skill", slug, enabled: !enabled })} />
      <Row label="Who can use it">
        <BotPicker className="select" title={`Who can use ${name}`} bots={bots} onPick={(next) => void change({ kind: "skill", slug, bots: next })} />
      </Row>
      <PickRow label="Category" name="skill-category" choices={CHOICES} value={category} onPick={(to) => void move(to)} />
      <Row label="Instructions" note="Read only" source={folder}>
        <button type="button" className="pill" aria-expanded={shown !== null} aria-label={`${shown ? "Hide" : "Read"} ${name}`} onClick={() => (shown ? hide() : read(id, load))}>
          {shown ? "Hide" : "Read"}
        </button>
      </Row>
      {shown && <SkillText shown={shown} />}
    </>
  );
}

interface GroupProps {
  readonly category: (typeof CATEGORIES)[number];
  /** Every skill of the group, also the ones that the search leaves out, because the choices here change all of them. */
  readonly all: readonly PulledSkill[];
  readonly found: readonly PulledSkill[];
  readonly isOn: boolean;
}

function Group({ category: { id, label, note }, all, found, isOn }: GroupProps) {
  const bots = useWorld((world) => world.bots);
  const common = commonBots(all, bots);
  return (
    <div className="s-sub" data-category={id}>
      <h3 className="s-group">{label} skills<small>{note}</small></h3>
      <SwitchRow label={`Use ${label.toLowerCase()} skills`} on={isOn} onToggle={() => void change({ kind: "group", group: id, enabled: !isOn })} />
      {isOn && (
        <Row label="Who can use them" note={common === undefined ? "These skills have different choices. A choice here changes all of them." : "Changes every skill in this group"}>
          <BotPicker className="select" title={`Who can use ${label} skills`} bots={common} onPick={(next) => void change({ kind: "group", group: id, bots: next })} />
        </Row>
      )}
      <div className="s-items">
        {found.map((skill) => {
          const isUsable = skill.enabled && isOn;
          return (
            <Item
              key={skill.slug} id={programItem(skill.slug)} icon="star" label={<bdi>{skill.name}</bdi>} note={<bdi>{skill.summary}</bdi>}
              right={<Status kind={isUsable ? "on" : undefined}>{isUsable ? whoCan(skill.bots, bots) : "Off"}</Status>}
            >
              <ProgramSkill skill={skill} groupOn={isOn} />
            </Item>
          );
        })}
      </div>
    </div>
  );
}

function Groups({ list, groups, query }: { list: PulledSkills; groups: NonNullable<PulledSkills["groups"]>; query: string }) {
  const [typed, setTyped] = useState("");
  if (list.skills.length === 0) return <None>No skills yet. Skills you add to Claude Code, Codex, Grok or OpenCode show up here.</None>;
  const shown = CATEGORIES.flatMap((category) => {
    const all = list.skills.filter((skill) => skill.category === category.id);
    const found = all.filter(({ name, slug, summary, description }) => matchesCatalog(`${query} ${typed}`, name, slug, summary, description, category.label));
    return found.length > 0 ? [{ category, all, found }] : [];
  });
  return (
    <>
      {list.isSorting && <Tell>Sorting your new skills. Every Bot can use them until you change it.</Tell>}
      <div className="s-bar"><Finder label="Search skills" value={typed} onType={setTyped} /></div>
      {shown.map((group) => <Group key={group.category.id} {...group} isOn={groups[group.category.id].enabled} />)}
      {shown.length === 0 && <p className="s-none" role="status">No matching skills</p>}
    </>
  );
}

export function ProgramSkills({ query }: { query: string }) {
  const { list, trouble } = usePulledSkills();
  const isSorting = !!list?.isSorting;
  useEffect(() => {
    void pulledSkills.load();
    void pulledSkills.refresh();
  }, []);
  useEffect(() => {
    if (!isSorting) return;
    const timer = setInterval(() => void pulledSkills.load(), SORTING_POLL_MS);
    return () => clearInterval(timer);
  }, [isSorting]);
  return (
    <Section title="From your other programs" about="Skydocked finds the skills of Claude Code, Codex, Grok and OpenCode, and sorts them for you.">
      {trouble && <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void pulledSkills.refresh()}>Try again</button>}>{trouble}</Tell>}
      {!list && !trouble && <Loading what="the skills of your programs" />}
      {list && (list.groups
        ? <Groups list={list} groups={list.groups} query={query} />
        : <Tell>This workspace runs an older Skydocked. Update it to sort your skills and choose which Bots can use them.</Tell>)}
      {list && <Problems broken={list.broken} />}
    </Section>
  );
}
