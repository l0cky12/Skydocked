// What the mock-up remembers. Every control reads and writes `V` by its name.
export const V = {
  page: "general", sub: null, deep: null, item: null, sure: null, q: "",
  theme: "light", accent: "bot", density: "cozy",
  spell: true, wrap: true, send: "Enter",
  suggest: true, dismissed: true,
  layout: "Palette", shortcut: "Ctrl Shift Space", shortcutState: "set", tray: true, login: false, startVoice: false, keyset: "Super Space",
  control: true, controlColor: "blue", customColor: "#3367d6",
  notify: true, sound: true,
  debug: false, reports: false, channel: "Stable", autoUpdate: true, update: "ready",
  mic: 0, micOrder: ["Desk microphone", "Laptop microphone", "Headset"], micTest: null,
  speech: "parakeet", speechHave: ["parakeet", "whisper-small"], speechBusy: {}, speechFilter: "All models", speechAll: false, speechQ: "", speechKeys: ["deepgram"], spokenLang: "English", speechCustom: [],
  words: ["Skydocked", "Marlow", "Okafor"], shared: ["Harbor Hall"], wordsDraft: "", sharedDraft: "",
  cleanup: false, cleanupText: "", cleanupModel: "Automatic", cleanupEffort: "Low", cue: "scratch that, sorry",
  playButton: true, voice: "kokoro", voiceHave: ["kokoro", "system"], voiceBusy: {}, voiceKeys: [], voiceAll: false, hearing: null,
  offlineCalls: false, callsReady: true, callPrivacy: "Keep a transcript",
  mode: "auto", reviewer: "Automatic", ruleKind: "ask", ruleDraft: "", ruleEdit: null, oldRules: ["files", "slack"],
  atLimit: "stop", group: "source", day: null, usageProvider: null, usageAll: false,
  route: false, homeWay: "sync", signUp: false, signUser: "", signPass: "",
  find: "", allProviders: false,
  memQ: "", memKind: "all", memMode: "list", memPicked: [],
};
export const facts = {
  // The bar outside the app sets these, so that each state can be seen.
  where: "desktop", data: "ready", vault: "open", mic: "ok", provider: "connected", boxes: "some", rules: "some", cloud: "in", sync: "off", memory: "some", usage: "some", hypr: false, people: "everyday",
};
export const start = structuredClone(V);
/** A name that changes to a hard one when the bar asks for the worst case. */
export const worst = () => facts.people === "worst";
