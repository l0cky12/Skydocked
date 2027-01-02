// What the mock-up remembers. Every control reads and writes `V` by its name.
export const V = {
  page: "general", sub: null, deep: null, item: null, sure: null, q: "",
  theme: "light", accent: "bot", density: "cozy",
  spell: true, wrap: true, send: "Enter",
  suggest: true, dismissed: true,
  layout: "Palette", shortcut: "Ctrl Shift Space", shortcutState: "set", shortcutErr: "", tray: true, login: false, startVoice: false, keyset: "Super Space",
  control: true, controlColor: "blue", customColor: "#3367d6",
  notify: true, sound: true,
  debug: false, reports: false, channel: "Stable", autoUpdate: true, update: "ready", updatePart: 40, diagOn: true, bugText: "", reportSent: false, postFail: false,
  backupAs: "html", backupBot: null, copyOpen: null, exportBig: false, setupModel: "Automatic", setupPlan: "Not sure", ollama: "", ollamaPart: 0, allChanges: "", callTrouble: false,
  mic: 0, micOrder: ["Desk microphone", "Laptop microphone", "Headset"], micTest: null,
  speech: "parakeet", speechHave: ["parakeet", "whisper-small"], speechBusy: {}, speechFilter: "All models", speechAll: false, speechQ: "", speechKeys: ["deepgram"], spokenLang: "English", speechCustom: [],
  words: ["Skydocked", "Marlow", "Okafor"], shared: ["Harbor Hall"], wordsDraft: "", sharedDraft: "",
  cleanup: false, cleanupText: "", cleanupModel: "Same as the chat", customEdit: null, catalog: "", cleanupEffort: "Low", cue: "scratch that, sorry",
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
  where: "desktop", data: "ready", save: "works", update: "ready", vault: "open", mic: "ok", provider: "connected", boxes: "some", rules: "some", cloud: "in", sync: "off", memory: "some", usage: "some", hypr: false, people: "everyday",
};
// What people type into the forms. Each form clears its own fields when it opens.
for (const k of "Err Name Pass1 Pass2 Max Site Pass When User Text Service Folder Fact At Zip Run Pem Kind Import Args About Street Street2 Region Exp DropCode Country Code City BillStreet BillCity Key Token Node Store Image Net Tail Accent KeyVar Env".split(" ")) V[`f${k}`] = "";
Object.assign(V, { fSame: true, fTrust: false });
export const start = structuredClone(V);
/** A name that changes to a hard one when the bar asks for the worst case. */
export const worst = () => facts.people === "worst";
