import { useCallback, useEffect, useRef, useState } from "react";
import { isMultilingual, MODELS, modelOf, sizeOf, type VoiceModel } from "../../core/voice/catalog";
import { CLOUD_NAMES, CLOUD_PROVIDERS, cloudNameOf, LANGUAGES, speechEngine, type CloudProvider, type VoiceConfig } from "../../core/voice/config";
import { fit, gigabytes, recommend, type Hardware } from "../../core/voice/recommend";
import { useStore } from "../../lib/store";
import { shell, troubleOf, type SpeechProvider } from "../../native/bridge";
import { afterRemoving, lookAgainAt } from "../../ui/bot-voices";
import { providers } from "../../ui/models";
import { cancelDownload, changeVoice, downloadAndChoose, downloads, useExisting } from "../../ui/voice";
import { Icon } from "../Icon";
import { Chip, Finder, Meter, None, SettingField, Sheet, Status, Tell } from "./setting-parts";
import { Levels, PickButton, PickRow, Row, Section, type Choice } from "./setting-rows";
import { OnlineRow, sharedBy } from "./voice-keys";
import { useAnswer, useVoiceStatus } from "./voice-state";

const FILTERS = {
  all: { label: "All models", keeps: () => true },
  faster: { label: "Faster", keeps: ({ speed }) => speed === "Fast" },
  accurate: { label: "More accurate", keeps: ({ accuracy }) => accuracy === "High" },
  multilingual: { label: "Multilingual", keeps: isMultilingual },
  downloaded: { label: "Downloaded", keeps: ({ id }, installed) => installed.includes(id) },
} satisfies Readonly<Record<string, { label: string; keeps: (model: VoiceModel, installed: readonly string[]) => boolean }>>;
type Filter = keyof typeof FILTERS;
const FILTER_CHOICES: readonly Choice<Filter>[] = (Object.keys(FILTERS) as Filter[]).map((value) => ({ value, label: FILTERS[value].label }));

const UNKNOWN: Hardware = { cpu: "", cores: 0, memory: 0 };

const describe = ({ cpu, cores, memory }: Hardware) =>
  [cpu || "Unknown processor", cores && `${cores} cores`, memory && `${gigabytes(memory)} GB memory`].filter(Boolean).join(", ");

interface UseProps {
  id: string;
  name: string;
  isActive: boolean;
  disabled?: boolean;
  onUse: () => void;
}
const Use = ({ id, name, isActive, disabled, onUse }: UseProps) => (isActive ? <Status kind="on">In use</Status> : (
  <button type="button" className="pill" data-use-model={id} aria-label={`Use ${name}`} disabled={disabled} onClick={onUse}>Use</button>
));

interface ModelRowProps {
  model: VoiceModel;
  hardware: Hardware;
  isRecommended: boolean;
  isInstalled: boolean;
  isChosen: boolean;
}
function ModelRow({ model, hardware, isRecommended, isInstalled, isChosen }: ModelRowProps) {
  const running = useStore(downloads, (state) => state.running);
  const trouble = useStore(downloads, (state) => (state.trouble?.id === model.id ? state.trouble.reason : null));
  const { id, name } = model;
  const fits = fit(model, hardware);
  const speed = "speed" in fits && fits.speed !== "Medium" ? `, ${fits.speed.toLowerCase()}` : "";
  const facts = `${model.languages}. ${model.accuracy} accuracy${speed}. ${sizeOf(model.bytes)}.${isInstalled ? " Downloaded." : ""}${"reason" in fits ? ` ${fits.reason}.` : ""}`;
  const label = <>{name}{isRecommended && <Chip>Recommended</Chip>}</>;
  if (running?.id === id) {
    const percent = Math.min(100, Math.floor((running.done / running.total) * 100));
    return (
      <>
        <Row label={label} note={`Downloading, ${percent}% of ${sizeOf(model.bytes)}`}>
          <button type="button" className="pill" data-action="cancel-download" aria-label={`Cancel the download of ${name}`} disabled={running.isCancelled} onClick={cancelDownload}>Cancel</button>
        </Row>
        <Meter label={`Download of ${name}`} part={percent} total={100} />
      </>
    );
  }
  return (
    <Row label={label} note={trouble ? <>{facts} <span className="is-trouble" role="alert">{trouble}</span></> : facts}>
      {isInstalled
        ? <Use id={id} name={name} isActive={isChosen} onUse={() => changeVoice({ engine: "local", model: id })} />
        : (
          <button
            type="button" className="pill" data-use-model={id} aria-label={trouble ? `Try ${name} again` : `Download ${name}`}
            disabled={"reason" in fits || running !== null} onClick={() => void downloadAndChoose(id)}
          >
            {trouble ? "Try again" : "Download"}
          </button>
        )}
    </Row>
  );
}

const WHERE: readonly Choice<"file" | "server">[] = [{ value: "file", label: "File or folder" }, { value: "server", label: "Speech server" }];
type CustomId = (typeof WHERE)[number]["value"];

/** As `local` in src-tauri/src/voice.rs, which never sends speech to another computer. */
function isOnThisComputer(address: string) {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "http:" && (hostname === "localhost" || hostname === "[::1]" || /^127(\.\d+){3}$/.test(hostname));
  } catch {
    return false;
  }
}

/** A folder or a file is copied from its path, and a speech server is only an address. Both then stand in the list. */
function CustomModel({ voice, editing, onClose }: { voice: VoiceConfig; editing: CustomId | null; onClose: () => void }) {
  const [kind, setKind] = useState<CustomId>(editing ?? "file");
  const [path, setPath] = useState(voice.modelPath);
  const [program, setProgram] = useState(voice.whisperPath);
  const [address, setAddress] = useState(voice.serverUrl);
  const [model, setModel] = useState(voice.serverModel);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const useFile = async () => {
    if (!path.trim()) return setTrouble("Type the path of the model");
    setBusy(true);
    setTrouble(undefined);
    try {
      changeVoice({ whisperPath: program.trim() });
      await useExisting(path.trim());
      changeVoice({ engine: "local" });
      onClose();
    } catch (error) {
      setTrouble(troubleOf(error));
      setBusy(false);
    }
  };
  const useServer = () => {
    if (!isOnThisComputer(address.trim())) return setTrouble("Use an http address on this computer, such as http://127.0.0.1:8080/inference.");
    changeVoice({ engine: "local", model: "server", serverUrl: address.trim(), serverModel: model.trim() });
    onClose();
  };
  const pick = (next: CustomId) => {
    setKind(next);
    setTrouble(undefined);
  };
  return (
    <Sheet
      title={editing ? "Edit your model" : "Add your own model"} confirm={busy ? "Adding" : editing ? "Save model" : "Add model"} disabled={busy}
      onSubmit={() => (kind === "server" ? useServer() : void useFile())} onCancel={onClose}
    >
      <div className="s-field">
        <span className="s-label">Where is it?</span>
        <Levels label="Where is the model?" name="custom-kind" choices={WHERE} value={kind} onPick={pick} />
      </div>
      {kind === "file" ? (
        <>
          <SettingField label="Path of the model" note="A whisper.cpp model file, or a folder with one of the models in the list" trouble={trouble}>
            {(ids) => <input {...ids} type="text" name="path" autoFocus spellCheck={false} placeholder="/home/you/models/ggml-base.bin" value={path} onChange={({ target }) => setPath(target.value)} />}
          </SettingField>
          <SettingField label="whisper-cli program">
            {(ids) => <input {...ids} type="text" name="whisperPath" spellCheck={false} placeholder="Skydocked finds it if it is installed" value={program} onChange={({ target }) => setProgram(target.value)} />}
          </SettingField>
        </>
      ) : (
        <>
          <SettingField label="Address on this computer" note="Any server on this computer that takes OpenAI transcription requests" trouble={trouble}>
            {(ids) => <input {...ids} type="text" name="serverUrl" autoFocus spellCheck={false} placeholder="http://127.0.0.1:8080/inference" value={address} onChange={({ target }) => setAddress(target.value)} />}
          </SettingField>
          <SettingField label="Model name">
            {(ids) => <input {...ids} type="text" name="serverModel" spellCheck={false} placeholder="The server chooses when this is empty" value={model} onChange={({ target }) => setModel(target.value)} />}
          </SettingField>
        </>
      )}
    </Sheet>
  );
}

const isChosen = (voice: VoiceConfig, model: string) => voice.engine === "local" && voice.model === model;

const OWN_NAMES: Readonly<Record<string, string>> = { file: "Your whisper.cpp file", server: "Your speech server" };

/** What the user added. Each kind has one place in the saved settings. */
const customOf = (voice: VoiceConfig) => [
  ...(voice.modelPath ? [{ id: "file" as const, name: "Your whisper.cpp file", note: voice.modelPath }] : []),
  ...(voice.serverUrl || isChosen(voice, "server") ? [{ id: "server" as const, name: "Your speech server", note: voice.serverUrl || "No address yet" }] : []),
];

type Cloud = SpeechProvider & { id: CloudProvider };
const isCloud = (provider: SpeechProvider): provider is Cloud => CLOUD_PROVIDERS.some((id) => id === provider.id);

function CloudRow({ provider: { id, key, model }, voice, onChange }: { provider: Cloud; voice: VoiceConfig; onChange: () => void }) {
  const name = CLOUD_NAMES[id];
  const isReady = key?.configured ?? false;
  const sends = `Sends each recording to ${name}.`;
  const changed = () => {
    onChange();
    void providers.load();
  };
  return (
    <OnlineRow
      name={name} note={`${model}. ${sends}`} sends={sends} shared={sharedBy(id)} status={key ?? undefined} isReady={isReady} data={{ "data-cloud-key": id }}
      onSave={async (value) => {
        await shell.saveSpeechKey(id, value);
        if (id !== "openai") void lookAgainAt(id);
        changed();
      }}
      onDelete={async () => {
        await shell.deleteSpeechKey(id);
        changed();
      }}
      onDeleted={() => { if (id !== "openai") void afterRemoving(id); }}
    >
      {(isReady || voice.engine === id) && <Use id={id} name={name} isActive={voice.engine === id} onUse={() => changeVoice({ engine: id })} />}
    </OnlineRow>
  );
}

const LANGUAGE_NAMES: Readonly<Record<VoiceConfig["language"], string>> = { en: "English", es: "Spanish", de: "German", fr: "French" };
const LANGUAGE_CHOICES = LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value] }));

interface InUseProps extends Pick<ReturnType<typeof useVoiceStatus>, "status" | "trouble" | "isChecking"> {
  voice: VoiceConfig;
  isOpen: boolean;
  onFlip: () => void;
}
/** The model in use and whether it can hear now. */
function InUse({ voice, status, trouble, isChecking, isOpen, onFlip }: InUseProps) {
  const isReady = status?.engine.state === "ready";
  const cloud = cloudNameOf(voice);
  const name = cloud ?? modelOf(voice.model)?.name ?? OWN_NAMES[voice.model];
  const use = cloud ? `Sends each recording to ${cloud}. The first dictation shows whether the key works.` : "Turns your speech into text on this computer, for dictation and for calls";
  const missing = name ? status?.engine.detail : "Dictation and calls need one. Choose it from the list.";
  const change = name ? "Change" : "Choose";
  return (
    <>
      <Row label={name ?? "No model chosen"} note={trouble ?? (isReady || isChecking ? use : missing)}>
        <span data-check="voice" data-state={isChecking ? undefined : isReady ? "ready" : "missing"}>
          <Status kind={isChecking ? undefined : isReady ? "on" : "ask"}>{isChecking ? "Checking" : isReady ? (cloud ? "Key saved" : "Ready") : "Not ready"}</Status>
        </span>
        <button
          type="button" className="pill" data-action="change-speech-model" aria-expanded={isOpen}
          aria-label={isOpen ? "Close the list of speech models" : `${change} the speech model`} onClick={onFlip}
        >
          {isOpen ? "Close list" : change}
        </button>
      </Row>
      {isChosen(voice, "canary-180m") && (
        <PickRow
          label="Spoken language" name="voiceLanguage" note="Canary needs to know what you speak" choices={LANGUAGE_CHOICES} value={voice.language}
          onPick={(language) => changeVoice({ language })}
        />
      )}
    </>
  );
}

export function Models({ voice }: { voice: VoiceConfig }) {
  const { askAgain, ...status } = useVoiceStatus(speechEngine(voice));
  const cloud = useAnswer(shell.speechProviders);
  const downloading = useStore(downloads, ({ running }) => running?.id);
  const [isOpen, setOpen] = useState(() => (voice.engine === "local" && !voice.model) || downloading !== undefined);
  useEffect(askAgain, [askAgain, downloading]);
  const { askAgain: readKeys } = cloud;
  const keysChanged = useCallback(() => {
    readKeys();
    askAgain();
  }, [readKeys, askAgain]);
  return (
    <Section title="Speech model">
      {cloud.trouble && <Tell kind="bad">Skydocked could not read your saved keys. Online models may not work until it can. {cloud.trouble}</Tell>}
      <InUse voice={voice} {...status} isOpen={isOpen} onFlip={() => setOpen(!isOpen)} />
      {isOpen && <ModelList voice={voice} installed={status.status?.installed ?? []} online={(cloud.value ?? []).filter(isCloud)} onKeys={keysChanged} />}
    </Section>
  );
}

interface ModelListProps {
  voice: VoiceConfig;
  installed: readonly string[];
  online: readonly Cloud[];
  onKeys: () => void;
}
function ModelList({ voice, installed, online, onKeys }: ModelListProps) {
  const computer = useAnswer(shell.detectHardware);
  const downloading = useStore(downloads, ({ running }) => running?.id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [custom, setCustom] = useState<{ readonly editing: CustomId | null } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const openCustom = (from: HTMLElement, editing: CustomId | null) => {
    opener.current = from;
    setCustom({ editing });
  };
  const closeCustom = () => {
    setCustom(null);
    opener.current?.focus();
  };
  const hardware = computer.value ?? UNKNOWN;
  const recommended = computer.value ? recommend(computer.value, navigator.language) : undefined;
  const words = query.toLowerCase().split(/\s+/);
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const shown = MODELS.filter((model) => model.id === downloading
    || (FILTERS[filter].keeps(model, installed) && matches(`${model.name} ${model.family} ${model.languages} local`)),
  ).toSorted((a, b) => Number(b === recommended) - Number(a === recommended));
  const own = customOf(voice).filter(({ name, note }) => (filter === "all" || filter === "downloaded") && matches(`${name} ${note} custom local`));
  const clouds = filter === "all" ? online.filter(({ id, model }) => matches(`${CLOUD_NAMES[id]} ${model} online cloud`)) : [];
  return (
    <div className="s-drawer" role="group" aria-label="Speech models">
      <div className="s-bar">
        <Finder label="Search models" value={query} onType={setQuery} />
        <PickButton label="Show" name="voice-filter" choices={FILTER_CHOICES} value={filter} onPick={setFilter} />
        <button type="button" className="pill" data-action="add-custom-model" onClick={({ currentTarget }) => openCustom(currentTarget, null)}><Icon name="plus" size={16} />Add your own</button>
      </div>
      {custom && <CustomModel key={custom.editing} voice={voice} editing={custom.editing} onClose={closeCustom} />}
      <p className="s-about">
        {computer.trouble ?? (computer.value ? `This computer: ${describe(computer.value)}.${recommended ? ` ${recommended.name} fits it best.` : ""}` : "Reading the hardware…")}
      </p>
      {own.map(({ id, name, note }) => (
        <Row key={id} label={<>{name}<Chip>Custom</Chip></>} note={note}>
          <button type="button" className="pill" aria-label={`Edit ${name}`} onClick={({ currentTarget }) => openCustom(currentTarget, id)}>Edit</button>
          <Use id={id} name={name} isActive={isChosen(voice, id)} onUse={() => changeVoice({ engine: "local", model: id })} />
        </Row>
      ))}
      {shown.map((model) => (
        <ModelRow
          key={model.id} model={model} hardware={hardware} isRecommended={model === recommended}
          isInstalled={installed.includes(model.id)} isChosen={isChosen(voice, model.id)}
        />
      ))}
      {clouds.map((provider) => <CloudRow key={provider.id} provider={provider} voice={voice} onChange={onKeys} />)}
      {!shown.length && !own.length && !clouds.length && <None>No model matches. Clear the search or show all models.</None>}
    </div>
  );
}
