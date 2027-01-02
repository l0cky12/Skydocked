import { useState } from "react";
import { installedGuide, type Change } from "../../native/guide";
import build from "../../native/preview-guide.json";
import { copyText, focusComposer, writeMessage } from "../../ui/actions";
import { closeDialog, toast } from "../../ui/overlay-state";
import { currentBot, uiStorage, view } from "../../ui/session";
import { None, Tell } from "./setting-parts";
import { Row, Section } from "./setting-rows";

export const guide = installedGuide(build, uiStorage);

function putInChat(prompt: string) {
  const bot = currentBot();
  if (!bot || view.get().drafts[bot.id] || view.get().recording || view.get().voiceChat) {
    toast("Open an empty chat draft first, or copy the prompt");
    return;
  }
  writeMessage(bot.id, prompt);
  closeDialog();
  requestAnimationFrame(focusComposer);
}

function Entry({ change: { title, steps, expected, prompt } }: { change: Change }) {
  return (
    <div className="s-sub update-change">
      <h3>{title}</h3>
      {steps.length > 0 && <ol className="s-list">{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>}
      {prompt ? (
        <Row label={<span className="update-prompt">“{prompt}”</span>} note={expected && `Expected result: ${expected}`}>
          <button type="button" className="pill" aria-label={`Copy prompt: ${title}`} onClick={() => void copyText(prompt, "Copied prompt")}>Copy prompt</button>
          <button type="button" className="pill" aria-label={`Use prompt: ${title}`} onClick={() => putInChat(prompt)}>Use prompt</button>
        </Row>
      ) : expected && <p className="s-about">Expected result: {expected}</p>}
    </div>
  );
}

const SHOWN = 2;

/** What changed since the last update, under the version that runs now. */
export function UpdateGuide({ version }: { version: string | null }) {
  const [all, setAll] = useState(false);
  const { changes, complete } = guide;
  const more = changes.length - SHOWN;
  return (
    <Section title={version ? `Version ${version}` : "This version"} about={complete ? "What changed since your last update" : "Recent changes"}>
      {!complete && <Tell>Skydocked could not match your previous version. These are the latest changes instead.</Tell>}
      {changes.length === 0 && <None>No user-facing changes were listed</None>}
      {(all ? changes : changes.slice(0, SHOWN)).map((change) => <Entry key={change.sha} change={change} />)}
      {more > 0 && (
        <div className="s-under">
          <button type="button" className="pill" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${more} more change${more === 1 ? "" : "s"}`}</button>
        </div>
      )}
    </Section>
  );
}
