import type { SkillSummary } from "../../core/skills/types";
import { openDialog } from "../../ui/overlay-state";
import { ConnectorsPage, type AppsStart } from "../connectors/ConnectorsPage";
import { openObsidian } from "../connectors/ObsidianDetail";

const show = (start: AppsStart, onClose?: () => void) =>
  openDialog({ ...(onClose && { onClose }), className: "dialog-wide dialog-apps", ownLook: true, label: "Apps", body: <ConnectorsPage {...start} /> });

export const connectApps = (onClose: () => void) => show({ initial: "All" }, onClose);
export const openApps = () => show({ initial: "All" });

/** Opens Skills, at one skill if there is one. The skills of Obsidian are on the page of Obsidian. */
export function openSkills(skill?: SkillSummary) {
  if (skill && !skill.pack && skill.provider === "Obsidian") openObsidian();
  else show({ initial: "Skills", skill });
}

/** Settings stays open below, and Skills shows the way back to it. */
export const openSkillsFromSettings = () => show({ initial: "Skills", fromSettings: true });
