import { gapIn } from "../core/activity";
import type { Bot, Item } from "../core/types";
import { createStore, useStore } from "../lib/store";
import { endVoiceChat, focusComposer, isReady, selectBot, startVoiceChat, toggleMute } from "../ui/actions";
import { menuOpen } from "../ui/overlay-state";
import { providers } from "../ui/models";
import { params } from "../ui/params";
import { core, currentBot, refreshSaved, view } from "../ui/session";
import { QUICK_LAYOUTS, shell } from "./bridge";
import { reportQuickChatRead, watchStatus } from "./desktop";

export const quickLayout = QUICK_LAYOUTS.find((layout) => layout === params.quick);

const palette = createStore({ talking: params.bot !== null, opening: false });
export const useTalking = () => useStore(palette, ({ talking }) => talking);
export const setTalking = (talking: boolean) => palette.set({ talking });

export const listed = (bots: readonly Bot[]) => bots.filter((bot) => !bot.hidden);

export function chooseBot(botId: string) {
  selectBot(botId);
  focusComposer();
}

export function stepBot(by: 1 | -1) {
  const bots = listed(core.snapshot().bots);
  const at = bots.findIndex((bot) => bot.id === currentBot()?.id);
  const next = bots.at((at + by) % bots.length);
  if (next) chooseBot(next.id);
}

export function openInApp() {
  const bot = currentBot();
  if (bot) void shell.openMain(bot.id);
}

export function lastExchange(items: readonly Item[]): readonly Item[] {
  const asked = items.findLastIndex((item) => item.kind === "text" && item.from === "user");
  return items.slice(asked);
}

export function onQuickKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || menuOpen()) return;
  const run = {
    Escape: () => void shell.hideQuickChat(),
    "Alt ArrowUp": () => stepBot(-1),
    "Alt ArrowDown": () => stepBot(1),
    "Ctrl o": openInApp,
    "Ctrl d": view.get().voiceChat ? () => void (event.repeat || toggleMute()) : undefined,
  }[`${event.ctrlKey ? "Ctrl " : ""}${event.altKey ? "Alt " : ""}${event.key}`];
  if (!run) return;
  event.preventDefault();
  run();
}

function reportReads() {
  let reported: string | null | undefined;
  const report = () => {
    const { talking, opening } = palette.get();
    const reading = document.hasFocus() && !opening && (talking || quickLayout !== "palette");
    const bot = reading ? currentBot() : undefined;
    const read = bot && gapIn(core.snapshot().conversations[bot.id]) === null ? bot.id : null;
    if (read === reported) return;
    reported = read;
    void shell.lookingAt(read);
    reportQuickChatRead(read);
  };
  core.subscribe(report);
  view.subscribe(report);
  palette.subscribe(report);
  addEventListener("focus", report);
  addEventListener("blur", report);
  report();
}

let openings = 0;
/** The opening that is on the screen. The page starts with its window on the screen. */
let shown: number | null = 0;

/** Each opening starts at most one call, and none while another call, dictation or test has the microphone. */
function callOnOpening(opening: number) {
  const isWanted = () => shown === opening;
  const { prefs, voiceChat } = view.get();
  if (!prefs.voiceOnPoint || voiceChat) return;
  const begin = async () => {
    if (isWanted() && await shell.canStartQuickCall() && isWanted()) startVoiceChat(isWanted);
  };
  const isLoaded = () => {
    const bot = currentBot();
    return bot !== undefined && isReady(bot.id);
  };
  if (isLoaded()) return void begin();
  const stop = core.subscribe(() => {
    if (isWanted() && !isLoaded()) return;
    stop();
    void begin();
  });
}

function onHidden() {
  shown = null;
  endVoiceChat();
}

/** The list of Bots hides the question that the call waits for. */
function showQuestions() {
  let last = view.get().callStatus;
  view.subscribe(() => {
    const { callStatus } = view.get();
    if (callStatus !== last && callStatus === "Review in chat") setTalking(true);
    last = callStatus;
  });
}

let lastOpening = Promise.resolve();

/** Two reads of the disk can finish in either order, so each opening waits for the one before it. */
function onOpened(botId: string | null) {
  /** The window only hides between uses, and a provider can change in the meantime. */
  void providers.load();
  const opening = ++openings;
  const isNewest = () => opening === openings;
  shown = opening;
  const open = async () => {
    if (!isNewest()) return;
    try {
      await refreshSaved();
      if (!isNewest()) return;
      setTalking(botId !== null);
      const bot = botId ?? currentBot()?.id;
      if (bot) chooseBot(bot);
      callOnOpening(opening);
    } finally {
      if (isNewest()) palette.set({ opening: false });
    }
  };
  palette.set({ opening: true });
  lastOpening = lastOpening.then(open, open);
}

export async function runQuickChat(started: Promise<void>) {
  await shell.onQuickChatOpened(onOpened);
  await shell.onQuickChatHidden(onHidden);
  await watchStatus();
  await started;
  const bot = currentBot();
  if (bot) chooseBot(bot.id);
  reportReads();
  showQuestions();
  // An opening during the start could not know the setting yet.
  if (shown !== null) callOnOpening(shown);
}
