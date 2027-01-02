import { useEffect, useRef, useState, type ComponentType } from "react";
import type { IconName } from "../../lib/icon-paths";
import { build } from "../../ui/build";
import { closeDialog, openDialog } from "../../ui/overlay-state";
import { BoxesPage, BYO_CLOUD } from "../boxes/BoxesPage";
import { hasRecordings } from "../recordings/client";
import { MeetingsPage } from "../recordings/MeetingsPage";
import { VaultPage } from "../vault/VaultPage";
import { Account, HOME } from "./account";
import { openSkills, openSkillsFromSettings } from "./apps";
import { General } from "./general";
import { Memory } from "./memory";
import { Permissions } from "./permissions";
import { Providers } from "./providers";
import { IconButton, SettingsFrame, useEscapeSteps } from "./setting-parts";
import type { Target } from "./settings-search";
import { SettingsNav } from "./SettingsNav";
import { SettingsSearch, useReveal } from "./SettingsSearch";
import { Usage } from "./usage";
import { Voice } from "./voice-settings";

export type SettingsPage = "general" | "providers" | "voice" | "meetings" | "account" | "usage" | "memory" | "boxes" | "permissions" | "vault";

/** `go` lets a page point at another page of the same Settings window. */
export interface PageProps {
  readonly go: (page: SettingsPage, find?: string) => void;
  readonly find?: string | undefined;
}

export const settingsPages: readonly { id: SettingsPage; label: string; icon: IconName; Content: ComponentType<PageProps> }[] = [
  { id: "general", label: "General", icon: "gear", Content: General },
  { id: "account", label: "Account", icon: "person", Content: Account },
  { id: "providers", label: "Providers", icon: "plugin", Content: Providers },
  { id: "voice", label: "Voice", icon: "mic", Content: Voice },
  ...(hasRecordings ? [{ id: "meetings", label: "Meetings", icon: "calendar", Content: MeetingsPage } as const] : []),
  { id: "boxes", label: "Boxes", icon: "box", Content: BoxesPage },
  { id: "permissions", label: "Permissions", icon: "shield", Content: Permissions },
  { id: "vault", label: "Vault", icon: "lock", Content: VaultPage },
  { id: "memory", label: "Memory", icon: "memory", Content: Memory },
  { id: "usage", label: "Usage", icon: "bars", Content: Usage },
];

/** Parts of a page that the palette opens by their own name. */
export const settingsPlaces: readonly { page: SettingsPage; find?: string; label: string; icon: IconName }[] = [
  { page: "account", label: "Skydocked Cloud", icon: "window" },
  ...(build.desktopSettings ? [{ page: "account", find: HOME, label: "Skydocked Home", icon: "globe" } as const] : []),
  { page: "boxes", find: BYO_CLOUD, label: "BYO Cloud", icon: "globe" },
];

const PAGE_GROUPS: readonly (readonly SettingsPage[])[] = [
  ["general", "account"],
  ["providers", "voice", "meetings", "boxes"],
  ["permissions", "vault"],
  ["memory", "usage"],
];

interface SettingsProps {
  readonly first: SettingsPage;
  readonly find?: string | undefined;
  readonly target?: Target | undefined;
  /** A phone shows the list of pages first, unless somebody asked for one page. */
  readonly startsInPage: boolean;
}

function Settings({ first, find, target, startsInPage }: SettingsProps) {
  const [shown, setShown] = useState<{ id: SettingsPage; find?: string | undefined; visit: number; target?: Target | undefined }>({ id: first, find, visit: 0, target });
  const [inPage, setInPage] = useState(startsInPage);
  const window = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const current = () => window.current?.querySelector<HTMLElement>('.settings-nav [aria-current="page"]');
  const go = (id: SettingsPage, place?: string) => {
    setShown({ id, find: place, visit: shown.visit + 1 });
    setInPage(true);
    if (page.current) page.current.scrollTop = 0;
  };
  /* A page reads `find` once, so a result with one opens the page anew, and so does a result outside the deeper page that is open.
     Other results keep what is typed on an open page. */
  const jump = (target: Target) => {
    if (target.page === "skills") return openSkillsFromSettings();
    const isHere = target.page === shown.id && target.find === undefined && !page.current?.querySelector('[data-action="settings-back"]');
    setShown({ id: target.page, find: target.find, visit: shown.visit + (isHere ? 0 : 1), target });
    setInPage(true);
  };
  const toList = () => {
    setInPage(false);
    setTimeout(() => current()?.focus());
  };
  useReveal(page, shown.target);
  useEscapeSteps(page);
  const isTargeted = useRef(target !== undefined);
  useEffect(() => {
    if (!isTargeted.current) current()?.focus({ focusVisible: false });
  }, []);
  return (
    <SettingsFrame value={{ page, toList, visit: jump }}>
      <div className="settings-window" data-in-page={inPage || undefined} ref={window}>
        <SettingsSearch
          pages={settingsPages} onPick={jump}
          top={(
            <div className="settings-top">
              <IconButton icon="chevronLeft" label="Back to the chat" title="Back to the chat  Esc" data-action="close-dialog" onClick={closeDialog} />
              <b>Settings</b>
            </div>
          )}
        >
          <SettingsNav
            groups={PAGE_GROUPS.map((ids) => ids.flatMap((id) => settingsPages.find((each) => each.id === id) ?? []))}
            shown={shown.id} page={page} onGo={go}
          />
        </SettingsSearch>
        <div className="settings-page" tabIndex={-1} ref={page}>
          {settingsPages.map(({ id, Content }) => id === shown.id && <Content key={`${id} ${shown.visit}`} go={go} find={shown.find} />)}
        </div>
      </div>
    </SettingsFrame>
  );
}

const show = (props: SettingsProps) =>
  openDialog({ className: "dialog-wide dialog-settings settings-look", label: "Settings", body: <Settings {...props} /> });

/** `find` is what the page searches for when it opens. */
export const openSettings = (page?: SettingsPage, find?: string) => show({ first: page ?? "general", find, startsInPage: page !== undefined });

/** Opens Settings at what a search found. */
export const openSetting = (target: Target) =>
  target.page === "skills" ? openSkills() : show({ first: target.page, find: target.find, target, startsInPage: true });
