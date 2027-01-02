import { useEffect, useState } from "react";
import { isWindows, shell, troubleOf, type AgentdState, type QuickLayout, type ShortcutState } from "../../native/bridge";
import { refreshStatus, setOpenAtLogin, useDesktopStatus } from "../../native/desktop";
import { copyDiagnostics } from "../../ui/actions";
import { openComputerUse } from "../../ui/computer-use";
import { followDebug } from "../../native/log";
import { toast } from "../../ui/overlay-state";
import { currentBot, useView, view } from "../../ui/session";
import { withTelemetry } from "../../ui/state";
import { Caps } from "./Caps";
import { ComputerUseColor } from "./computer-use-color";
import { CodeLine, Way } from "./setting-parts";
import { Fact, PickRow, Row, Section, setPref, SwitchRow, ToggleRow, type Choice } from "./setting-rows";

const LAYOUT_CHOICES: readonly Choice<QuickLayout>[] = [
  { value: "palette", label: "Palette" },
  { value: "panel", label: "Side panel" },
  { value: "card", label: "Corner card" },
  { value: "strip", label: "Bottom strip" },
];

const trouble = (words: string) => <span className="is-trouble">{words}</span>;

function shortcutNote(shortcut: ShortcutState | undefined) {
  switch (shortcut?.state) {
    case "bound":
      return shortcut.trigger ? "Opens Quick Chat from any app" : "Registered. Choose the keys in your desktop’s settings.";
    case "unavailable":
      return trouble(shortcut.reason);
    case "asking":
      return "Your desktop is asking you to confirm these keys.";
    default:
      return "Opens Quick Chat from any app";
  }
}

function connection(agentd: AgentdState): [value: string, note?: string] {
  switch (agentd.state) {
    case "connected":
      return ["Connected", agentd.url];
    case "unavailable":
      return ["Not connected", agentd.reason];
    case "connecting":
      return ["Connecting"];
  }
}

/** The state of the desktop can change while another window has the focus. */
function useFreshStatus() {
  useEffect(() => {
    const refresh = () => void refreshStatus();
    refresh();
    addEventListener("focus", refresh);
    return () => removeEventListener("focus", refresh);
  }, []);
  return useDesktopStatus();
}

export function AgentdFact() {
  const [link, note] = connection(useDesktopStatus()?.agentd ?? { state: "connecting" });
  return <Fact label="agentd" value={link} note={note} />;
}

function DebugMode() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => void shell.debugLogging().then(setOn, () => setOn(null)), []);
  const toggle = async () => {
    const next = !on;
    setOn(next);
    try {
      await shell.setDebugLogging(next);
      followDebug(next);
    } catch (error) {
      setOn(!next);
      toast(`Debug mode was not changed: ${troubleOf(error)}`);
    }
  };
  return (
    <SwitchRow
      label="Debug mode" note="Keeps a more detailed log on this computer, up to 25 MB. Your messages, names and files are left out."
      on={on === true} disabled={on === null} data={{ "data-toggle": "debug" }} onToggle={() => void toggle()}
    />
  );
}

export function Diagnostics({ onReport }: { onReport: () => void }) {
  const [collecting, setCollecting] = useState(false);
  const telemetry = useView((v) => v.prefs.telemetryId !== undefined);
  const copy = () => {
    setCollecting(true);
    void copyDiagnostics().finally(() => setCollecting(false));
  };
  return (
    <>
      <DebugMode />
      <Way to="report" label="Report a problem" note="Describe what went wrong and send it to the Skydocked team." data={{ "data-action": "report-bug" }} onOpen={onReport} />
      <Row label="For a bug report" note="Keys, tokens and messages are left out. Read the text before you share it.">
        <button className="pill" data-action="copy-diagnostics" aria-label="Copy details for a bug report" disabled={collecting} onClick={copy}>Copy details</button>
      </Row>
      <SwitchRow
        label="Send crash and health reports" note="Off until you turn it on. This version saves your choice but sends nothing yet."
        on={telemetry} data={{ "data-toggle": "telemetry" }}
        onToggle={() => view.set({ prefs: withTelemetry(view.get().prefs, !telemetry) })}
      />
    </>
  );
}

export function Notifications() {
  const status = useDesktopStatus();
  const notify = useView((v) => v.prefs.notify);
  return (
    <Section title="Notifications">
      <ToggleRow
        label="Desktop notifications" name="notify"
        note={status && !status.notifications ? trouble("No notification service was found") : "When a Bot finishes or needs you"}
      />
      <ToggleRow label="Play a sound" name="sound" note={notify ? undefined : "Turn on Desktop notifications first"} disabled={!notify} />
    </Section>
  );
}

function tryQuickChat() {
  const bot = currentBot();
  if (bot) void shell.showQuickChat(bot.id);
}

export function QuickChat() {
  const status = useFreshStatus();
  const layout = useView((v) => v.prefs.quickLayout ?? "palette");
  const tray = useView((v) => v.prefs.tray);
  const atLogin = status?.openAtLogin ?? false;
  const { shortcut, hyprland } = status ?? {};
  const keys = shortcut?.state === "bound" && shortcut.trigger ? shortcut.trigger.split("+").map((key) => key.trim()) : [];
  return (
    <Section title="Quick Chat">
      <PickRow
        label="Layout" name="quickLayout" note="Changes the window and the tray menu" choices={LAYOUT_CHOICES} value={layout}
        onPick={(value) => setPref("quickLayout", value)}
      />
      <Row label="Try it" note="Opens Quick Chat over this window">
        <button className="pill" data-action="quick-chat" onClick={tryQuickChat}>Open Quick Chat</button>
      </Row>
      <ToggleRow label="Keyboard shortcut" name="chatShortcut" note={shortcutNote(shortcut)} beside={keys.length > 0 && <Caps keys={keys} />} />
      <ToggleRow label="Show in system tray" name="tray" note={tray && status && !status.trayShown ? trouble("No bar with a tray was found") : undefined} />
      <SwitchRow
        label="Open at login" note={status?.openAtLogin === null ? trouble("The login entry could not be read") : "Starts in the background when you sign in to this computer"}
        on={atLogin} data={{ "data-toggle": "login" }} onToggle={() => void setOpenAtLogin(!atLogin)}
      />
      <ToggleRow label="Start a voice chat when Quick Chat opens" name="voiceOnPoint" />
      {hyprland && (
        <div className="s-sub">
          <h3>Hyprland</h3>
          <Fact label="Version" value={hyprland.version ?? "Unknown"} />
          <Fact label="Monitor scale" value={hyprland.scales.join(", ") || "Unknown"} />
          <Row label="Example" note="Skydocked never changes your Hyprland configuration. Quick Chat works best as a floating, pinned window." />
          <CodeLine text={hyprland.example} copyLabel="Copy the Hyprland example" copied="Copied example" />
        </div>
      )}
    </Section>
  );
}

export const ComputerUse = () => (
  <Section title="Computer Use">
    <Row label="Control this computer" note={isWindows()
      ? "Type a task in chat first. Review each desktop action. Your model receives screenshots and open app titles."
      : "Choose a Chrome tab, an application window or the desktop. Your model receives screenshots and, for desktop control, open app titles."}>
      <button className="pill" onClick={() => void openComputerUse("setup")}>Open Computer Use</button>
    </Row>
    <ComputerUseColor />
  </Section>
);
