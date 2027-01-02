import { useEffect, useMemo, type RefObject } from "react";
import type { SkillSummary } from "../../core/skills/types";
import { closeDialog } from "../../ui/overlay-state";
import { Page, Tell, useItems } from "../dialogs/setting-parts";
import { useReveal } from "../dialogs/SettingsSearch";
import { ownItem, OwnSkills } from "./OwnSkills";
import { packItem, PackList } from "./PackList";
import { programItem, ProgramSkills } from "./ProgramSkills";
import "./skills.css";

export type SkillTarget = Pick<SkillSummary, "slug" | "pack" | "provider">;

const itemOf = ({ slug, pack, provider }: SkillTarget) => (pack ? packItem(pack.repository, pack.id) : provider ? programItem(slug) : ownItem(slug));

/** Opens the skill that led here, and scrolls to it once its list is there. */
function OpenSkill({ id, page }: { id: string; page: RefObject<HTMLDivElement | null> }) {
  const { setItem } = useItems();
  useEffect(() => setItem(id), [id]);
  useReveal(page, useMemo(() => ({ seek: [{ text: "", at: `[data-item="${CSS.escape(id)}"] .s-item-head` }] }), [id]));
  return null;
}

interface SkillsPageProps {
  /** What the search of Apps looks for. */
  readonly query: string;
  readonly skill: SkillTarget | undefined;
  /** What scrolls. */
  readonly page: RefObject<HTMLDivElement | null>;
  readonly fromSettings: boolean;
}

/** The one place for skills: your own, the ones of other programs, and packs. It looks like Settings, inside the Apps window. */
export const SkillsPage = ({ query, skill, page, fromSettings }: SkillsPageProps) => (
  <div className="settings-look skills-look">
    <Page title="Skills" back={fromSettings ? { label: "Settings", go: closeDialog } : undefined}>
      {skill && <OpenSkill id={itemOf(skill)} page={page} />}
      <Tell>Skills moved from Settings to Apps. What they could do in Settings is here.</Tell>
      <OwnSkills query={query} />
      <ProgramSkills query={query} />
      <PackList query={query} />
    </Page>
  </div>
);
