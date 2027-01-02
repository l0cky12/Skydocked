import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { answers, emit, openUsedWindow, settled } from "./shell.mjs";
import { load } from "./vite.mjs";

const ready = ({ updates }) => updates.onmessage({ kind: "opening", lastSeq: 0 });
answers.follow = ready;
let isFree = true;
let started = [];
let stopped = [];
answers.can_start_quick_call = () => isFree;
answers.start_voice_call = ({ id }) => (started.push(id), true);
answers.stop_voice_call = ({ id }) => void stopped.push(id);
answers.open_voice_call = () => "call";
answers.voice_status = () => ({ engine: { state: "ready" } });
answers.kokoro_installed = () => true;
await openUsedWindow("?quick=palette");
// The composer and its formatted draft are not on this page.
document.querySelectorAll = () => [];
document.getElementById = (id) => (id === "overlays" ? {} : null);
globalThis.CSS = {};
globalThis.removeEventListener = () => {};
globalThis.AudioContext = class {
  async resume() {}
  async suspend() {}
  async close() {}
};

const { firstVoice } = await load("/src/core/voice/config.ts");
const used = JSON.parse(answers.load_documents().skydocked).value;
const [first, second] = used.world.bots.filter((bot) => !bot.hidden).map(({ id }) => id);

/** The main window saves the settings, and Quick Chat reads them at each opening. */
function save(prefs = {}) {
  const value = { ...used, view: { ...used.view, prefs: { ...used.view.prefs, voiceOnPoint: true, offlineCalls: true, speech: "kokoro", voice: { ...firstVoice, model: "canary-180m" }, ...prefs } } };
  answers.load_documents = () => ({ skydocked: JSON.stringify({ version: 1, value }) });
}
const hide = () => emit("quick-chat-hidden");

save();
const { currentBot, start, view } = await load("/src/ui/session.ts");
const { overlays } = await load("/src/ui/overlay-state.ts");
const { writeMessage } = await load("/src/ui/actions.ts");
const { onQuickKeyDown, runQuickChat } = await load("/src/native/quick-chat.ts");
await runQuickChat(start());
await settled();

test("the first opening, which has no event, starts a call", async () => {
  assert.equal(overlays.get().toast?.text, undefined);
  assert.equal(started.length, 1);
  assert.equal(view.get().voiceChat.botId, currentBot().id);
});

test.describe("an opening", () => {
  beforeEach(async () => {
    await hide();
    isFree = true;
    started = [];
    stopped = [];
    overlays.set({ toast: null });
    save();
  });

  test("starts one call with the chosen Bot, which ends when the window hides", async () => {
    await emit("quick-chat-opened", second);
    assert.equal(started.length, 1);
    assert.equal(view.get().voiceChat.botId, second);
    await emit("quick-chat-opened", first);
    assert.equal(started.length, 1, "a call already runs");
    await hide();
    assert.equal(view.get().voiceChat, null);
    assert.deepEqual(stopped, started);
  });

  test("starts nothing while the setting is off", async () => {
    save({ voiceOnPoint: false });
    await emit("quick-chat-opened", first);
    assert.deepEqual([started, view.get().voiceChat], [[], null]);
  });

  test("starts nothing while the main window uses the microphone", async () => {
    isFree = false;
    await emit("quick-chat-opened", first);
    assert.deepEqual([started, view.get().voiceChat, overlays.get().toast], [[], null, null]);
  });

  test("starts nothing when the window hides before the call can start", async () => {
    const answer = Promise.withResolvers();
    answers.can_start_quick_call = () => answer.promise;
    await emit("quick-chat-opened", first);
    await hide();
    answer.resolve(true);
    await settled();
    answers.can_start_quick_call = () => isFree;
    assert.deepEqual([started, view.get().voiceChat], [[], null]);
  });

  test("says why there is no call, and leaves the message field to the person", async () => {
    const usual = answers.start_voice_call;
    answers.start_voice_call = () => Promise.reject("Permission denied for the microphone");
    await emit("quick-chat-opened", first);
    answers.start_voice_call = usual;
    assert.match(overlays.get().toast.text, /Permission denied for the microphone/);
    assert.deepEqual([view.get().voiceChat, overlays.get().dialogs], [null, []]);
    writeMessage(first, "Hello");
    assert.equal(view.get().drafts[first], "Hello");
  });

  test("names a missing voice without a dialog, because Quick Chat has no Settings", async () => {
    save({ speech: "system" });
    await emit("quick-chat-opened", first);
    assert.match(overlays.get().toast.text, /downloaded voice/);
    assert.deepEqual([started, view.get().voiceChat, overlays.get().dialogs], [[], null, []]);
  });
});

test("Ctrl D mutes the call", async () => {
  save();
  await emit("quick-chat-opened", first);
  let isPrevented = false;
  onQuickKeyDown({ key: "d", ctrlKey: true, preventDefault: () => void (isPrevented = true) });
  assert.deepEqual([view.get().voiceMuted, isPrevented], [true, true]);
  await hide();
});
