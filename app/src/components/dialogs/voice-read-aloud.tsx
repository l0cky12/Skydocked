import { useEffect, useState } from "react";
import { packs, recommendedPack, storageOf, type VoicePack } from "../../core/voice/local-speech";
import type { KeyStatus } from "../../core/providers/types";
import type { Hardware } from "../../core/voice/recommend";
import type { HostedSpeech } from "../../core/voice/read-aloud";
import { CATALOG, defaultVoice, hostedOf, isSourceReady, packOf, sourceNames, voiceModelOf, VOICE_SOURCES, type VoiceSource } from "../../core/voice/voices";
import { createStore, useStore } from "../../lib/store";
import { isNative, isWindows, shell, troubleOf, type DownloadProgress } from "../../native/bridge";
import { afterRemoving, botsWith, findVoices, found, keyOfVoice, lookAgainAt, namesOf, playSample, sample, stopSample, useFound, voiceModel } from "../../ui/bot-voices";
import { providers, useProviders } from "../../ui/models";
import { toast } from "../../ui/overlay-state";
import { useView, useWorld, view } from "../../ui/session";
import { stopReading } from "../chat/reading";
import { Icon } from "../Icon";
import { Chip, IconButton, Meter, Status, Sure, Tell } from "./setting-parts";
import { Row, Section, setPref, SwitchRow } from "./setting-rows";
import { OnlineRow, sharedBy } from "./voice-keys";
import { useAnswer } from "./voice-state";

type Operation =
  | { pack: VoicePack; kind: "download"; progress: DownloadProgress }
  | { pack: VoicePack; kind: "remove" }
  | { pack: VoicePack; kind: "failed"; reason: string };

// Downloads continue when the settings close.
const library = createStore<{ operation: Operation | null }>({ operation: null });
const CANCELLED = "The offline voice download was cancelled.";

const rates: Readonly<Record<HostedSpeech, string>> = {
  xai: "$15 per million characters",
  gemini: "$0.50 per million input tokens and $9 per million audio tokens through Dec 31, 2026",
  elevenlabs: "About $0.04 per thousand characters on Flash",
  deepgram: "About $0.03 per thousand characters on Aura-2",
};

async function work(pack: VoicePack, act: () => Promise<void>) {
  const { operation } = library.get();
  if (operation && operation.kind !== "failed") return;
  try {
    await act();
    library.set({ operation: null });
  } catch (error) {
    library.set({ operation: { pack, kind: "failed", reason: troubleOf(error) } });
  }
}

const download = (pack: VoicePack) => work(pack, async () => {
  const update = (progress: DownloadProgress) => library.set({ operation: { pack, kind: "download", progress } });
  update({ done: 0, total: 0 });
  await shell.installKokoro(pack, update);
  await lookAgainAt(pack);
  // The first voice model that works is the one in use. After that only the user changes it.
  if (isSourceReady(voiceModel(), found.get()) === false) setPref("voiceModel", pack);
  toast(`${packs[pack].name} is ready`);
});

const remove = (pack: VoicePack) => work(pack, async () => {
  stopReading();
  stopSample();
  library.set({ operation: { pack, kind: "remove" } });
  await shell.removeKokoro(pack);
  await afterRemoving(pack);
});

function whatRemovingDoes(pack: VoicePack) {
  const users = botsWith(({ source }) => source === pack);
  const again = pack === "legacy" ? "You cannot download this version again." : "You can download it again.";
  if (!users.length) return again;
  return `${again} ${namesOf(users)} ${users.length === 1 ? "speaks" : "speak"} with it. You will have to choose another voice for ${users.length === 1 ? "this Bot" : "each of them"}.`;
}

const count = (source: VoiceSource) => `${CATALOG[source].length} voice${CATALOG[source].length === 1 ? "" : "s"}`;

function noteOf(source: VoiceSource, ready: boolean | null, arch: string | undefined): string {
  const hosted = hostedOf(source);
  if (hosted) return `${count(source)}. Sends the text of each reply to ${sourceNames[source]}. ${rates[hosted]}.`;
  const pack = packOf(source);
  if (pack) return `${count(source)}. ${packs[pack].description} ${storageOf(pack, !!ready, arch, isWindows())}`;
  return ready === false ? "This computer has no system voice." : "The voice that this computer already has. No key and no download.";
}

const Use = ({ source, name }: { source: VoiceSource; name: string }) => {
  const inUse = useView(({ prefs }) => voiceModelOf(prefs, isNative) === source);
  if (inUse) return <Status kind="on">In use</Status>;
  return <button type="button" className="pill" data-use-voices={source} aria-label={`Use ${name}`} onClick={() => setPref("voiceModel", source)}>Use</button>;
};

interface VoiceRowProps {
  source: VoiceSource;
  arch: string | undefined;
}
function useVoiceRow({ source, arch }: VoiceRowProps) {
  const ready = isSourceReady(source, useFound());
  useWorld((world) => world.bots);
  const users = botsWith((voice) => voice.source === source);
  const facts = noteOf(source, ready, arch);
  return { ready, name: sourceNames[source], note: users.length ? `${facts} Used by ${namesOf(users)}.` : facts };
}

interface HostedRowProps extends VoiceRowProps {
  hosted: HostedSpeech;
  status: KeyStatus | undefined;
  onChange: () => void;
}
function HostedRow({ hosted, status, onChange, ...row }: HostedRowProps) {
  const { ready, name, note } = useVoiceRow(row);
  const isChat = hosted === "gemini" || hosted === "xai";
  return (
    <OnlineRow
      name={name} note={note} sends={`Sends the text of each reply to ${name}.`} shared={sharedBy(hosted)} status={status} isReady={ready === true}
      data={{ "data-voice-key": hosted }}
      onSave={async (secret) => {
        if (isChat) await providers.saveKey(hosted, secret);
        else await shell.saveSpeechKey(hosted, secret);
        onChange();
        void lookAgainAt(hosted);
      }}
      onDelete={async () => {
        stopReading();
        if (isChat) await providers.deleteKey(hosted);
        else await shell.deleteSpeechKey(hosted);
        onChange();
      }}
      onDeleted={() => void afterRemoving(hosted)}
    >
      {ready && <Use source={row.source} name={name} />}
    </OnlineRow>
  );
}

function PackRow({ pack, recommended, ...row }: VoiceRowProps & { pack: VoicePack; recommended: boolean }) {
  const { ready, name, note } = useVoiceRow(row);
  const operation = useStore(library, (each) => each.operation);
  const calling = useView((v) => v.voiceChat !== null);
  const [asks, setAsks] = useState(false);
  const mine = operation?.pack === pack ? operation : null;
  const busy = operation !== null && operation.kind !== "failed";
  const label = <>{name}{recommended && <Chip>Recommended</Chip>}</>;
  if (pack === "legacy" && !ready) return null;
  if (mine?.kind === "download") {
    const { done, total } = mine.progress;
    const percent = total ? Math.floor((done * 100) / total) : 0;
    return (
      <>
        <Row label={label} note={percent === 100 ? "Installing…" : `Downloading, ${percent}%`}>
          <button type="button" className="pill" aria-label={`Cancel the download of ${name}`} onClick={() => void shell.cancelKokoro(pack).catch((error: unknown) => toast(troubleOf(error)))}>Cancel</button>
        </Row>
        <Meter label={`Download of ${name}`} part={percent} total={100} />
      </>
    );
  }
  const trouble = mine?.kind === "failed" && mine.reason !== CANCELLED ? mine.reason : null;
  return (
    <>
      <Row label={label} note={trouble ? <>{note} <span className="is-trouble" role="alert">{trouble}</span></> : note}>
        {ready ? (
          <>
            <IconButton icon="trash" label={`Remove ${name}`} disabled={busy || calling} onClick={() => setAsks(true)} />
            <Use source={row.source} name={name} />
          </>
        ) : (
          <button
            type="button" className="pill" data-download-pack={pack} aria-label={trouble ? `Try ${name} again` : `Download ${name}`}
            disabled={busy || ready === null} onClick={() => void download(pack)}
          >
            {trouble ? "Try again" : "Download"}
          </button>
        )}
      </Row>
      {asks && ready && (
        <Sure
          confirm="Remove" busy={busy} onCancel={() => setAsks(false)}
          onConfirm={() => {
            setAsks(false);
            void remove(pack);
          }}
        >
          Remove {name} from this computer? {whatRemovingDoes(pack)}
        </Sure>
      )}
    </>
  );
}

function SystemRow(row: VoiceRowProps) {
  const { ready, name, note } = useVoiceRow(row);
  return <Row label={name} note={note}>{ready && <Use source={row.source} name={name} />}</Row>;
}

const START = "New Bots start with this voice. Bots that you already have keep theirs. Choose the voice of one Bot in its settings.";

function InUse({ isOpen, onFlip }: { isOpen: boolean; onFlip: () => void }) {
  const source = useView(({ prefs }) => voiceModelOf(prefs, isNative));
  const ready = isSourceReady(source, useFound());
  const calling = useView((v) => v.voiceChat !== null);
  const voice = defaultVoice(source);
  const playing = useStore(sample, (state) => state.playing === keyOfVoice(voice));
  const timing = useStore(sample, (state) => state.timing);
  useEffect(() => stopSample, []);
  const name = sourceNames[source];
  const slow = timing && timing.seconds > timing.audio && source !== "piper" ? " Try Piper for faster replies." : "";
  const note = playing && !timing ? "Preparing the voice…" : timing && packOf(source) ? `Ready in ${timing.seconds.toFixed(1)} s for ${timing.audio.toFixed(1)} s of speech.${slow}` : START;
  return (
    <Row label={name} note={note}>
      {ready === false && <Status kind="ask">Not ready</Status>}
      {isNative && ready && (
        <button
          type="button" className="pill" data-action="preview-voice" disabled={calling} aria-label={playing ? "Stop the sample" : `Hear ${voice.name}`}
          onClick={() => (playing ? stopSample() : playSample(voice, 1))}
        >
          <Icon name={playing ? "stop" : "speaker"} size={16} />
          {playing ? "Stop" : "Hear it"}
        </button>
      )}
      <button type="button" className="pill" data-action="change-voice-model" aria-expanded={isOpen} aria-label={isOpen ? "Close the list of voices" : "Change the voice"} onClick={onFlip}>
        {isOpen ? "Close list" : "Change"}
      </button>
    </Row>
  );
}

export function ReadAloudSettings({ startsOpen }: { startsOpen: boolean }) {
  const on = useView(({ prefs }) => prefs.readAloud ?? prefs.speech !== "off");
  const { value: hardware } = useAnswer(shell.detectHardware);
  const [isOpen, setOpen] = useState(() => startsOpen || library.get().operation?.kind === "download");
  useEffect(() => {
    findVoices();
    window.addEventListener("focus", findVoices);
    return () => window.removeEventListener("focus", findVoices);
  }, []);
  return (
    <Section title="Read aloud">
      <InUse isOpen={isOpen} onFlip={() => setOpen(!isOpen)} />
      {isOpen && <ReadAloudModels hardware={hardware} />}
      <SwitchRow
        label="Play button on replies" note={on ? "Play is beside Copy on each reply" : "Replies have no Play button. Calls still work."}
        on={on} data={{ "data-toggle": "readAloud" }}
        onToggle={() => {
          stopReading();
          view.set({ prefs: { ...view.get().prefs, readAloud: !on } });
        }}
      />
    </Section>
  );
}

const NEEDS = "need Windows on x64, or Linux on x64 or ARM64.";

export function ReadAloudModels({ hardware }: { hardware: Hardware | null }) {
  const { overview } = useProviders();
  const speech = useAnswer(shell.speechProviders);
  useEffect(() => { if (isNative) void providers.load(); }, []);
  const statusOf = (hosted: HostedSpeech) => (hosted === "gemini" || hosted === "xai"
    ? overview?.api?.find(({ provider }) => provider === hosted)?.key
    : speech.value?.find(({ id }) => id === hosted)?.key) ?? undefined;
  const available = isNative && hardware?.offlineVoices;
  const recommended = available && recommendedPack(hardware);
  const shown = VOICE_SOURCES.filter((source) => (isNative || source === "system") && (available || !packOf(source)));
  return (
    <div className="s-drawer" role="group" aria-label="Voices">
      {isNative && <p className="s-about">{hardware && !available ? `Offline voices are unavailable on this computer. They ${NEEDS}` : `Voices on this computer ${NEEDS}`}</p>}
      {isNative && speech.trouble && <Tell kind="bad">Skydocked could not read your saved keys. {speech.trouble}</Tell>}
      {shown.map((source) => {
        const row = { source, arch: hardware?.arch };
        const hosted = hostedOf(source);
        const pack = packOf(source);
        if (hosted) return <HostedRow key={source} {...row} hosted={hosted} status={statusOf(hosted)} onChange={speech.askAgain} />;
        return pack ? <PackRow key={source} {...row} pack={pack} recommended={pack === recommended} /> : <SystemRow key={source} {...row} />;
      })}
    </div>
  );
}
