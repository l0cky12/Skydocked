import { firstVoice } from "../../core/voice/config";
import { isNative } from "../../native/bridge";
import { build } from "../../ui/build";
import { useView } from "../../ui/session";
import { Page, Tell } from "./setting-parts";
import { Row, Section, setPref, SwitchRow } from "./setting-rows";
import { CleanupSettings } from "./voice-cleanup";
import { Dictionaries } from "./voice-dictionary";
import { Microphones } from "./voice-microphones";
import { Models } from "./voice-models";
import { ReadAloudSettings } from "./voice-read-aloud";

const READY = "Calls connect at once. Between calls the microphone is open but does not record. Uses up to 900 MB of memory.";

function Calls() {
  const offline = useView((v) => v.prefs.offlineCalls ?? false);
  const ready = useView((v) => v.prefs.readyCalls);
  return (
    <Section title="Calls" about="Changes to the speech model, the microphone order and offline calls apply from your next call.">
      <SwitchRow
        label="Offline calls only" note="Uses speech and voices on this computer and an Ollama model. Your Bots cannot use tools during these calls."
        on={offline} onToggle={() => setPref("offlineCalls", !offline)}
      />
      <SwitchRow
        label="Keep calls ready" note={ready ? READY : `Calls take a few seconds to connect${ready === undefined ? ". Turns on with your first call." : ""}`}
        on={ready ?? false} onToggle={() => setPref("readyCalls", !ready)}
      />
      <Row label="Call privacy" note={offline
        ? "What you say stays out of the chat. Your local model writes a report, and the words are then deleted. If it still works when you hang up, its answer comes in the chat. If you switch to a hosted bot later, it can receive the report."
        : "Calls use the speech model above. What you say stays out of the chat. The bot writes a report, and the words are then deleted. If it still works when you hang up, its answer comes in the chat. Approve tools in the chat."} />
    </Section>
  );
}

export function Voice({ find }: { find?: string | undefined }) {
  const voice = useView((v) => v.prefs.voice ?? firstVoice);
  return (
    <Page title="Voice">
      {build.localVoice ? <Microphones saved={voice.microphones} /> : (
        <Section title="Microphone"><Tell>Your browser chooses the microphone and asks you the first time. To set an order, use the desktop app.</Tell></Section>
      )}
      {build.localVoice ? <Models voice={voice} /> : (
        <Section title="Speech model"><Tell>Speech models need the desktop app. In the browser, dictation is only simulated.</Tell></Section>
      )}
      <ReadAloudSettings startsOpen={find === "read-aloud"} />
      {isNative && <Calls />}
      <Dictionaries />
      <CleanupSettings />
    </Page>
  );
}
