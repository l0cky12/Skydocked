import { build } from "../../ui/build";
import { closeDialog } from "../../ui/overlay-state";
import { mode, routineSuggestions, useView, view } from "../../ui/session";
import { ACCENTS, type Accent, type Density, type Theme } from "../../ui/state";
import { openOnboarding } from "../onboarding/Onboarding";
import { RoutineSuggestionSettings } from "../routines/suggestions/Settings";
import { Backup } from "./backup";
import { ReportForm } from "./bug-report";
import { Caps } from "./Caps";
import { AgentdFact, ComputerUse, Diagnostics, Notifications, QuickChat } from "./desktop-settings";
import { Page, useDeep, useVisit, Way } from "./setting-parts";
import { LevelRow, Row, Section, setPref, SwatchRow, ToggleRow, type Choice, type Swatch } from "./setting-rows";
import type { PageProps } from "./settings";
import { UpdateGuide } from "./update-guide";
import { Updates } from "./updates";

export const SAVED_ONLY = "These work in the desktop app. In the browser, Skydocked only saves your choice.";

const THEME_CHOICES: readonly Choice<Theme>[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const BOT_COLORS = "conic-gradient(var(--bot-red-fill) 0 25%, var(--bot-amber-fill) 0 50%, var(--bot-teal-fill) 0 75%, var(--bot-purple-fill) 0)";
const ACCENT_CHOICES = ACCENTS.map((value): Swatch<Accent> => ({
  value,
  label: value,
  tone: value === "Bot color" ? BOT_COLORS : `var(--bot-${value.toLowerCase()}-fill)`,
}));
const DENSITY_CHOICES: readonly Choice<Density>[] = [
  { value: "cozy", label: "Cozy" },
  { value: "compact", label: "Compact" },
];
const SEND_CHOICES: readonly Choice<boolean>[] = [
  { value: false, label: "Enter" },
  { value: true, label: "Ctrl Enter" },
];

const hasLocalAccount = mode.kind !== "home";

function Appearance() {
  const theme = useView((v) => v.theme);
  const accent = useView((v) => v.prefs.accent);
  const density = useView((v) => v.prefs.density);
  const visit = useVisit();
  return (
    <Section title="Appearance">
      <LevelRow label="Theme" name="theme" choices={THEME_CHOICES} value={theme} onPick={(value) => view.set({ theme: value })} />
      <SwatchRow label="Accent" name="accent" choices={ACCENT_CHOICES} value={accent} onPick={(value) => setPref("accent", value)} />
      <LevelRow
        label="Density" name="density" note="Space between messages and list rows" choices={DENSITY_CHOICES} value={density}
        onPick={(value) => setPref("density", value)}
      />
      {hasLocalAccount && (
        <Way
          to="sync-settings" label="Use this look on your other devices" note="Sync settings is in Account"
          onOpen={() => visit({ page: "account", seek: [{ text: "Sync settings" }, { text: "Skydocked Cloud" }] })}
        />
      )}
    </Section>
  );
}

function Typing() {
  const modifierSend = useView((v) => v.prefs.modifierSend);
  return (
    <Section title="Typing">
      <ToggleRow label="Check spelling while typing" name="spelling" />
      <ToggleRow label="Word wrap" name="wordWrap" note="Wrap long lines while typing a message" />
      <LevelRow
        label="Send message with" name="modifierSend" note={modifierSend ? "Enter starts a new line" : "Shift Enter starts a new line"}
        choices={SEND_CHOICES} value={modifierSend} onPick={(value) => setPref("modifierSend", value)}
      />
      <Row label="Exit computer viewer" note="Press twice to give control back">
        <Caps keys={["Alt"]} />
      </Row>
    </Section>
  );
}

const PointAndChat = () => (
  <Section title="Point and Chat" about={SAVED_ONLY}>
    <ToggleRow label="Keyboard shortcut" name="chatShortcut" note="Opens Point and Chat from any app" />
    <Row label="Shortcut keys">
      <Caps keys={["Super", "Space"]} />
    </Row>
    <ToggleRow label="Show in system tray" name="tray" />
    <ToggleRow label="Open at login" name="login" note="Starts in the background when you sign in to this computer" />
    <ToggleRow label="Start a voice chat when Point and Chat opens" name="voiceOnPoint" />
  </Section>
);

const WebNotifications = () => (
  <Section title="Notifications" about={SAVED_ONLY}>
    <ToggleRow label="Desktop notifications" name="notify" note="When a Bot finishes or needs you" />
    <ToggleRow label="Play a sound" name="sound" />
  </Section>
);

function setUpAgain() {
  closeDialog();
  openOnboarding();
}

const DEEP = {
  backup: { title: "Backup and import", Content: Backup },
  report: { title: "Report a problem", Content: ReportForm },
  news: { title: "What’s new", Content: UpdateGuide },
};
type Deep = keyof typeof DEEP;
const isDeep = (place: string | undefined): place is Deep => place !== undefined && place in DEEP;

export function General({ find }: PageProps) {
  const { deep, open, leave } = useDeep<Deep>(isDeep(find) ? find : undefined);
  const visit = useVisit();
  if (deep) {
    const { title, Content } = DEEP[deep];
    return <Page title={title} back={{ label: "General", go: leave }}><Content onDone={leave} /></Page>;
  }
  return (
    <Page title="General">
      <Appearance />
      <Typing />
      {build.desktopSettings ? <Notifications /> : <WebNotifications />}
      {build.desktopSettings ? <><QuickChat /><ComputerUse /></> : hasLocalAccount && <PointAndChat />}
      <Section title="Conversations">
        <Way to="backup" label="Backup and import" note="Save conversations as files, or read a file back in" data={{ "data-action": "backup" }} onOpen={() => open("backup")} />
        <Way
          to="setup" label="Set up Skydocked" note="Connect an AI account and check that your Bots can answer"
          data={{ "data-action": "open-onboarding" }} onOpen={setUpAgain}
        />
        {routineSuggestions && <RoutineSuggestionSettings suggestions={routineSuggestions} />}
        {hasLocalAccount && (
          <Way
            to="reset" label="Delete everything" note={`${build.reset.label} is in Account`}
            onOpen={() => visit({ page: "account", seek: [{ text: build.reset.label }] })}
          />
        )}
      </Section>
      <Section title="Updates and help">
        {build.desktopSettings ? (
          <>
            <Updates onNews={() => open("news")} />
            <Diagnostics onReport={() => open("report")} />
            <AgentdFact />
          </>
        ) : (
          <ToggleRow label="Update automatically" name="autoUpdate" note="Updates apply only to the desktop app. In the browser, this only saves your choice." />
        )}
      </Section>
    </Page>
  );
}
