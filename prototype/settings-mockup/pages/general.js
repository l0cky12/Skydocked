import { V, facts, start } from "../state.js";
import { acts, btn, changed, esc, fact, field, later, pick, row, say2, section, seg, sheet, sure, toast, toggle, way } from "../kit.js";
import { copy, root } from "../../chat-mockup/app.js";
import { generalSub } from "./general-more.js";

export const ACCENTS = { bot: "Bot color", red: "Red", orange: "Orange", amber: "Amber", green: "Green", teal: "Teal", blue: "Blue", purple: "Purple", pink: "Pink" };
const swatches = (label, name, extra = "") => `<div class="sw-row" role="radiogroup" aria-label="${label}">${Object.entries(ACCENTS).filter(([k]) => name === "accent" || k !== "bot").map(([k, t]) => `<button type="button" class="swatch" role="radio" aria-checked="${V[name] === k}" tabindex="${V[name] === k || (V[name] === "custom" && k === "red") ? 0 : -1}" aria-label="${t}" data-tip="${t}" data-a="seg" data-v="${name}=${k}" data-f="seg:${name}=${k}" data-color="${k}"></button>`).join("")}${extra}</div>`;

const desktop = () => facts.where === "desktop", web = () => facts.where === "web";
const SAVED = "These work in the desktop app. In the browser, Skydocked only saves your choice.";
const keys = (list) => list.split(" ").map((k) => `<kbd>${k}</kbd>`).join("");

function appearance() {
  return section("Appearance",
    row("Theme", "", seg("Theme", "theme", [["system", "System"], ["light", "Light"], ["dark", "Dark"]]))
    + row("Accent", ACCENTS[V.accent], swatches("Accent", "accent"))
    + row("Density", "Space between messages and list rows", seg("Density", "density", [["cozy", "Cozy"], ["compact", "Compact"]]))
    + (facts.where === "home" ? "" : way("Use this look on your other devices", "Sync settings is in Account", "account/Sync settings", { a: "part", k: "to-sync" })));
}
function typing() {
  return section("Typing",
    toggle("Check spelling while typing", "", "spell")
    + toggle("Word wrap", "Wrap long lines while typing a message", "wrap")
    + row("Send message with", V.send === "Enter" ? "Shift Enter starts a new line" : "Enter starts a new line", seg("Send message with", "send", ["Enter", "Ctrl Enter"]))
    + row("Exit computer viewer", "Press twice to give control back", keys("Alt")));
}
function notifications() {
  return section("Notifications",
    toggle("Desktop notifications", "When a Bot finishes or needs you", "notify")
    + toggle("Play a sound", V.notify ? "" : "Turn on Desktop notifications first", "sound", { off: !V.notify }), { note: web() ? SAVED : "" });
}
function quick() {
  const name = web() ? "Point and Chat" : "Quick Chat", state = { set: "", taken: "Another app uses these keys. Press Change and choose others.", asking: "Your desktop is asking you to confirm these keys." }[V.shortcutState];
  const edit = V.sub === "shortcut" ? sheet("Press the keys you want", field("Keys", "shortcutDraft", { hint: "For example Ctrl Alt Space", need: true, err: V.shortcutErr }), "shortcut", "Use these keys", { cancel: "back" }) : "";
  return section(name,
    (desktop() ? row("Layout", "Changes the window and the tray menu", pick("Layout", "layout", ["Palette", "Side panel", "Corner card", "Bottom strip"])) + row("Try it", "Opens Quick Chat over this window", btn("Open Quick Chat", "tryQuick")) : "")
    + (web() ? toggle("Keyboard shortcut", "Opens Point and Chat from any app", "shortcutOn") + row("Shortcut keys", "", keys("Super Space")) : row("Keyboard shortcut", state ? `<span class="err">${state}</span>` : "Opens Quick Chat from any app", `${keys(V.shortcut)}${btn("Change", "editKeys", undefined, { name: "Change the keyboard shortcut" })}`) + edit)
    + toggle("Show in system tray", "", "tray") + toggle("Open at login", "Starts in the background when you sign in to this computer", "login") + toggle(`Start a voice chat when ${name} opens`, "", "startVoice")
    + (facts.hypr && desktop() ? `<div class="sub" data-k="hyprland" data-part-of="Quick Chat"><h3>Hyprland</h3>${fact("Version", "0.52.1", "hyprland-version")}${fact("Monitor scale", "1.25", "monitor-scale")}${row("Example", "Skydocked never changes your Hyprland configuration. Quick Chat works best as a floating, pinned window.", btn("Copy", "copyHypr", undefined, { name: "Copy the Hyprland example" }), { k: "hyprland-example" })}<pre class="code">windowrule = float, title:^(Quick Chat)$
windowrule = pin, title:^(Quick Chat)$</pre></div>` : ""), { k: "quick-chat", note: web() ? SAVED : "" });
}
function computer() {
  return section("Computer Use",
    row("Control this computer", "Your Bots can see the screen and use the pointer and keyboard when you say so", btn("Open Computer Use", "openControl"))
    + (V.callTrouble ? say2("warn", "Computer Use did not open. Choose a model that can see images in the chat first.") : "")
    + row("Color", V.controlColor === "custom" ? "Your own color for the border, the pointer and the pill" : "For the border, the pointer and the pill", swatches("Color", "controlColor", `<label class="swatch any" data-tip="Any color"${V.controlColor === "custom" ? ' data-on style="background:' + esc(V.customColor) + '"' : ""}><span class="sr">Any color</span><input type="color" data-in="customColor" data-f="in:customColor" value="${esc(V.customColor)}"></label>`), { k: "control-color" }));
}
function conversations() {
  return section("Conversations",
    way("Backup and import", "Save conversations as files, or read a file back in", "backup")
    + way("Set up Skydocked", "Connect an AI account and check that your Bots can answer", "setup")
    + toggle("Suggest routines", "Skydocked can suggest a schedule when it sees you ask for the same thing again. It uses your private reminders, Google Tasks and today’s calendar, and keeps times and sources for up to 21 days.", "suggest", { off: facts.data !== "ready" })
    + (facts.data === "error" ? say2("bad", "Skydocked could not read your routine suggestions. They stay as they were.") : "")
    + row("Dismissed routine suggestions", V.dismissed ? "Clear your dismissal history" : "Nothing to clear", btn("Clear", "put", "dismissed=", { off: !V.dismissed, name: "Clear dismissed suggestions" }))
    + (facts.where === "home" ? "" : way("Delete everything", "Start over is in Account", "account/Start over", { a: "part", k: "to-reset" })));
}
function help() {
  const busy = V.update === "busy", bar = `<div class="meter" role="meter" aria-label="Download of the update" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${V.updatePart}"><i style="width:${V.updatePart}%"></i></div>`;
  const u = { ready: ["Update ready", "Version 0.42.0 is downloaded and verified. Restart when you are ready.", btn("Restart to update", "update", "restart", { main: true })], busy: ["Update ready", "Version 0.42.0 is downloaded and verified. Finish active calls, recordings and Bot work before you restart.", btn("Restart to update", "update", "restart", { off: true })], checking: ["Updates", "Checking…", btn("Checking…", "update", "", { off: true })], current: ["Updates", "Skydocked is up to date", btn("Check for updates", "update", "check")],
    offline: ["Updates", '<span class="err">Skydocked cannot reach the release server. Check your connection and try again.</span>', btn("Try again", "update", "check")], refused: ["Updates", '<span class="err">The update was refused, because its signature did not match. Nothing was installed.</span>', btn("Check again", "update", "check")], available: ["Update available", "Version 0.42.0, 84 MB", btn("Download", "update", "download", { main: true })], download: ["Downloading version 0.42.0", `Downloaded ${V.updatePart}%. You choose when to restart.`, ""] }[V.update];
  const has = ["ready", "busy", "available", "download"].includes(V.update) ? '<details class="log" data-k="release-notes"><summary>What’s new in 0.42.0</summary><ul class="pre-list"><li>Settings opens in the sidebar</li><li>Faster start on Linux</li></ul></details>' + (V.update === "ready" ? row("Newer update", "Version 0.42.1 came out after this download", btn("Get latest", "update", "download", { name: "Get latest version 0.42.1" })) : "") : "";
  const diag = desktop() ? toggle("Debug mode", "Keeps a more detailed log on this computer, up to 25 MB. Your messages, names and files are left out.", "debug")
    + way("Report a bug", "Save a report on this computer, or post it on GitHub", "report")
    + row("For a bug report", "Keys, tokens and messages are left out. Read the text before you share it.", btn("Copy details", "copyDiag", undefined, { name: "Copy redacted diagnostics" }))
    + toggle("Send crash and health reports", "Off until you turn it on. This version saves your choice but sends nothing yet.", "reports")
    + fact("agentd", facts.data === "error" ? '<span class="err">Not connected</span>' : facts.data === "loading" ? "Connecting" : "Connected, 127.0.0.1:7410") : "";
  return section("Updates and help",
    row(u[0], u[1], u[2], { k: "updates" }) + (V.update === "download" ? bar : "") + has
    + (desktop() ? fact("Installed version", "0.41.2 (7929f8d)") + row("Channel", "Nightly includes early changes. Switching to Stable waits for a newer stable version.", seg("Channel", "channel", ["Stable", "Nightly"])) + toggle("Download updates automatically", "Checks every 15 minutes while open. You choose when to restart.", "autoUpdate")
      : toggle("Update automatically", "Updates apply only to the desktop app. In the browser, this only saves your choice.", "autoUpdate")) + way("What changed since your last update", "4 changes in version 0.41.2", "news") + diag, { k: "updates-and-help" });
}
export const general = () => appearance() + typing() + notifications() + (facts.where === "home" ? "" : quick()) + (desktop() ? computer() : "") + conversations() + help();
general.sub = generalSub;
// The search also reads these deeper pages.
general.deeps = () => [["backup"], ["setup"], ["report"]];

Object.assign(acts, {
  tryQuick: () => toast("Quick Chat opens over this window in the real app"),
  say: (t) => toast(t),
  editKeys: () => { V.shortcutDraft = V.shortcutErr = ""; acts.sub("shortcut"); },
  shortcut: () => { const keys = V.shortcutDraft.trim().split(/[\s+]+/), last = keys.at(-1), isHold = (k) => /^(ctrl|alt|shift|super)$/i.test(k); if (keys.length < 2 || !keys.slice(0, -1).every(isHold) || isHold(last) || !/^(.|F\d\d?|Space|Enter|Tab|Home|End|Insert|Delete|Up|Down|Left|Right)$/i.test(last)) { V.shortcutErr = "Use Ctrl, Alt, Shift or Super with one more key."; return acts.draw("in:shortcutDraft"); } V.shortcut = keys.map((k) => k[0].toUpperCase() + k.slice(1).toLowerCase()).join(" "); V.shortcutState = /^super space$/i.test(V.shortcut) ? "taken" : "set"; acts.back(); },
  openControl: () => { V.callTrouble = facts.provider === "none"; acts.draw(); if (!V.callTrouble) toast("The real app opens Computer Use here"); },
  bug: () => { if (facts.save === "fails") return toast("The report was not saved. Try again."); V.bugText = ""; acts.leave(); toast("Report saved. Find it in About Skydocked, under My reports."); },
  copyHypr: () => copy("windowrule = float, title:^(Quick Chat)$\nwindowrule = pin, title:^(Quick Chat)$"),
  copyDiag: () => copy("Skydocked 0.41.2\nagentd connected\nno keys, tokens or messages"),
  update: (what) => {
    if (what === "restart") { acts.put("update", "current"); return toast("Skydocked is up to date"); }
    if (what === "download") { V.updatePart = 0; acts.put("update", "download"); for (const n of [30, 70, 100]) later(n * 12, () => { if (V.update !== "download") return; V.updatePart = n; if (n === 100) V.update = "ready"; acts.draw(); }); return; }
    acts.put("update", "checking"); later(900, () => acts.put("update", facts.save === "fails" ? "offline" : "current"));
  },
});
changed.customColor = () => { V.controlColor = "custom"; acts.draw(); };
