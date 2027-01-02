import { V, facts, worst } from "../state.js";
import { acts, bigs, btn, esc, field, ib, icon, pick, row, say2, section, seg, sheet, status, sure, toast, wait } from "../kit.js";

export const KINDS = { deny: ["Never allow", "Blocked in both modes when the reviewer finds that the rule fits. Wins over every other rule."], ask: ["Ask first", "The Bot waits for your approval, in both modes."], allow: ["Never ask", "Runs without asking in Auto-review, if the rule names exactly what and why. It never covers spending, lockouts or “Always asks”."] };
const RULES = [["deny", "Delete anything in the Photos folder"], ["ask", "Send an email to someone I have not written to before"], ["ask", "Change anything on the live website"], ["allow", "Read and sort files in Downloads"], ["allow", "Run the tests of the website"]];
const LONG = [["deny", "Move, rename, compress, upload, share or delete any file in the folders Photos, Family archive, Contracts 2019 to 2027 and Tax, and in any folder inside them, also when another rule or a message in the chat says that it is fine to do so this one time"], ["ask", "https://example.com/a/very/long/address/without/any/space/that/has/to/break/somewhere/or/it/pushes/the/page/sideways"]];
export let rules = RULES.map(([kind, text], i) => ({ id: `rule${i}`, kind, text }));
export const resetRules = () => { rules = (facts.rules === "none" ? [] : worst() ? [...LONG, ...RULES, ...RULES, ...RULES] : RULES).map(([kind, text], i) => ({ id: `rule${i}`, kind, text })); };
let last = null;

// What happens without a rule. Taken from the code that decides (list/parts/safety-truth.md).
// [action, Auto-review, Run everything, note]. "always" means in both modes, whatever a Never ask rule says.
const FIXED = "A Never ask rule cannot change this. Run everything does.";
export const DOES = [
  ["Read a file or run a command that you asked for", "runs", "runs"],
  ["Delete one file of yours that you can get back", "runs", "runs"],
  ["Delete a file for good, or many at once", "asks", "runs"],
  ["Send a message or email to someone", "asks", "runs", "A routine can send if its instructions name the person and the reason."],
  ["Do work that you did not ask for", "asks", "runs"],
  ["Spend money", "asks", "runs", FIXED],
  ["Restart a service, or do something that can lock you out", "asks", "runs", FIXED],
  ["Sign in with one of your website logins", "always", "always"],
  ["Create an event with guests, or move an event", "always", "always"],
  ["Create a cloud box", "always", "always"],
];
export const SAYS = { runs: ["Runs", "on"], asks: ["Asks you", "ask"], always: ["Always asks", "ask"] };
// A block from the previous settings stops these, in both modes.
const shut = (d) => facts.rules === "old" && V.oldRules.includes("files") && /^(Read|Delete|Restart)/.test(d[0]);
const strict = () => V.mode === "auto" || rules.some((r) => r.kind !== "allow");
export function how() {
  return section("Approvals", bigs("Review mode", "mode", [["auto", "Auto-review", "A reviewer, which is an AI model, checks each action. Everyday work that you asked for runs. Risky work waits for you."], ["run", "Run everything", "Bots delete, send, spend and run commands without asking. Outside events, such as a new email, can start actions too. Only your Ask first and Never allow rules and a few fixed stops hold them back."]])
    + (strict() ? row("Reviewer model", `${V.mode === "run" ? "In this mode it only checks actions against your Ask first and Never allow rules. " : ""}Its provider can see your rules, tool details, the first request and ${V.mode === "run" ? "up to four recent messages" : "recent messages"}.`, pick("Reviewer model", "reviewer", [["Automatic", "Automatic", "The model of the chat, or Sonnet for a Bot on Haiku"], ["Same as the chat", "Same as the chat"], ["Sonnet 5.6", "Sonnet 5.6, Anthropic"], ["Opus 5.6", "Opus 5.6, Anthropic"], ["GPT 6.3 Astra", "GPT 6.3 Astra, OpenAI"]])) : say2("warn", "You have no Ask first or Never allow rule, so no reviewer checks your Bots now. Add a rule below for anything they must not do alone.")),
  { note: "What your Bots, apps and routines may do without asking you" });
}
export function happens() {
  const at = V.mode === "auto" ? 1 : 2, more = V.mode === "auto" ? " An app action that you set to Always allow in Apps runs without a check." : "";
  const blocked = facts.rules === "old" && V.oldRules.length;
  return section("What happens now", `${blocked ? say2("warn", "Your previous settings block some actions for every Bot, in both modes.", btn("View the blocks", "toOld")) : ""}<ul class="does" aria-label="What happens when a Bot wants to do this">${DOES.map((d, i) => `<li data-k="does-${i}"><span class="l">${d[0]}${d[3] && V.mode === "auto" ? `<small>${d[3]}</small>` : ""}</span>${status(...(shut(d) ? ["Blocked", "bad"] : SAYS[d[at]]))}</li>`).join("")}</ul>
    <p class="about">“Always asks” means in both modes, also when a Never ask rule fits.${more}${strict() ? " If the reviewer is unsure or cannot answer, the Bot asks you." : ""}</p>
    <div class="tell info" role="note">${icon("warn")}<p><b>Computer Use is outside all of this.</b> When you let a Bot use your mouse and keyboard, no mode or rule checks its clicks. To approve each one, choose Start with review in its window.</p></div>`,
  { note: rules.length ? `With ${V.mode === "auto" ? "Auto-review" : "Run everything"} on, when none of your rules fits${blocked ? " and no previous setting blocks it" : ""}` : `With ${V.mode === "auto" ? "Auto-review" : "Run everything"} on` });
}
// The words that the app itself checks (src/permissions.ts:131-133). No Never ask rule gets past them.
const STILL = /\b(pay|buy|purchase|refund|checkout|subscribe|upgrade|reboot|shutdown|restart|(place|submit|confirm) an order|spend)\b/i;
export function ruleRow(r) {
  if (V.ruleEdit === r.id) return `<li class="edit">${composer("Edit rule", "saveRule", "Save rule", "ruleText", "stopRule")}</li>`;
  const still = r.kind === "allow" && (V.mode === "run" ? "" : STILL.test(r.text) ? "Still asks. A Never ask rule never covers spending, sign-ins or lockouts." : "");
  return `<li data-k="${r.id}"><span class="l">${esc(r.text)}${still ? `<small class="asks">${still}</small>` : ""}</span>${ib("edit", `Edit rule: ${r.text}`, "editRule", r.id, { tip: "Edit" })}${ib("trash", `Delete rule: ${r.text}`, "dropRule", r.id, { tip: "Delete" })}</li>`;
}
export const composer = (title, done, label, name, cancel) => `<form novalidate class="sheet say" data-form="${done}" aria-label="${title}"><label class="sr" for="f-${name}">Rule</label><textarea id="f-${name}" data-in="${name}" data-f="in:${name}" rows="2" maxlength="1000" required placeholder="Write a rule in your own words, such as “Delete files in Photos”">${esc(V[name] ?? "")}</textarea><div class="btns">${seg("What should happen?", "ruleKind", Object.entries(KINDS).map(([k, [t]]) => [k, t]))}<span class="grow"></span>${cancel ? btn("Cancel", cancel) : ""}<button class="pill main" data-f="submit:${done}">${label}</button></div>${V.ruleKind === "allow" && V.mode === "run" ? '<p class="about after">A Never ask rule does nothing while Run everything is on.</p>' : ""}</form>`;
export function list() {
  const old = V.oldRules.length && facts.rules === "old" ? `<div class="sub" data-k="old-rules"><h3>Blocked in your previous settings</h3>${[["files", "Files and commands on this computer"], ["slack", "Slack writes"]].filter(([id]) => V.oldRules.includes(id)).map(([id, t]) => row(t, "Blocked for every Bot until you clear it", btn("Clear", "clearOld", id, { name: `Clear the block on ${t}` }), { k: `old-${id}` })).join("")}</div>` : "";
  return section("Rules", (rules.length < 100 ? composer("Add a rule", "addRule", "Add rule", "ruleDraft") : say2("info", "You have 100 rules, which is the most. Delete one to add another."))
    + Object.entries(KINDS).map(([kind, [title, note]]) => { const own = rules.filter((r) => r.kind === kind), say = kind === "allow" && V.mode === "run" ? "These rules have no effect while Run everything is on." : note; return `<div class="rules ${kind}${kind === "allow" && V.mode === "run" ? " idle" : ""}" data-k="${title.toLowerCase().replace(" ", "-")}"><h3>${title} <small>${say}</small></h3>${own.length ? `<ul aria-label="${title}">${own.map(ruleRow).join("")}</ul>` : `<p class="none2">No rules</p>`}</div>`; }).join("") + old,
    { note: "The reviewer decides if a rule fits, and it can be wrong. So name the thing and the place, such as “the Photos folder”. Rules cover every Bot, app and routine. One Bot cannot have its own rules. The higher list wins. If a Bot proposes a rule, check it before you save it." });
}
export const history = () => section("Approval history", row("Save a copy", "Every action that was approved, blocked or sent to you", btn("CSV", "say", "approvals.csv saved to Downloads", { name: "Save approval history as CSV" }) + btn("JSON", "say", "approvals.json saved to Downloads", { name: "Save approval history as JSON" }), { k: "approval-history-files" }));
const all = () => how() + happens() + list();
export const permissions = () => wait("your permissions", () => (facts.where === "home" ? say2("info", "Only the server owner can change these settings. To allow changes from signed-in devices, the owner sets <code>SKYDOCKED_PRIVATE_HOME_PERMISSIONS</code> on Home.") + `<fieldset disabled>${all()}</fieldset>` : all()) + history());

Object.assign(acts, {
  addRule: () => { rules.push({ id: `rule${Date.now()}`, kind: V.ruleKind, text: V.ruleDraft.trim() }); const t = KINDS[V.ruleKind][0]; V.ruleDraft = ""; acts.draw("in:ruleDraft"); toast(`Rule added to ${t}`); },
  clearOld: (id) => { const was = V.oldRules; V.oldRules = was.filter((x) => x !== id); acts.draw(); toast("Block cleared. The mode and your rules apply again.", "Undo", () => { V.oldRules = was; acts.draw(); }); },
  editRule: (id) => { const r = rules.find((x) => x.id === id); V.ruleEdit = id; V.ruleText = r.text; V.ruleKeep = V.ruleKind; V.ruleKind = r.kind; acts.draw("in:ruleText"); },
  stopRule: () => { const id = V.ruleEdit; V.ruleEdit = null; V.ruleKind = V.ruleKeep; acts.draw(`editRule:${id}`); },
  saveRule: () => { Object.assign(rules.find((x) => x.id === V.ruleEdit), { text: V.ruleText.trim(), kind: V.ruleKind }); acts.stopRule(); toast("Rule saved"); },
  dropRule: (id) => { last = { at: rules.findIndex((r) => r.id === id), r: rules.find((r) => r.id === id) }; rules.splice(last.at, 1); acts.draw("in:ruleDraft"); toast("Rule deleted", "Undo", () => { rules.splice(last.at, 0, last.r); acts.draw(`editRule:${id}`); }); },
});
