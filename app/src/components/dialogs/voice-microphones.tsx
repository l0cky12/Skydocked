import { useEffect, useRef, useState } from "react";
import { moveMicrophone, rankMicrophones, type Microphone, type RankedMicrophone } from "../../core/voice/microphones";
import { shell } from "../../native/bridge";
import { TEST_SECONDS, testMicrophone, type MicrophoneTest, type TestStep } from "../../native/microphone-test";
import { useView } from "../../ui/session";
import { changeVoice } from "../../ui/voice";
import { cssVars } from "../Avatar";
import { Icon } from "../Icon";
import { IconButton, Status, Tell } from "./setting-parts";
import { Row, Section } from "./setting-rows";
import { useAnswer } from "./voice-state";
import "./voice-extras.css";

const STATE_NAMES: Readonly<Record<RankedMicrophone["state"], string>> = { "in-use": "In use", connected: "Connected", missing: "Not connected" };
const NONE: readonly Microphone[] = [];

type Test =
  | { readonly step: "idle" | "done" }
  | { readonly step: "failed"; readonly reason: string }
  | TestStep;

const noteOf = (test: Test) => {
  switch (test.step) {
    case "opening": return "Opening the microphone…";
    case "recording": return `Say something. It stops by itself after ${TEST_SECONDS} seconds.`;
    case "loading": return "Preparing the sound…";
    case "playing": return "Playing back what you said";
    case "done": return "That was you. If it sounded clear, you are ready.";
    case "failed": return <span className="is-trouble" role="alert">{test.reason}</span>;
    case "idle": return `Records ${TEST_SECONDS} seconds and plays them back. The sound stays on this computer and is not kept.`;
  }
};

const BARS = Array.from({ length: 48 }, (_, index) => cssVars({
  "--h": (0.2 + 0.8 * Math.abs(Math.sin(index * 1.3) * Math.cos(index * 0.5))).toFixed(2),
  "--d": `${-(index * 91) % 700}ms`,
}));

function TestRow({ microphones }: { microphones: readonly string[] }) {
  const calling = useView((v) => v.voiceChat !== null);
  const [test, setTest] = useState<Test>({ step: "idle" });
  const running = useRef<MicrophoneTest>(null);
  useEffect(() => () => running.current?.cancel(), []);
  const isRunning = test.step === "opening" || test.step === "recording" || test.step === "loading" || test.step === "playing";
  const start = () => {
    running.current = testMicrophone(microphones, {
      onStep: (step) => setTest((last) => step ?? { step: last.step === "playing" ? "done" : "idle" }),
      onTrouble: (reason) => setTest({ step: "failed", reason }),
    });
  };
  return (
    <>
      <Row label="Test microphone" note={calling ? "End the call before testing the microphone" : noteOf(test)}>
        <button
          type="button" className="pill" data-action="test-microphone" disabled={calling || test.step === "opening" || test.step === "loading"}
          onClick={() => (isRunning ? running.current?.next() : start())}
        >
          {!isRunning && <Icon name="mic" size={16} />}
          {isRunning ? "Stop" : test.step === "done" ? "Test again" : "Test"}
        </button>
      </Row>
      {test.step === "recording" && <div className="s-level" aria-hidden="true">{BARS.map((style, index) => <i key={index} style={style} />)}</div>}
    </>
  );
}

export function Microphones({ saved }: { saved: readonly Microphone[] }) {
  const { value, trouble, askAgain } = useAnswer(shell.listMicrophones);
  const ranked = rankMicrophones(saved, value ?? NONE);
  const move = (from: number, by: 1 | -1) => changeVoice({ microphones: moveMicrophone(ranked, from, by) });
  const lookAgain = <button type="button" className="pill" data-action="refresh-microphones" onClick={askAgain}>Look again</button>;
  const isMissing = value?.length === 0;
  return (
    <Section title="Microphone">
      {trouble && <Tell kind="bad" side={lookAgain}>{trouble} The system chooses the microphone for now.</Tell>}
      {isMissing && <Tell kind="bad" side={lookAgain}>No microphone was found. Connect one, then look again.</Tell>}
      {!isMissing && <TestRow microphones={saved.map(({ id }) => id)} />}
      {value && ranked.length > 0 && (
        <>
          <Row label="Priority" note="Skydocked records with the first one that is connected, or with the next one if it does not open">
            {!isMissing && <IconButton icon="refresh" label="Look for microphones again" data-action="refresh-microphones" onClick={askAgain} />}
          </Row>
          <ol className="s-order" aria-label="Microphones in order">
            {ranked.map(({ id, name, state }, index) => (
              <li key={id} data-microphone={id}>
                <span className="s-number">{index + 1}</span>
                <span className="s-name">{name}</span>
                <Status kind={state === "in-use" ? "on" : undefined}>{STATE_NAMES[state]}</Status>
                <IconButton small icon="chevronUp" label={`Move ${name} up`} title="Move up" disabled={index === 0} onClick={() => move(index, -1)} />
                <IconButton small icon="chevronDown" label={`Move ${name} down`} title="Move down" disabled={index === ranked.length - 1} onClick={() => move(index, 1)} />
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}
