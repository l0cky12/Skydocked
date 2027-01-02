import { useEffect } from "react";
import { isActive } from "../../core/routines";
import { desktop } from "../../native/desktop";
import build from "../../native/preview-guide.json";
import { guide, UpdateGuide } from "./update-guide";
import { useStore } from "../../lib/store";
import { shell, troubleOf, type ReleaseChannel, type UpdateOffer, type UpdateProgress } from "../../native/bridge";
import { createUpdates, explain, type UpdateStep } from "../../native/updates";
import { overlays, toast } from "../../ui/overlay-state";
import { uiStorage, useView, useWorld, view } from "../../ui/session";
import { overview } from "../recordings/state";
import { openSettingDialog } from "./setting-dialog";
import { Log, Tell, Way } from "./setting-parts";
import { Fact, LevelRow, Row, Section, ToggleRow, type Choice } from "./setting-rows";
import "./updates.css";

const windows = import.meta.env.VITE_WINDOWS_CHANNEL;
export const staged = Boolean(build.revision || windows);
const updates = createUpdates({
  service: shell,
  staged,
  fixedChannel: Boolean(windows),
  defaultChannel: windows === "nightly" || (build.revision && import.meta.env.VITE_RELEASE_CHANNEL !== "stable") ? "nightly" : "stable",
  storage: uiStorage,
  onTrouble: (trouble) => trouble === "unsaved" && toast("The update channel is not being saved"),
  troubleOf,
});

export const useUpdateAvailable = () => useStore(updates, ({ step }) => step.step === "available" || step.step === "ready");
export const openUpdates = () => openSettingDialog({
  className: "dialog-updates", title: "Updates", body: <><Section><Updates /></Section>{build.revision && <News />}</>,
});

const CHANNEL_CHOICES: readonly Choice<ReleaseChannel>[] = [
  { value: "stable", label: "Stable" },
  { value: "nightly", label: "Nightly" },
];

export function runUpdates() {
  const automatic = () => view.get().prefs.autoUpdate && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const poll = () => {
    if (staged) void updates.check(automatic() ? "auto" : "restore");
  };
  let enabled = automatic();
  let channel = updates.get().channel;
  view.subscribe(() => {
    if (enabled === automatic()) return;
    enabled = automatic();
    poll();
  });
  updates.subscribe(() => {
    if (channel === updates.get().channel) return;
    channel = updates.get().channel;
    poll();
  });
  poll();
  window.setInterval(poll, 15 * 60 * 1000);
  window.addEventListener("online", poll);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

  if (!build.revision || !guide.fresh) return;
  const show = () => {
    if (desktop.get().status?.agentd.state !== "connected" || overlays.get().dialogs.length) return;
    unwatch();
    unlisten();
    guide.remember();
    if (guide.changes.length) openUpdates();
  };
  const unwatch = desktop.subscribe(show);
  const unlisten = overlays.subscribe(show);
  show();
}

const percentOf = ({ done, total }: UpdateProgress) => (total ? Math.min(100, Math.round((done / total) * 100)) : null);

const changeCount = (count: number) => (count === 0 ? "No user-facing changes were listed" : `${count} change${count === 1 ? "" : "s"}`);

const Notes = ({ offer }: { offer: UpdateOffer }) => (
  <Log title={`What’s new in ${offer.version}`}><pre className="update-text">{offer.notes.trim() || "This release has no notes."}</pre></Log>
);

function Status({ step, channel }: { step: UpdateStep; channel: ReleaseChannel }) {
  const call = useView((v) => v.voiceChat !== null || v.recording !== null);
  const working = useWorld((world) => Object.values(world.status).some(({ state }) => ["thinking", "working", "speaking"].includes(state)) || world.runs.some(isActive));
  const recording = overview.useValue((value) => value?.active != null || (value?.history.some(({ state }) => state === "writing") ?? false));
  const busy = call || working || recording;
  const check = (label: string) => (
    <button className="pill" data-action="check-for-update" disabled={step.step === "checking"} onClick={() => void updates.check()}>
      {label}
    </button>
  );
  switch (step.step) {
    case "idle":
      return <Row label="Updates" note={`Looks for a newer ${channel} version`}>{check("Check for updates")}</Row>;
    case "checking":
      return <Row label="Updates" note="Checking for updates…">{check("Checking…")}</Row>;
    case "current":
      return <Row label="Updates" note={`Skydocked is up to date. No newer ${channel} release.`}>{check("Check for updates")}</Row>;
    case "ready":
      return <>
        <Row label="Update ready" note={`Version ${step.offer.version} is downloaded and verified. ${busy ? "Finish active calls, recordings and Bot work before you restart." : "Restart when you are ready."}`}>
          <button className="pill is-solid" disabled={busy} onClick={() => void updates.install()}>Restart to update</button>
        </Row>
        <Notes offer={step.offer} />
        {step.warning && <Tell kind="warn">{explain(step.warning, channel)}</Tell>}
        {step.newer ? <Row label="Newer update" note={`Version ${step.newer.version} came out after this download`}><button className="pill" onClick={() => void updates.download()}>Get latest</button></Row>
          : <Row label="Look for a newer update">{check("Check now")}</Row>}
      </>;
    case "available":
      return (
        <>
          <Row label="Update available" note={`Version ${step.offer.version}${step.offer.date ? `, released ${step.offer.date.slice(0, 10)}` : ""}`}>
            {staged ? <button className="pill is-solid" onClick={() => void updates.download()}>Download</button> :
            <button className="pill is-solid" data-action="install-update" disabled={busy} onClick={() => void updates.install()}>
              Update and restart
            </button>}
          </Row>
          <Notes offer={step.offer} />
        </>
      );
    case "downloading":
    case "installing": {
      const percent = step.progress && percentOf(step.progress);
      if (staged && step.step === "installing") return <Row label="Verifying and restarting…" />;
      const downloading = step.step === "downloading";
      return (
        <>
          <Row
            label={`${downloading ? "Downloading" : "Installing"} version ${step.offer.version}`}
            note={percent === null ? "Downloading" : `Downloaded ${percent}%. ${downloading ? "You choose when to restart." : "Skydocked restarts when it is done."}`}
          />
          <div className="meter" role="progressbar" aria-label="Download of the update" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}>
            <i style={{ width: `${percent ?? 0}%` }} />
          </div>
        </>
      );
    }
    case "failed":
      return <Row label="Updates" note={<span className="is-trouble" role="alert">{explain(step.problem, channel)}</span>}>{check("Try again")}</Row>;
  }
}

export function News() {
  const version = useStore(updates, (state) => state.version);
  useEffect(() => void updates.load(), []);
  return <UpdateGuide version={version} />;
}

/** `onNews` opens what changed as its own page. */
export function Updates({ onNews }: { onNews?: () => void }) {
  const { channel, version, step } = useStore(updates, (state) => state);
  useEffect(() => void updates.load(), []);
  return (
    <>
      <Status step={step} channel={channel} />
      <Fact label="Installed version" value={[version, build.revision && `(${build.revision.slice(0, 8)})`].filter(Boolean).join(" ")} />
      {windows ? <Fact label="Channel" value={channel === "stable" ? "Stable" : "Nightly"} /> : <LevelRow
        label="Channel" name="update-channel" note="Nightly includes early changes. Switching to Stable waits for a newer stable version." choices={CHANNEL_CHOICES} value={channel}
        onPick={(picked) => updates.choose(picked)}
      />}
      {staged && <ToggleRow label="Download updates automatically" name="autoUpdate" note="Checks every 15 minutes while open. You choose when to restart." />}
      {build.revision && onNews && (
        <Way to="news" label={guide.complete ? "What changed since your last update" : "Recent changes"} note={changeCount(guide.changes.length)} onOpen={onNews} />
      )}
    </>
  );
}
