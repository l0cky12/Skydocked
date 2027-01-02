import { V, facts, worst } from "../state.js";
import { acts, btn, esc, field, finder, ib, icon, later, meter, pick, row, say2, section, seg, sheet, status, sure, toast, toggle, way } from "../kit.js";

const WANT = "Recommended";
export const SPEECH = [
  ["parakeet", "Parakeet v3", "25 European languages. High accuracy, fast. 672 MB.", "fast exact many", WANT], ["parakeet-2", "Parakeet v2", "English. High accuracy, fast. 661 MB.", "fast exact"], ["canary", "Canary 180M Flash", "English, Spanish, German and French. Good accuracy, fast. 207 MB.", "fast many"],
  ["moonshine-base", "Moonshine Base", "English. Fair accuracy, fast. 141 MB.", "fast"], ["moonshine-tiny", "Moonshine Tiny", "English. Basic accuracy, fast. 44 MB.", "fast"], ["whisper-turbo", "Whisper Large v3 Turbo", "99 languages. High accuracy, slow. 1.0 GB.", "exact many"], ["whisper-small", "Whisper Small", "99 languages. Good accuracy. 375 MB.", "many"],
  ["deepgram", "Deepgram nova-3", "Sends each recording to Deepgram", "online exact many", "Online"], ["openai", "OpenAI gpt-transcribe", "Sends each recording to OpenAI", "online exact many", "Online"], ["xai", "xAI voice-transcribe 2.0", "Sends each recording to xAI", "online", "Online"], ["elevenlabs", "ElevenLabs scribe v2", "Sends each recording to ElevenLabs", "online exact many", "Online"],
];
const SHOW = { "All models": () => true, Faster: (m) => /fast/.test(m[3]), "More accurate": (m) => /exact/.test(m[3]), Multilingual: (m) => /many/.test(m[3]), Downloaded: (m) => V.speechHave.includes(m[0]) };
export const VOICES = [
  ["kokoro", "Kokoro", "Natural voices on this computer. 340 MB.", WANT], ["piper", "Piper", "Light voices for a slower computer. 64 MB.", ""], ["system", "System voice", "Comes with this computer", ""],
  ["xai-voice", "xAI", "$4.20 for a million characters. Sends each reply to xAI.", "Online"], ["gemini-voice", "Gemini", "About $10 for a million characters. Sends each reply to Google.", "Online"], ["eleven", "ElevenLabs", "From your ElevenLabs plan. Sends each reply to ElevenLabs.", "Online"], ["deepgram-voice", "Deepgram", "$30 for a million characters. Sends each reply to Deepgram.", "Online"],
];
const chip = (t) => (t ? ` <em class="chip-s">${t}</em>` : "");
const everyModel = () => [...SPEECH, ...V.speechCustom];
const desktop = () => facts.where === "desktop";

/** One list for speech and for voices. They differ in their name, their data and what Use does. */
function models(list, kind) {
  const used = V[kind], have = V[`${kind}Have`], busy = V[`${kind}Busy`], keyed = V[`${kind}Keys`];
  return list.map(([id, name, note, , tag0], i) => {
    const tag = kind === "voice" ? list[i][3] : tag0, online = tag === "Online", got = online ? keyed.includes(id) : have.includes(id) || tag === "Custom", part = busy[id];
    const ctl = part === "failed" ? btn("Try again", "fetch", `${kind}:${id}`, { name: `Try ${name} again` }) : part !== undefined ? btn("Cancel", "stopFetch", `${kind}:${id}`, { name: `Cancel the download of ${name}` })
      : used === id ? status("In use", "on") : got ? btn("Use", "useModel", `${kind}:${id}`, { name: `Use ${name}` }) : online ? btn("Add key", "sub", `key:${kind}:${id}`, { name: `Add a key for ${name}` }) : btn("Download", "fetch", `${kind}:${id}`, { name: `Download ${name}` });
    const gone = got && used !== id && id !== "system" ? ib("trash", online ? `Remove the key for ${name}` : `Remove ${name}`, "sure", `drop:${kind}:${id}`) : "";
    return row(name, part === "failed" ? '<span class="err">The download stopped or arrived damaged. Nothing was installed. Check your connection, then try again.</span>' : part !== undefined ? `Downloading, ${part}%` : note, gone + (tag === "Custom" ? btn("Edit", "editCustom", id, { name: `Edit ${name}` }) : "") + ctl, { k: `model-${id}`, tag: chip(tag) })
      + (typeof part === "number" ? meter(`Download of ${name}`, part, 100) : "")
      + (V.sub === `key:${kind}:${id}` ? sheet(`Key for ${name}`, field("API key", "keyDraft", { type: "password", need: true, note: `Skydocked keeps it in your Vault. ${note}.`.replace("..", ".") }), "saveKey", "Save key", { cancel: "back" }) : "")
      + (V.sure === `drop:${kind}:${id}` ? sure(online ? `Remove the key for ${name}?` : `Remove ${name} from this computer? You can download it again.`, "Remove", "dropModel", `${kind}:${id}`) : "");
  }).join("");
}

function microphone() {
  const names = worst() ? ["Logitech StreamCam Pro 4K Ultra Wide Conference Microphone Array (USB Audio Device #2)", ...V.micOrder.slice(1)] : V.micOrder;
  if (!desktop()) return section("Microphone", say2("info", "Your browser chooses the microphone and asks you the first time. To set an order, use the desktop app."));
  if (facts.mic === "none") return section("Microphone", `<div data-place="Test microphone" data-k="test-microphone">${say2("bad", "No microphone was found. Connect one, then look again.", btn("Look again", "lookMic"))}</div>`);
  const blocked = facts.mic === "blocked", t = V.micTest;
  const say = { open: "Opening the microphone…", hear: "Say something. It stops by itself after 10 seconds.", play: "Playing back what you said", done: "That was you. If it sounded clear, you are ready.", fail: "No sound came in. Check that the microphone is not muted." }[t] ?? "Records 10 seconds and plays them back. The sound stays on this computer and is not kept.";
  const test = row("Test microphone", say, t === "hear" || t === "play" || t === "open" ? btn("Stop", "testMic", "stop") : btn(t === "done" ? "Test again" : "Test", "testMic", "go", { name: "Test microphone", off: blocked, ic: "mic" }), { state: t === "hear" ? "live" : "" })
    + (t === "hear" ? `<div class="level" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i style="--h:${(0.2 + 0.8 * Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.5))).toFixed(2)};--d:${-(i * 91) % 700}ms"></i>`).join("")}</div>` : "");
  return section("Microphone", (blocked ? say2("bad", "Skydocked may not use your microphone. Allow it in your computer’s privacy settings, then look again.", btn("Look again", "lookMic")) : "") + test
    + row("Priority", "Skydocked records with the first one that is connected", ib("refresh", "Look for microphones again", "lookMic"))
    + `<ol class="order" aria-label="Microphones in order">${names.map((m, i) => `<li data-k="mic-${i}"><span class="n">${i + 1}</span><span class="l">${esc(m)}</span>${i === 2 ? status("Not connected") : i === 0 && !blocked ? status("In use", "on") : status(blocked ? "Blocked" : "Connected")}${ib("chevronUp", `Move ${m} up`, "moveMic", `${i}:-1`, { off: !i, sm: true, tip: "Move up" })}${ib("chevronDown", `Move ${m} down`, "moveMic", `${i}:1`, { off: i === names.length - 1, sm: true, tip: "Move down" })}</li>`).join("")}</ol>`);
}
function speech() {
  if (!desktop()) return section("Speech model", say2("info", "Speech models need the desktop app. In the browser, dictation uses the speech service of your browser."));
  const now = everyModel().find((m) => m[0] === V.speech), q = V.speechQ.toLowerCase(), hits = everyModel().filter((m) => SHOW[V.speechFilter](m) && m[1].toLowerCase().includes(q));
  return section("Speech model", (facts.data === "error" ? say2("bad", "Skydocked could not read your saved keys. Online models may not work until it can.") : "") +
    row(now[1], now[4] === "Online" ? now[2] : "Turns your speech into text on this computer, for dictation and for calls", `${facts.data === "loading" ? status("Checking") : status("Ready", "on")}${btn(V.speechAll ? "Close list" : "Change", "flip", "speechAll", { name: V.speechAll ? "Close the list of speech models" : "Change the speech model" })}`, { k: "speech-in-use" })
    + (V.speech === "canary" ? row("Spoken language", "Canary needs to know what you speak", pick("Spoken language", "spokenLang", ["English", "Spanish", "German", "French"])) : "")
    + (V.speechAll ? `<div class="drawer"><div class="bar">${finder("Search models", "speechQ")}${pick("Show", "speechFilter", Object.keys(SHOW))}${btn("Add your own", "newCustom", undefined, { ic: "plus" })}</div>${V.sub === "customModel" ? customModel() : ""}<p class="about">This computer: 8 cores, 16 GB memory. Parakeet v3 fits it best.</p>${models(hits, "speech") || `<p class="none2">No model matches. Clear the search or show all models.</p>`}</div>` : ""), { k: "models" });
}
function customModel() {
  const server = V.customKind === "server";
  return sheet(V.customEdit ? "Edit your model" : "Add your own model", `<div class="fld"><span class="lbl">Where is it?</span>${seg("Where is the model?", "customKind", [["file", "File or folder"], ["server", "Speech server"]])}</div>${server ? field("Address on this computer", "customAt", { hint: "http://127.0.0.1:8080", need: true, err: V.customErr }) + field("Model name", "customName", { need: true }) : field("Path of the model", "customAt", { hint: "/home/sam/models/ggml-base.bin", need: true, err: V.customErr }) + field("whisper-cli program", "customCli", { hint: "Skydocked finds it if it is installed" })}`, "addModel", V.customEdit ? "Save model" : "Add model", { cancel: "back" });
}
const wordList = (name, title, note) => section(title, `<form novalidate class="add-line" data-form="addWord:${name}"><label class="sr" for="f-${name}Draft">Add to ${title.toLowerCase()}</label><input type="text" id="f-${name}Draft" data-in="${name}Draft" data-f="in:${name}Draft" placeholder="Words, with commas between" value="${esc(V[`${name}Draft`])}" autocomplete="off"><button class="pill" data-f="submit:${name}">Add</button></form>${V[name].length ? `<ul class="words" aria-label="${title}">${V[name].map((w) => `<li>${esc(w)}${ib("close", `Remove ${w}`, "dropWord", `${name}:${w}`, { sm: true, tip: "Remove" })}</li>`).join("")}</ul>` : '<p class="none2">No words yet</p>'}`, { note });
function cleanup() {
  return section("Transcript cleanup", toggle("Clean up transcripts", "Fixes punctuation and slips. Sends the transcript and the nearby draft text to the cleanup model. The audio is never sent.", "cleanup")
    + (V.cleanup ? row("Instructions", "", seg("Instructions", "cleanupKind", [["built", "Built-in"], ["own", "Your own"]])) + (V.cleanupKind === "own" ? field("Your instructions", "cleanupText", { area: true, hint: "Keep my short sentences. Write numbers as digits." }) : "")
      + row("Cleanup model", "A smaller model or lower effort can speed up dictation", pick("Cleanup model", "cleanupModel", [["Same as the chat", "Same as the chat", "The model of the chat you dictate in"], "Haiku 5.5", "Sonnet 5.6", "On this computer"]) + pick("Effort", "cleanupEffort", V.cleanupModel === "Haiku 5.5" || V.cleanupModel === "On this computer" ? ["Default"] : ["Default", "Low", "Medium", "High", "Extra high", "Max"], V.cleanupModel === "Haiku 5.5" || V.cleanupModel === "On this computer" ? { value: "Default" } : {}))
      + (facts.provider === "none" ? say2("warn", "No provider is connected, so nothing can clean up your transcripts. They stay as you said them.", btn("Open Providers", "page", "providers")) : way("Manage providers", "Connect an account, or choose which models are on", "providers", { a: "page", k: "cleanup-providers" }))
      + `<div data-k="correction-cue">${field("Correction cue", "cue", { note: "“Monday, scratch that, Tuesday” becomes “Tuesday”. Separate several cues with commas." })}</div>` : ""));
}
function readAloud() {
  const now = VOICES.find((v) => v[0] === V.voice);
  return section("Read aloud",
    row(`${now[1]}`, `New Bots start with this voice. Bots that you already have keep theirs. Choose the voice of one Bot in its settings.`, btn(V.hearing ? "Stop" : "Hear it", "hear", undefined, { ic: V.hearing ? "stop" : "speaker", name: V.hearing ? "Stop the sample" : `Hear ${now[1]}` }) + btn(V.voiceAll ? "Close list" : "Change", "flip", "voiceAll", { name: V.voiceAll ? "Close the list of voices" : "Change the voice" }), { k: "voice-in-use" })
    + (V.voiceAll ? `<div class="drawer" data-k="voice-models"><p class="about">Voices on this computer need Windows on x64, or Linux on x64 or ARM64.</p>${models(VOICES, "voice")}</div>` : "")
    + toggle("Play button on replies", V.playButton ? "Play is beside Copy on each reply" : "Replies have no Play button. Calls still work.", "playButton"));
}
const calls = () => section("Calls",
  toggle("Offline calls only", "Uses speech and voices on this computer and an Ollama model. Your Bots cannot use tools during these calls.", "offlineCalls")
  + toggle("Keep calls ready", V.callsReady ? "Calls connect at once. Between calls the microphone is open but does not record. Uses up to 900 MB of memory." : "Calls take a few seconds to connect", "callsReady")
  + row("Call privacy", V.callPrivacy === "Keep a transcript" ? "The words stay in the chat. The sound is never kept." : "Nothing stays after the call ends", pick("Call privacy", "callPrivacy", ["Keep a transcript", "Keep nothing"])), { note: "Changes to the speech model, the microphone order and offline calls apply from your next call." });

export const voice = () => microphone() + speech() + readAloud() + (desktop() ? calls() : "")
  + wordList("words", "Your dictionary", "Dictation writes these words exactly as you spell them here. They stay on this device.")
  + wordList("shared", "Shared dictionary", "Saved with this workspace, so every Skydocked app that connects to it uses these words. Your own spelling goes first.")
  + cleanup();

V.cleanupKind = "built"; V.customKind = "file";
const listen = (kind) => ({ busy: V[`${kind}Busy`], have: V[`${kind}Have`] });
const loads = {};
Object.assign(acts, {
  lookMic: () => { if (facts.mic === "ok") return toast("3 microphones, 2 connected"); facts.mic = "ok"; acts.draw(); acts.bar(); toast("Microphone found"); },
  moveMic: (v) => { const [i, d] = v.split(":").map(Number), m = V.micOrder; [m[i], m[i + d]] = [m[i + d], m[i]]; acts.draw(`moveMic:${i + d}:${d}`); },
  testMic: (v) => {
    clearTimeout(loads.mic); if (v === "stop") return acts.put("micTest", null, "testMic:go:Test");
    acts.put("micTest", "open", "testMic:stop:Stop"); loads.mic = later(500, () => { acts.put("micTest", "hear"); loads.mic = later(3200, () => { if (facts.save === "fails") return acts.put("micTest", "fail", "testMic:go:Test again"); acts.put("micTest", "play"); loads.mic = later(1800, () => acts.put("micTest", "done", "testMic:go:Test again")); }); });
  },
  fetch: (v) => {
    const [kind, id] = v.split(":"), { busy, have } = listen(kind); busy[id] = 0; acts.draw(`stopFetch:${v}:Cancel`);
    loads[id] = setInterval(() => { busy[id] += 20; if (busy[id] >= 100) { clearInterval(loads[id]); delete busy[id]; have.push(id); V[kind] = id; toast("Downloaded and in use"); } acts.draw(); }, 350);
  },
  stopFetch: (v) => { const [kind, id] = v.split(":"); clearInterval(loads[id]); delete listen(kind).busy[id]; acts.draw(`fetch:${v}:Download`); },
  useModel: (v) => { const [kind, id] = v.split(":"); acts.put(kind, id); toast("In use now"); },
  dropModel: (v) => { const [kind, id] = v.split(":"); for (const k of ["Have", "Keys"]) V[kind + k] = V[kind + k].filter((x) => x !== id); if (kind === "speech") V.speechCustom = V.speechCustom.filter((m) => m[0] !== id); acts.put("sure", null); },
  saveKey: () => { const [, kind, id] = V.sub.split(":"); V[`${kind}Keys`].push(id); V[kind] = id; V.keyDraft = ""; acts.back(); toast("Key saved and in use"); },
  addModel: () => { const s = V.customKind === "server"; if (s && !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(V.customAt)) { V.customErr = "Use an address on this computer, such as http://127.0.0.1:8080."; return acts.draw("in:customAt"); } V.customErr = ""; const id = V.customEdit ?? `own-${Date.now()}`, old = V.customEdit; V.speechCustom = V.speechCustom.filter((m) => m[0] !== id); V.customEdit = null; V.speechCustom.push([id, s ? V.customName : V.customAt.split("/").pop(), s ? V.customAt : "From a file on this computer", "", "Custom"]); V.customAt = V.customName = ""; acts.back(); toast(old ? "Model saved" : "Model added"); },
  newCustom: () => { V.customEdit = null; V.customAt = V.customName = V.customErr = ""; acts.sub("customModel"); },
  editCustom: (id) => { const m = V.speechCustom.find((x) => x[0] === id), s = /^http/.test(m[2]); V.customKind = s ? "server" : "file"; V.customAt = s ? m[2] : `/home/sam/models/${m[1]}`; V.customName = m[1]; acts.sub("customModel"); V.customEdit = id; acts.draw("in:customAt"); },
  addWord: (name) => { const d = `${name}Draft`; for (const w of V[d].split(",").map((x) => x.trim()).filter(Boolean)) if (!V[name].includes(w)) V[name].push(w); V[d] = ""; acts.draw(`in:${d}`); },
  dropWord: (v) => { const i = v.indexOf(":"), name = v.slice(0, i); V[name] = V[name].filter((w) => w !== v.slice(i + 1)); acts.draw(`in:${name}Draft`); },
  hear: () => { V.hearing = !V.hearing; acts.draw(); if (V.hearing) loads.hear = later(2500, () => acts.put("hearing", null)); else clearTimeout(loads.hear); },
});
