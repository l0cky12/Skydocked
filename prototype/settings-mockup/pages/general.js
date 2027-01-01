import { V, facts, start } from "../state.js";
import { acts, btn, changed, esc, fact, field, later, pick, row, say2, section, seg, sheet, sure, toast, toggle, way } from "../kit.js";
import { copy, root } from "../../chat-mockup/app.js";

export const ACCENTS = { bot: "Bot color", red: "Red", orange: "Orange", amber: "Amber", green: "Green", teal: "Teal", blue: "Blue", purple: "Purple", pink: "Pink" };
const swatches = (label, name, extra = "") => `<div class="sw-row" role="radiogroup" aria-label="${label}">${Object.entries(ACCENTS).filter(([k]) => name === "accent" || k !== "bot").map(([k, t]) => `<button type="button" class="swatch" role="radio" aria-checked="${V[name] === k}" tabindex="${V[name] === k || (V[name] === "custom" && k === "red") ? 0 : -1}" aria-label="${t}" data-tip="${t}" data-a="seg" data-v="${name}=${k}" data-f="seg:${name}=${k}" data-color="${k}"></button>`).join("")}${extra}</div>`;

const desktop = () => facts.where === "desktop", web = () => facts.where === "web";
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
    + row("Exit computer viewer", "Press twice to give control back", keys("Alt Alt")));
}
function notifications() {
  return section("Notifications",
    toggle("Desktop notifications", "When a Bot finishes or needs you", "notify")
    + toggle("Play a sound", V.notify ? "" : "Turn on Desktop notifications first", "sound", { off: !V.notify }));
}
function quick() {
  const name = web() ? "Point and Chat" : "Quick Chat", state = { set: "", taken: "Another app uses these keys. Press Change and choose others.", asking: "Your desktop is asking you to confirm these keys." }[V.shortcutState];
  const edit = V.sub === "shortcut" ? sheet("Press the keys you want", field("Keys", "shortcutDraft", { hint: "For example Ctrl Alt Space", need: true }), "shortcut", "Use these keys", { cancel: "back" }) : "";
  return section(name,
    (desktop() ? row("Layout", "Changes the window and the tray menu", pick("Layout", "layout", ["Palette", "Side panel", "Corner card", "Bottom strip"])) + row("Try it", "Opens Quick Chat over this window", btn("Open Quick Chat", "tryQuick")) : "")
    + (web() ? row("Shortcut keys", "Works while the browser is open", pick("Shortcut keys", "keyset", ["Super Space", "Ctrl Shift Space", "Alt Space"])) + toggle("Keyboard shortcut", `${V.keyset} opens Point and Chat from any app`, "shortcutOn") : row("Keyboard shortcut", state ? `<span class="err">${state}</span>` : "Opens Quick Chat from any app", `${keys(V.shortcut)}${btn("Change", "editKeys", undefined, { name: "Change the keyboard shortcut" })}`) + edit)
    + toggle("Show in system tray", "", "tray") + toggle("Open at login", "Starts in the background when you sign in to this computer", "login") + toggle(`Start a voice chat when ${name} opens`, "", "startVoice")
    + (facts.hypr && desktop() ? `<div class="sub" data-k="hyprland" data-part-of="Quick Chat"><h3>Hyprland</h3>${fact("Version", "0.52.1", "hyprland-version")}${fact("Monitor scale", "1.25", "monitor-scale")}${row("Example", "Skydocked never changes your Hyprland configuration. Quick Chat works best as a floating, pinned window.", btn("Copy", "copyHypr", undefined, { name: "Copy the Hyprland example" }), { k: "hyprland-example" })}<pre class="code">windowrule = float, title:^(Quick Chat)$
windowrule = pin, title:^(Quick Chat)$</pre></div>` : ""), { k: "quick-chat" });
}
function computer() {
  return section("Computer Use",
    row("Control this computer", "Your Bots can see the screen and use the pointer and keyboard when you say so", btn("Open Computer Use", "say", "The real app opens Computer Use here"))
    + row("Color", V.controlColor === "custom" ? "Your own color for the border, the pointer and the pill" : "For the border, the pointer and the pill", swatches("Color", "controlColor", `<label class="swatch any" data-tip="Any color"${V.controlColor === "custom" ? ' data-on style="background:' + esc(V.customColor) + '"' : ""}><span class="sr">Any color</span><input type="color" data-in="customColor" data-f="in:customColor" value="${esc(V.customColor)}"></label>`), { k: "control-color" }));
}
function conversations() {
  return section("Conversations",
    row("Backup and import", "Save conversations as files, or read a file back in", btn("Open", "say", "The real app opens Backup and import here", { name: "Open Backup and import" }))
    + row("Set up Skydocked", "Connect an AI account and check that your Bots can answer", btn("Open", "say", "The real app opens the setup steps here", { name: "Open setup" }))
    + toggle("Suggest routines", "Skydocked can suggest a schedule when it sees you ask for the same thing again. It uses your private reminders, Google Tasks and today’s calendar, and keeps times and sources for up to 21 days.", "suggest")
    + row("Dismissed routine suggestions", V.dismissed ? "Clear your dismissal history" : "Nothing to clear", btn("Clear", "put", "dismissed=", { off: !V.dismissed, name: "Clear dismissed suggestions" }))
    + (facts.where === "home" ? "" : way("Delete everything", "Start over is in Account", "account/Start over", { a: "part", k: "to-reset" })));
}
function help() {
  const u = { ready: ["Update ready", "Version 0.42.0 is downloaded", btn("Restart to update", "update", "restart", { main: true })], checking: ["Updates", "Checking…", btn("Checking…", "update", "", { off: true })], current: ["Updates", "Skydocked is up to date", btn("Check for updates", "update", "check")], failed: ["Updates", '<span class="err">Could not reach the update server. Check your connection.</span>', btn("Try again", "update", "check")], download: ["Update available", "Version 0.42.0, 84 MB", btn("Download", "update", "download", { main: true })] }[V.update];
  const diag = desktop() ? toggle("Debug mode", "Keeps a more detailed log on this computer, up to 25 MB. Your messages, names and files are left out.", "debug")
    + row("Report a bug", "Describe what went wrong and save it in one file with the recent log", btn("Report a bug", "sub", "bug"))
    + (V.sub === "bug" ? sheet("Report a bug", field("What went wrong?", "bugText", { area: true, need: true, hint: "What you did, and what happened instead" }), "bug", "Save report", { cancel: "back" }) : "")
    + row("For a bug report", "Keys, tokens and messages are left out. Read the text before you share it.", btn("Copy details", "copyDiag", undefined, { name: "Copy redacted diagnostics" }))
    + toggle("Send crash and health reports", "Off until you turn it on. This version saves your choice but sends nothing yet.", "reports")
    + fact("agentd", facts.data === "error" ? '<span class="err">Not connected</span>' : facts.data === "loading" ? "Connecting" : "Connected, 127.0.0.1:7410") : "";
  return section("Updates and help",
    row(u[0], u[1], u[2], { k: "updates" })
    + (desktop() ? fact("Installed version", "0.41.2 (7929f8d)") + row("Channel", "Nightly includes early changes. Switching to Stable waits for a newer stable version.", seg("Channel", "channel", ["Stable", "Nightly"])) + toggle("Download updates automatically", "Checks every 15 minutes while open. You choose when to restart.", "autoUpdate")
      : toggle("Update automatically", "This page loads the newest version when you open it", "autoUpdate")) + diag, { k: "updates-and-help" });
}
export const general = () => appearance() + typing() + notifications() + (facts.where === "home" ? "" : quick()) + (desktop() ? computer() : "") + conversations() + help();

Object.assign(acts, {
  tryQuick: () => toast("Quick Chat opens over this window in the real app"),
  say: (t) => toast(t),
  editKeys: () => { V.shortcutDraft = ""; acts.sub("shortcut"); },
  shortcut: () => { V.shortcut = V.shortcutDraft.trim(); V.shortcutState = /^super space$/i.test(V.shortcut) ? "taken" : "set"; acts.back(); },
  bug: () => { V.bugText = ""; acts.back(); toast("Report saved. Find it in About Skydocked, under My reports."); },
  copyHypr: () => copy("windowrule = float, title:^(Quick Chat)$\nwindowrule = pin, title:^(Quick Chat)$"),
  copyDiag: () => copy("Skydocked 0.41.2\nagentd connected\nno keys, tokens or messages"),
  update: (what) => {
    if (what === "restart") { acts.put("update", "current"); return toast("Skydocked is up to date"); }
    acts.put("update", "checking"); later(900, () => acts.put("update", "current"));
  },
});
changed.customColor = () => { V.controlColor = "custom"; acts.draw(); };
