import { V, facts, worst } from "../state.js";
import { acts, bigs, btn, chip, code, esc, fact, field, ib, icon, item, later, lbl, meter, row, say2, section, sheet, status, sure, toast, toggle, two, wait, way } from "../kit.js";
import { botOf, menu } from "../../chat-mockup/app.js";

const mail = () => (worst() ? "interdepartmental-procurement-and-reimbursement-shared-account@mail.internal.example.com" : "sam@example.com");
const makeBoxes = () => [
  { id: "box1", name: "Box 1", state: "Running", note: "A Debian 13 computer. It stays on when this one is off." },
  { id: "box2", name: "Box 2", state: "Running", home: true, note: "Skydocked Home runs on this box. Sign in to Skydocked Home to use it." },
];
let boxes, certs, queue;
export const resetAccount = () => { V.saved = ""; V.queueBusy = false; boxes = makeBoxes(); certs = [{ id: "c1", name: worst() ? "Harbor Hall Interdepartmental Procurement and Reimbursement Internal Root Certificate Authority 2029" : "Harbor Hall internal CA", date: "14 March 2029" }]; queue = [{ id: "q1", text: "Ask the caterer for the new price", chat: "Marlow" }, { id: "q2", text: "Sort the photos of Saturday", chat: "Pip" }]; };
resetAccount();
const PEM = "-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIUsample0000notreal0000\n-----END CERTIFICATE-----";
const SYNCED = "Theme, accent, density, spell check and word wrap stay the same on all your devices. Chats, keys and sign-ins stay on this one.";

function cloud() {
  if (facts.cloud === "off") return section("Skydocked Cloud", say2("info", "Skydocked Cloud is not set up on this computer. Put its address in <code>cloudUrl</code> in the config.json of agentd, then start agentd again."));
  if (facts.cloud === "out") return section("Skydocked Cloud", `${V.cloudErr ? say2("bad", "Skydocked Cloud did not answer. Check the connection, then try again.") : ""}<div data-k="cloud-sign-in">${sheet(V.signUp ? "Create an account" : "Sign in", two(field("Email", "signUser", { type: "email", need: true, auto: "email" }), field(V.signUp ? "Password, 12 characters or more" : "Password", "signPass", { type: "password", need: true, auto: V.signUp ? "new-password" : "current-password", err: V.fErr })), "cloudIn", V.signUp ? "Create account" : "Sign in", { also: btn(V.signUp ? "I have an account" : "Create an account", "flip", "signUp") })}</div>`,
    { note: "A cloud box is a computer for your Bots that stays on when this one is off. Skydocked runs it for you." });
  const ended = facts.cloud === "ended", due = facts.cloud === "due", hold = facts.cloud === "hold", plan = { in: "Your boxes stay on while this computer is off.", due: '<span class="err">Your last payment failed. Update your card to keep your boxes running.</span>', leaving: "Ends on 31 January 2027. Your boxes pause then, and their files are kept.", hold: '<span class="err">Your plan is on hold until you pay its open invoice. Your boxes are paused and their files are kept.</span>' }[facts.cloud];
  const who = row(mail(), "Signed in to Skydocked Cloud", btn("Sign out", "cloudOut", undefined, { name: "Sign out of Skydocked Cloud" }), { k: "cloud-account", lead: `<span class="ic">${icon("person")}</span>` });
  if (facts.cloud === "plans" || ended) return section("Skydocked Cloud", who + `<h3 class="group">${ended ? "Your plan has ended" : "Choose a plan"}<small>${ended ? "Your boxes are paused and their files are kept." : "A plan opens in your browser. It starts when you finish the checkout there."}</small></h3>` + [["Starter", "1 box"], ["Pro", "3 boxes"], ["Team", "10 boxes"]].map(([n, b]) => row(n, `${b} that ${b === "1 box" ? "stays" : "stay"} on day and night`, btn("Choose", "toBrowser", "the checkout page", { name: `Choose ${n}` }), { k: `plan-${n}` })).join(""));
  const full = boxes.length >= 3, state = (b) => (hold ? "Paused" : b.state);
  return section("Skydocked Cloud", who
    + row("Pro plan", plan, btn("Manage billing", "toBrowser", "the billing page", { main: due || hold }) + (due || hold ? "" : btn("Upgrade", "toBrowser", "the billing page", { name: "Upgrade the plan" })), { k: "plan" })
    + row("Boxes in use", "", `<span class="val">${boxes.length} of 3</span>`) + meter("Boxes in use", boxes.length, 3, full ? "full" : "")
    + boxes.map((b) => row(b.name, hold ? "Your plan does not cover this box now. Its files are kept." : esc(b.note), status(state(b), state(b) === "Running" ? "on" : state(b) === "Trying again" ? "ask" : "") + (b.home || state(b) !== "Running" ? "" : btn("Open", "toBrowser", "the box", { name: `Open ${b.name}` })) + `<button type="button" class="ib" aria-label="More for ${esc(b.name)}" aria-haspopup="menu" data-tip="More" data-a="boxMenu" data-v="${b.id}" data-f="boxMenu:${b.id}"${b.state === "Deleting" ? " disabled" : ""}>${icon("more")}</button>`, { k: `cloud-${b.id}` })
      + (V.sure === `cbox:${b.id}` ? sure(`Delete ${b.name}? This deletes the box and every file on it. You cannot undo it.`, "Delete", "dropCloudBox", b.id) : "")).join("")
    + (hold ? "" : row("New box", due ? "Update your card first." : full ? "Your plan is full. Delete a box, or upgrade to Team for 10 boxes." : "A Debian 13 computer, ready in a few minutes", btn("Create box", "newCloudBox", undefined, { off: due || full })))
    + `<p class="about fine">Simulated. Nothing is sent or charged here, so do not type a real password.</p>`);
}
const TAIL = () => fact("Tailscale", "Connected in Apps");
function network() {
  if (!["in", "due", "leaving"].includes(facts.cloud)) return section("Network", TAIL());
  return section("Network",
    toggle("Route through this computer", "Browsers and commands in the cloud use this computer’s network", "route") + fact("Active route", V.route ? "Through this computer" : "Direct cloud internet")
    + TAIL(), { note: "For cloud boxes" })
    + section("Trusted cloud certificates",
      row("CA certificates", "For a company network with its own certificate authority. A change closes the browser tabs that are open in the cloud.", btn("Add certificate", "sub", "cert", { off: V.sub === "cert" }))
      + (V.sub === "cert" ? sheet("Add certificate", field("PEM certificate", "fPem", { area: true, need: true, rows: 5, hint: "-----BEGIN CERTIFICATE-----", err: V.fErr }), "addCert", "Save certificate", { cancel: "back" }) : "")
      + certs.map((c) => row(c.name, `Expires ${c.date}`, btn(V.seen === c.id ? "Hide" : "Inspect", "put", `seen=${V.seen === c.id ? "" : c.id}`, { name: `${V.seen === c.id ? "Hide" : "Inspect"} ${c.name}` }) + btn("Remove", "dropCert", c.id, { name: `Remove ${c.name}` }), { k: `cert-${c.id}` }) + (V.seen === c.id ? `<pre class="code">${PEM}</pre>` : "")).join("") || '<p class="none2">No certificates of your own</p>');
}
const SYNC = { on: ["Up to date", "on"], waiting: ["Changes waiting to sync", ""], offline: ["Offline. You can keep working on this device.", ""], conflict: ["Two versions. Choose one.", "ask"], expired: ["Sign-in expired", "bad"], damaged: ["Cannot read the sync sign-in", "bad"], old: ["Update the Home server to sync settings", "bad"], busy: ["Syncing…", ""] };
function sync() {
  const off = facts.sync === "off", [text, kind] = SYNC[facts.sync] ?? [];
  return section("Sync settings", way("Same settings on every device", off ? `${SYNCED} This goes through Skydocked Home.` : `Shared through Skydocked Home as ${mail()}`, "home", { k: "sync-settings", lead: `<span class="ic">${icon("refresh")}</span>`, right: off ? '<span class="st">Off</span>' : status(text, kind) }), { k: "sync" });
}
const WAYS = [["sync", "Sync settings only", "Your Bots and chats stay on this computer."], ["open", "Work in a remote workspace", "Switches this window to the Bots and chats on Skydocked Home. Services on this computer pause until you sign out."], ["move", "Move this Skydocked to Home", "Sends Bots, chats, memories, rooms, routines, run history and tasks to an empty Skydocked Home. The copy here stays offline as a backup."]];
function signIn() {
  if (facts.sync === "damaged") return section("Cannot read the sync sign-in", say2("bad", "Keep the unreadable file as a backup and sign in again. Revoke the old device on Home if you can.", btn("Set aside damaged sign-in", "setSync", "off")));
  const move = V.homeWay === "move";
  return section("What should Skydocked Home do?", bigs("What should Skydocked Home do?", "homeWay", WAYS)
    + `<p class="about">Skydocked Home runs day and night on one box of your Skydocked Cloud plan. ${V.homeWay === "sync" ? `It passes your settings on to your other devices. ${SYNCED}` : "All your devices share its Bots and chats."}</p>`
    + (move ? say2("warn", "Finish active chats first. Event routines arrive paused, because their connections stay on this computer. Files, drafts, permissions, keys and sign-ins stay here.") + row("Queued messages", "Send or cancel them before you move. The list includes chats that are no longer in your sidebar.", btn(V.queue ? "Hide list" : "Review queued messages", "flip", "queue")) + (V.queue ? `<div class="drawer">${V.queueBusy ? '<p class="none2" role="status">Checking queued messages…</p>' : queue.map((q) => row(q.text, `In the chat with ${q.chat}`, V.sure === `q:${q.id}` ? "" : btn("Cancel message", "sure", `q:${q.id}`, { name: `Cancel queued message: ${q.text}` }), { k: q.id }) + (V.sure === `q:${q.id}` ? `<div class="sure" role="alertdialog" aria-label="Cancel this message?"><p>Cancel this queued message? It leaves the queue.</p><div class="btns">${btn("Keep message", "sure")}${btn("Cancel it", "dropQueued", q.id, { bad: true })}</div></div>` : "")).join("") || '<p class="none2">No queued messages on this device</p>'}<div class="btns end">${btn(V.queueBusy ? "Checking…" : "Refresh list", "queueCheck", undefined, { off: V.queueBusy })}</div></div>` : "") : "")
    + sheet("Sign in to Skydocked Home", field("Skydocked Cloud service address", "homeAt", { note: "Skydocked Cloud runs your Home and checks this sign-in.", hint: "https://", need: true, type: "url" }) + two(field("Email", "signUser", { type: "email", need: true, auto: "email" }), field("Password", "signPass", { type: "password", need: true, auto: "current-password" })), "homeIn", move ? "Sign in and move" : "Sign in", { off: V.busy === "home" })
    + (V.busy === "home" ? say2("info", move ? "Moving to Skydocked Home. This can take a few minutes." : "Signing in…") : ""), { k: "home-ways" });
}
// The version on Home differs from this device in both settings.
const other = () => ({ theme: V.theme === "dark" ? "light" : "dark", density: V.density === "compact" ? "cozy" : "compact" });
function manage() {
  const s = facts.sync, [text, kind] = SYNC[s];
  const word = (v) => v[0].toUpperCase() + v.slice(1), diff = [["Theme", word(V.theme), word(other().theme)], ["Density", word(V.density), word(other().density)]];
  return section("Sync", row(text, s === "expired" ? "Disconnect, then sign in again." : SYNCED, btn("Sync now", "syncNow", undefined, { off: s !== "on" && s !== "waiting" && s !== "offline" }), { k: "sync-status", state: kind })
      + (s === "conflict" ? `<table class="diff"><caption class="sr">Settings that differ</caption><thead><tr><th scope="col">Setting</th><th scope="col">This device</th><th scope="col">Home</th></tr></thead><tbody>${diff.map((d) => `<tr><th scope="row">${d[0]}</th><td>${d[1]}</td><td>${d[2]}</td></tr>`).join("")}</tbody></table>` + row("Which version should win when both changed?", "Changes to different settings are combined by themselves.", btn("Use Home", "useHome") + btn("Use this device", "setSync", "on")) : ""))
    + section("Connected account", row(mail(), "home.example.com. Disconnecting stops sync and keeps your settings on this device.", btn("Disconnect", "setSync", "off")) + fact("Sync device ID", '<span class="mono">d-41f7-sample</span>'))
    + section("Transfer chat history", row("One encrypted copy", "Sends a read-only copy of the open chat through Home. The original stays here. The other device runs no commands from it.", btn("Check for a copy", "put", "copyAt=none", { off: !!V.copyAt }))
      + (V.copyAt === "none" ? sheet(`Send the chat with ${botOf("marlow").name}`, `<p class="about">Home has no copy. Read the chat for anything private before you send it to ${mail()}.</p>` + two(field("Copy passphrase", "fPass1", { type: "password", need: true, note: "At least 16 characters. Home cannot recover it.", err: V.fErr, auto: "new-password" }), field("Repeat passphrase", "fPass2", { type: "password", need: true, auto: "new-password" })), "sendCopy", "Encrypt and send", { cancel: "noCopy" }) : "")
      + (V.copyAt === "there" ? sheet("A copy is available", field("Copy passphrase", "fPass1", { type: "password", need: true, note: "The passphrase that you chose on the other device. The copy becomes an ordinary chat here." }), "takeCopy", "Import copy") + row("Copy on Home", "Other devices can download it", btn("Remove from Home", "sure", "copy")) + (V.sure === "copy" ? sure("Remove the copy from Home? Other devices can no longer download it. Copies that are already on a device stay there.", "Remove copy", "dropCopy") : "") : ""));
}
function atHome() {
  return section("Skydocked Home", row(mail(), "Skydocked Cloud, home.example.com", btn("Sign out", "sure", "homeOut", { name: "Sign out of Skydocked Home" }), { lead: `<span class="ic">${icon("person")}</span>`, k: "home-account" })
      + (V.sure === "homeOut" ? sure("Sign out on this device? Skydocked opens the Bots on this computer. Your Home Bots stay in Skydocked Home, and drafts come back when you sign in again.", "Sign out", "homeOut") : "")
      + '<p class="about">Skydocked Home is a shared workspace that runs on one box of your Skydocked Cloud plan. Sign in with the same email on your other devices to see the same Bots and chats.</p><p class="about">To change your plan or billing, sign out of Skydocked Home first.</p>')
    + section("On this device", (V.saved === "busy" ? row("Saving Bot changes…", "They are not in Skydocked Home until this finishes") : V.saved ? row("Bots saved to Skydocked Home", "Just now", btn("Refresh", "say", "Everything is saved")) : row("2 Bot changes are not saved to Home yet", "Skydocked keeps them on this device until they are saved", btn("Load Home’s version", "sure", "reloadBots") + btn("Save now", "saveBots", undefined, { main: true }), { k: "home-bots" }) + (V.sure === "reloadBots" ? sure("Load Home’s version? This throws away the Bot changes on this device. Message drafts stay.", "Load Home’s version", "reloadBots") : ""))
      + row("3 message drafts", "They stay on this device until you send them"));
}
const RESET = { desktop: "Start over? Every conversation is emptied. Routines you made here, meeting notes and Google Meet sign-ins are deleted. Only the Chief of Staff and imported copies stay, and your settings go back to how they first were. You cannot undo this.", web: "Start over? Your Bots, messages and settings in this browser are replaced with the first ones. You cannot undo this." };
const over = () => section("Start over", row("Delete everything", facts.where === "web" ? "Replaces everything that Skydocked saved in this browser" : "Empties every conversation and keeps only the Chief of Staff", btn("Start over", "sure", "reset"), { k: "reset" }) + (V.sure === "reset" ? sure(RESET[facts.where] ?? RESET.desktop, "Delete and start over", "reset") : ""));

export const account = () => wait("your account", () => (facts.where === "home" ? atHome() : cloud() + network() + (facts.where === "desktop" ? sync() : "") + over()));
account.sub = () => (V.deep === "home" ? { title: "Skydocked Home", html: ["off", "damaged"].includes(facts.sync) ? signIn() : manage() } : null);

const wipe = () => { V.signUser = V.signPass = V.homeAt = V.fPass1 = V.fPass2 = ""; V.fErr = ""; };
const set = (name, v) => { facts[name] = v; acts.bar(); acts.draw(); };
Object.assign(acts, {
  cloudIn: () => { if (V.signUp && V.signPass.length < 12) { V.fErr = "Use 12 characters or more."; return acts.draw("in:signPass"); } const made = V.signUp; wipe(); V.signUp = false; set("cloud", made ? "plans" : "in"); toast("Signed in to Skydocked Cloud"); },
  cloudOut: () => { set("cloud", "out"); toast("Signed out of Skydocked Cloud", "Undo", () => set("cloud", "in")); },
  toBrowser: (what) => toast(`The real app opens ${what} in your browser`),
  boxMenu: (id, el) => { const b = boxes.find((x) => x.id === id); menu(el, [{ icon: "again", label: "Restart", run: () => { b.state = "Restarting"; acts.draw(); later(1500, () => { b.state = "Running"; acts.draw(); }); } }, ...(b.home ? [] : [{ icon: "trash", label: "Delete", run: () => acts.sure(`cbox:${id}`) }])], "down-end"); },
  dropCloudBox: (id) => { boxes = boxes.filter((b) => b.id !== id); V.sure = null; acts.draw(); toast("Box deleted"); },
  newCloudBox: () => { const b = { id: `box${Date.now()}`, name: `Box ${boxes.length + 1}`, state: "Creating", note: "Ready in a few minutes" }; boxes.push(b); acts.draw(`boxMenu:${b.id}`); later(2500, () => { b.state = "Running"; b.note = "A Debian 13 computer. It stays on when this one is off."; acts.draw(); }); },
  addCert: () => { const t = V.fPem; V.fErr = /PRIVATE KEY/.test(t) || !/BEGIN CERTIFICATE/.test(t) ? "Paste one PEM certificate. Private keys are not accepted." : t.trim() === PEM ? "This certificate is already trusted." : t.length < 90 ? "This certificate is not a certificate authority." : ""; if (V.fErr) return acts.draw("in:fPem"); certs.push({ id: `c${Date.now()}`, name: "New certificate", date: "1 January 2030" }); V.fPem = ""; acts.back(); toast("Certificate saved"); },
  dropCert: (id) => { const i = certs.findIndex((c) => c.id === id), [c] = certs.splice(i, 1); acts.draw(); toast(`${c.name} removed`, "Undo", () => { certs.splice(i, 0, c); acts.draw(); }); },
  setSync: (v) => { V.sure = null; V.copyAt = ""; wipe(); set("sync", v); toast(v === "off" ? "Sync is off" : "Settings are in sync"); },
  syncNow: () => { const was = facts.sync; set("sync", "busy"); later(900, () => { set("sync", was === "waiting" ? "on" : was); toast("Settings are in sync"); }); },
  queueCheck: () => { V.queueBusy = true; acts.draw(); later(700, () => { V.queueBusy = false; acts.draw("queueCheck::Refresh list"); }); },
  saveBots: () => { V.saved = "busy"; acts.draw(); later(900, () => acts.put("saved", "1")); },
  useHome: () => { Object.entries(other()).forEach(([k, v]) => acts.put(k, v)); acts.setSync("on"); },
  homeIn: () => { V.busy = "home"; acts.draw(); later(1100, () => { V.busy = ""; wipe(); if (V.homeWay === "sync") return acts.setSync("on"); V.deep = null; set("where", "home"); toast("You work in Skydocked Home now"); }); },
  dropQueued: (id) => { queue = queue.filter((q) => q.id !== id); V.sure = null; acts.draw(); toast("Queued message canceled"); },
  sendCopy: () => { V.fErr = V.fPass1.length < 16 ? "Use at least 16 characters." : V.fPass1 !== V.fPass2 ? "The two passphrases are different." : ""; if (V.fErr) return acts.draw("in:fPass1"); wipe(); acts.put("copyAt", "there"); toast("Copy sent. Use the same passphrase on your other device."); },
  noCopy: () => { wipe(); acts.put("copyAt", ""); },
  takeCopy: () => { wipe(); acts.put("copyAt", "there"); toast("Saved to Imported copies on this device"); },
  dropCopy: () => { V.sure = null; acts.put("copyAt", "none"); toast("Removed the copy from Home"); },
  homeOut: () => { V.sure = null; set("where", "desktop"); toast("You work on this computer now"); },
  reloadBots: () => { V.sure = null; acts.put("saved", "1"); toast("Loaded the Bots from Skydocked Home"); },
  reset: () => { V.sure = null; acts.draw(); toast("The mock-up keeps its data. The real app would start over now."); },
});
