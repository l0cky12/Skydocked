import { V, facts, worst } from "../state.js";
import { acts, avatar, botOf, btn, changed, code, esc, fact, field, later, lbl, pick, row, say2, section, shownBots, status, sure, toast, toggle, way } from "../kit.js";

// The pages that General leads to: backup, setup, a bug report and what changed.
const fails = () => facts.save === "fails", web = () => facts.where === "web", people = () => shownBots().filter((b) => !b.group);
let copies, chosen;
export const resetCopies = () => { copies = [{ id: "c1", bot: "marlow", count: 48, out: "2 December 2026", in: "4 December 2026" }]; chosen = null; V.copyOpen = null; V.reportSent = false; };
resetCopies();

function backup() {
  const list = people(), one = list.find((b) => b.id === V.backupBot) ?? list[0], waiting = facts.data === "loading", big = worst();
  const parts = big ? `<div class="sub" data-k="export-parts"><h3>This export is too big to import again</h3><p class="about">Import accepts up to 1,000 messages and ${web() ? 2 : 50} MB in one file. Save the parts and import each one. Parts of one conversation appear as separate read-only copies.</p>
    ${[1, 2].map((n) => row(`Part ${n} of 3`, "Can be imported again", btn(`Save part ${n}`, "say", `skydocked-backup-${n}.json saved to Downloads`))).join("")}${row("Part 3 of 3", "One message is over the limit, so this part cannot be imported.", btn("Save archive only", "say", "skydocked-backup-3.json saved to Downloads"))}${row("Archive only", "The whole export in one file. You cannot import it here.", btn("Save full archive", "say", "skydocked-archive.json saved to Downloads"))}</div>` : "";
  return section("Save a copy",
    row("Every conversation", waiting ? "A backup needs every conversation. Not loaded yet: Marlow and Tally." : `${list.length} conversations in JSON, without routine runs and shared files`, btn("Save backup", big ? "flip" : "say", big ? "exportBig" : "skydocked-backup.json saved to Downloads", { off: waiting }))
    + (big && V.exportBig ? parts : "")
    + row("One conversation", "Only JSON can be imported again", pick("Conversation", "backupBot", list.map((b) => [b.id, b.name]), { value: one.id }) + pick("Format", "backupAs", [["html", "HTML", "To read or print"], ["md", "Markdown", "For notes"], ["json", "JSON", "Can be imported again"]]) + btn("Save", "saveChat", one.id, { off: waiting, name: `Save the conversation with ${one.name}` })))
  + section("Import", row("A JSON file from Skydocked", `A backup or one conversation, up to ${web() ? 2 : 50} MB. It is kept as a read-only copy, and your current conversations do not change.`, btn("Choose file", "chooseBackup", undefined, { ic: "page" }))
    + (chosen === "bad" ? say2("bad", "skydocked-backup.json was not imported. The file is not complete JSON. It may be damaged or cut off.") : "")
    + (chosen === "good" ? `<div class="sheet" role="group" aria-label="Import conversations"><h3>skydocked-backup.json has 3 conversations</h3><p class="about">2 will be added. 1 is already here.</p><ul class="rulelist">${[["Pip", 112, "New"], ["Tally", 36, "New"], ["Quill", 58, "Already in Skydocked"]].map(([n, m, s]) => `<li><span class="l">${n}<small>${m} messages, exported 20 December 2026</small></span><span class="st">${s}</span></li>`).join("")}</ul><div class="btns">${btn("Cancel", "importBackup", "no")}${btn("Import 2 conversations", "importBackup", "yes", { main: true })}</div></div>` : ""))
  + section("Imported copies", copies.length ? copies.map((c) => { const b = botOf(c.bot); return row(b.name, `${c.count} messages, exported ${c.out}, imported ${c.in}`, btn(V.copyOpen === c.id ? "Hide" : "View", "put", `copyOpen=${V.copyOpen === c.id ? "" : c.id}`, { name: `${V.copyOpen === c.id ? "Hide" : "View"} the copy of ${b.name}` }) + btn("Remove", "sure", `copy:${c.id}`, { name: `Remove the copy of ${b.name}` }), { k: `copy-${c.id}`, lead: avatar(b) })
      + (V.copyOpen === c.id ? `<div class="pre-copy" role="group" aria-label="Copy of ${esc(b.name)}"><p><b>You</b> Can you find a room for the launch?</p><p><b>${esc(b.name)}</b> Harbor Hall is free on Thursday 21 January. It holds 80 people.</p></div>` : "")
      + (V.sure === `copy:${c.id}` ? sure(`Remove the copy of ${b.name}? Only this imported copy is removed. The Bot and its current conversation stay as they are.`, "Remove", "dropCopy", c.id) : ""); }).join("") : '<p class="none2">No imported copies</p>', { note: "Read-only. You cannot reply in a copy, and your Bots do not see it." });
}

const SAFE = "Commands run in a sandbox called bubblewrap. They can change files in the workspace folder and nowhere else.";
function setup() {
  const none = facts.provider === "none", bad = facts.provider === "failing", home = facts.where === "home", busy = facts.data === "loading", off = facts.data === "error";
  const now = web() ? say2("info", "<b>Browser preview.</b> This preview simulates the answers. No model is connected.")
    : busy ? say2("info", "<b>Checking your AI accounts.</b> The first start can take a minute.")
    : off ? say2("bad", "<b>The background service is not running.</b> Your Bots need it to answer. Skydocked keeps trying to start it. If this message stays, choose Quit Skydocked in the tray menu, then open Skydocked again.", btn("Check again", "setupCheck")) + '<details class="log"><summary>Technical details</summary><pre class="code">connect ECONNREFUSED 127.0.0.1:7410</pre></details>'
    : none ? say2("warn", `<b>Connect an AI account.</b> Your Bots answer through it. ${home ? "Connect a subscription on your server in Providers, or add an API key." : "Use a Claude, ChatGPT or Grok subscription you already have, or an API key."}`)
    : bad ? say2("warn", "<b>One step left.</b> Codex CLI is installed on this computer. Sign in to use it.") : say2("ok", "<b>Ready to chat.</b> Marlow answers with Sonnet 5.6.");
  const ready = !none && !busy && !off;
  return section("Your Bots and their model", `<p class="about">Your Bots help you plan, write and research${home ? "" : ", and can work with files on this computer"}.</p>` + now
    + (ready ? row("Model for Marlow", { Automatic: "Skydocked picked a model that makes your usage last. It tried the model here first." }[V.setupModel] ?? "You chose this model", pick("Model for Marlow", "setupModel", ["Automatic", "Sonnet 5.6", "Opus 5.6", "Haiku 5.5"])) + row("Your Claude plan", "Claude Code does not say which plan you have", pick("Your Claude plan", "setupPlan", ["Pro", "Max", "Not sure"])) : ""))
  + section("AI accounts", (none || off ? "" : row("Claude Code", "Signed in as sam@example.com", status("In use", "on")) + row("Codex CLI", bad ? "Installed, but signed out" : "Doesn’t say if you are signed in. Sign in again, or use it as it is.", btn("Sign in", "part", "providers/Codex CLI", { name: "Sign in to Codex CLI" }) + (bad ? "" : btn("Use", "say", "Marlow now answers with Codex CLI", { name: "Use Codex CLI as it is" }))) + row("Grok CLI", "You are signed in, but Grok lists no models. Check that your plan includes Grok, then choose Check again.", status("No models", "ask")))
    + way(home ? "Manage subscriptions on your server" : "Connect another account", "Sign in or add an API key in Providers. Skydocked never shows a saved key again.", "providers", { a: "page", k: "setup-to-providers" })
    + row("Look for accounts again", "", btn(busy ? "Checking" : "Check again", "setupCheck", undefined, { off: busy, name: "Check again for accounts" }))
    + '<details class="log" data-k="setup-commands"><summary>What does Set up do?</summary><p class="about">It adds the provider’s own program to your user folder, then opens the sign-in page. These are the commands:</p><pre class="code">Claude Code: npm install -g @anthropic-ai/claude-code\nCodex CLI: npm install -g @openai/codex</pre></details>')
  + (home || web() ? "" : section("A model on this computer", ollama())
  + section("Commands on this computer", bad ? say2("warn", "<b>Bots can’t run commands yet.</b> Chat works without them. Bots run commands only in a sandbox called bubblewrap, and it is not installed. Run this command in a terminal. Then choose Quit Skydocked in the tray menu, and open Skydocked again.") + code("sudo apt install bubblewrap", "Copy command") + row("Commands", "Look again after you install it", btn("Check again", "say", "bubblewrap is still missing", { name: "Check commands again" })) : row("Bots can run commands", SAFE, status("Ready", "on") + btn("Check again", "say", "Bots can run commands on this computer", { name: "Check commands again" }))))
  + `<div class="btns">${ready ? "" : btn("Try the offline demo", "say", "The real app starts the demo here")}${btn(ready ? "Start chatting" : "Set up later", "close", undefined, { main: true })}</div>`;
}
function ollama() {
  const at = V.ollama;
  if (at === "busy") return row("Ollama", `Downloading llama-local 8B. ${V.ollamaPart} of 4.9 GB`, btn("Cancel", "ollama", "stop", { name: "Cancel the Ollama setup" })) + `<div class="meter" role="meter" aria-label="Download of the model" aria-valuemin="0" aria-valuemax="4.9" aria-valuenow="${V.ollamaPart}"><i style="width:${(V.ollamaPart / 4.9) * 100}%"></i></div>`;
  if (at === "done") return row("Ollama", "llama-local 8B is ready. Skydocked tried it with a small task.", status("Ready", "on"));
  if (at === "no") return row("Ollama", "You chose not now", btn("Show again", "put", "ollama=", { name: "Show the Ollama offer again" }));
  return (at === "failed" ? say2("bad", "The setup failed. There is not enough free disk space.") : at === "stopped" ? say2("info", "Setup cancelled") : "")
    + row("Ollama", worst() ? "This computer has no graphics card that a model can use. llama-local 8B may take minutes for each answer. Skydocked downloads 4.9 GB." : "llama-local 8B fits this computer. It runs here, so it needs no plan and nobody bills you. Skydocked downloads 4.9 GB.", btn("Not now", "put", "ollama=no") + btn(worst() ? "Try it anyway" : "Download and set up", "ollama", "go", { name: worst() ? "Try it anyway: Ollama" : "Download and set up Ollama" }))
    + row("Ollama’s cloud", "Needs a paid Ollama plan. Its models run on Ollama’s computers.", btn("Use the cloud", "say", "The real app opens the sign-in page of Ollama", { name: "Use the cloud of Ollama" }));
}

const SECRET = /password|sk-|\b(?:\d[ -]?){13,16}\b/i;
function report() {
  const text = V.bugText ?? "", secret = SECRET.test(text), blocked = secret || !text.trim();
  return `<form novalidate class="sheet" data-form="bug" aria-label="Report a bug">${field("What went wrong?", "bugText", { area: true, rows: 5, need: true, hint: "What you did, and what happened instead" })}<p class="about">Saves one file with your description, facts about this computer and the recent log. Messages, names and files are left out of the log. Nothing is sent. The file stays on this computer until you share it.</p><div class="btns">${btn("Cancel", "leave")}<button class="pill main" data-f="submit:bug">Save report</button></div></form>
    ${section("Post on GitHub instead", V.reportSent ? say2("ok", "Skydocked opened Issue #512 on GitHub. Check its status in About Skydocked, under My reports.", btn("Done", "leave")) : say2("warn", "Anyone can read this issue on GitHub, and it never includes the log. Leave out private information.")
      + toggle("Include diagnostics", "Skydocked 0.41.2, Linux, agentd connected, sandbox available, recent errors: 0", "diagOn")
      + (secret ? say2("bad", "Remove passwords, keys and other private details before you post.") : V.postFail ? say2("bad", "Skydocked could not reach the reporting service. Check your connection and try again.") : "")
      + row("Public issue", text.trim() ? "Posts what you wrote above" : "First write above what went wrong", btn("Post public issue", "postBug", undefined, { off: blocked }))
      + row("Write it yourself", "Copy the report and paste it on GitHub. GitHub asks you to sign in.", btn("Copy report", "copyText", `${text}\n\nSkydocked 0.41.2`, { off: blocked }) + btn("Open GitHub", "say", "The real app opens GitHub in your browser"))
      + row("A security problem", "Report it in private, so that nobody can use it before it is fixed", btn("Report privately", "say", "The real app opens the private form on GitHub")))}`;
}
const CHANGES = [
  ["A calmer sidebar", "Your Bots, rooms and apps share one list. Drag the edge to change its width.", "Show me what is new in the sidebar", "The sidebar opens with a short tour"],
  ["Plans in the chat", "A Bot shows its steps before it starts a long task.", "Plan a launch evening for 80 people", "You see a list of steps that you can change"],
  ["Canary for dictation", "A small speech model for English, Spanish, German and French.", "", ""],
  ["Near-duplicates in Memory", "Skydocked finds facts that say the same thing.", "", ""],
];
const news = () => section("Version 0.41.2", (facts.people === "worst" ? say2("info", "Skydocked could not match your previous version. These are the latest changes instead.") : "") + CHANGES.slice(0, V.allChanges ? 4 : 2).map(([t, note, prompt, then]) => `<div class="sub change"><h3>${t}</h3><p class="about">${note}</p>${prompt ? row(`“${prompt}”`, `Expected result: ${then}`, btn("Copy prompt", "copyText", prompt, { name: `Copy prompt: ${t}` }) + btn("Use prompt", "say", "The real app writes the prompt in an empty chat", { name: `Use prompt: ${t}` })) : ""}</div>`).join("") + `<div class="under">${btn(V.allChanges ? "Show fewer" : "Show 2 more changes", "put", `allChanges=${V.allChanges ? "" : 1}`)}</div>`, { note: "What changed since your last update" });

export const generalSub = () => ({ backup: () => ({ title: "Backup and import", html: backup() }), setup: () => ({ title: "Set up Skydocked", html: setup() }), report: () => ({ title: "Report a bug", html: report() }), news: () => ({ title: "What’s new", html: news() }) })[V.deep]?.() ?? null;

const was = changed.deep; changed.deep = (v) => { was?.(v); V.bugText = ""; V.reportSent = V.postFail = V.exportBig = false; chosen = null; };
changed.bugText = () => { if ((SECRET.test(V.bugText) || !V.bugText.trim()) !== Boolean(document.querySelector('#paper [data-f^="postBug"][disabled]'))) acts.draw(); };
Object.assign(acts, {
  saveChat: (id) => toast(`${botOf(id).name}.${V.backupAs} saved to Downloads`),
  chooseBackup: () => { chosen = fails() ? "bad" : "good"; acts.draw(chosen === "good" ? "importBackup:yes:Import 2 conversations" : undefined); },
  importBackup: (v) => { if (v === "yes") copies.push({ id: `c${Date.now()}`, bot: "pip", count: 112, out: "20 December 2026", in: "1 January 2027" }, { id: `d${Date.now()}`, bot: "tally", count: 36, out: "20 December 2026", in: "1 January 2027" }); chosen = null; acts.draw("chooseBackup::Choose file"); if (v === "yes") toast("Imported 2 conversations"); },
  dropCopy: (id) => { const c = copies.find((x) => x.id === id); V.sure = null; if (fails()) { acts.draw(); return toast(`The copy of ${botOf(c.bot).name} could not be removed`); } copies = copies.filter((x) => x !== c); acts.draw("chooseBackup::Choose file"); toast("Copy removed"); },
  setupCheck: () => { facts.data = "loading"; acts.bar(); acts.draw(); later(900, () => { facts.data = "ready"; acts.bar(); acts.draw(); }); },
  ollama: (v) => {
    if (v === "stop") return acts.put("ollama", "stopped", "ollama:go:Download and set up");
    V.ollama = "busy"; V.ollamaPart = 1.2; acts.draw("ollama:stop:Cancel");
    later(700, () => { if (V.ollama !== "busy") return; if (fails()) return acts.put("ollama", "failed"); V.ollamaPart = 3.8; acts.draw(); });
    later(1400, () => { if (V.ollama === "busy") acts.put("ollama", "done"); });
  },
  postBug: () => {V.postFail = fails(); V.reportSent = !fails(); acts.draw(); },
});
