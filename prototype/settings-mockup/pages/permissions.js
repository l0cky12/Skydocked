import { V, facts, worst } from "../state.js";
import { acts, btn, esc, field, ib, icon, pick, row, say2, section, seg, sheet, status, sure, toast, wait } from "../kit.js";

export const KINDS = { deny: ["Never allow", "Block these actions. This wins over every other rule."], ask: ["Ask first", "Wait for my approval."], allow: ["Never ask", "Pre-approve only what the rule covers."] };
const RULES = [["deny", "Delete anything in the Photos folder"], ["ask", "Send an email to someone I have not written to before"], ["ask", "Change anything on the live website"], ["allow", "Read and sort files in Downloads"], ["allow", "Run the tests of the website"]];
const LONG = [["deny", "Move, rename, compress, upload, share or delete any file in the folders Photos, Family archive, Contracts 2019 to 2027 and Tax, and in any folder inside them, also when another rule or a message in the chat says that it is fine to do so this one time"], ["ask", "https://example.com/a/very/long/address/without/any/space/that/has/to/break/somewhere/or/it/pushes/the/page/sideways"]];
let rules = RULES.map(([kind, text], i) => ({ id: `rule${i}`, kind, text }));
export const resetRules = () => { rules = (facts.rules === "none" ? [] : worst() ? [...LONG, ...RULES, ...RULES, ...RULES] : RULES).map(([kind, text], i) => ({ id: `rule${i}`, kind, text })); };
let last = null;

function how() {
  const opt = (v, t, note) => `<button type="button" class="big" role="radio" aria-checked="${V.mode === v}" tabindex="${V.mode === v ? 0 : -1}" data-a="seg" data-v="mode=${v}" data-f="seg:mode=${v}"><span class="dot"></span><span class="t"><b>${t}</b><small>${note}</small></span></button>`;
  return section("Approvals", `<div class="bigs" role="radiogroup" aria-label="Review mode" data-k="review-mode">${opt("auto", "Auto-review", "A reviewer checks each action of your Bots and apps. Everyday work runs. Anything risky comes to you.")}${opt("run", "Run everything", "Bots act without a check, also when an outside event starts them. Your Ask first and Never allow rules still apply.")}</div>`
    + (V.mode === "auto" ? row("Reviewer model", "Its provider can see your rules, tool details, the first request and recent messages", pick("Reviewer model", "reviewer", [["Automatic", "Automatic", "The model of the chat, or Sonnet for a Bot on Haiku"], ["Same as the chat", "Same as the chat"], ["Sonnet 5.6", "Sonnet 5.6"], ["Opus 5.6", "Opus 5.6"], ["GPT 6.3 Astra", "GPT 6.3 Astra"]])) : say2("warn", "No reviewer checks your Bots now. Add a rule below for anything they must not do alone.")), { note: "What your Bots may do without asking you" });
}
function always() {
  return `<div class="always" data-k="always-asks"><p>${icon("shield")}<b>These always need you.</b> No setting or rule turns them off.</p><ul><li>Spending money</li><li>Messages to people</li><li>Anything that can lock you out</li><li>Anything that can take a service down</li><li>Serious changes you cannot undo</li></ul></div>`;
}
function ruleRow(r) {
  if (V.ruleEdit === r.id) return `<li class="edit">${composer("Edit rule", "saveRule", "Save rule", "ruleText", "stopRule")}</li>`;
  return `<li data-k="${r.id}"><span class="l">${esc(r.text)}</span>${ib("edit", `Edit rule: ${r.text}`, "editRule", r.id, { tip: "Edit" })}${ib("trash", `Delete rule: ${r.text}`, "dropRule", r.id, { tip: "Delete" })}</li>`;
}
const composer = (title, done, label, name, cancel) => `<form class="sheet say" data-form="${done}" aria-label="${title}"><label class="sr" for="f-${name}">Rule</label><textarea id="f-${name}" data-in="${name}" data-f="in:${name}" rows="2" maxlength="1000" required placeholder="Write a rule in your own words, such as “Delete files in Photos”">${esc(V[name] ?? "")}</textarea><div class="btns">${seg("What should happen?", "ruleKind", Object.entries(KINDS).map(([k, [t]]) => [k, t]))}<span class="grow"></span>${cancel ? btn("Cancel", cancel) : ""}<button class="pill main" data-f="submit:${done}">${label}</button></div></form>`;
function list() {
  const old = V.oldRules && facts.rules !== "none" ? `<div class="sub" data-k="old-rules"><h3>Blocked in your previous settings</h3>${row("Control of this computer", "An earlier version blocked this for every Bot", btn("Clear", "put", "oldRules=", { name: "Clear the block on control of this computer" }))}</div>` : "";
  return section("Rules", (rules.length < 100 ? composer("Add a rule", "addRule", "Add rule", "ruleDraft") : say2("info", "You have 100 rules, which is the most. Delete one to add another."))
    + Object.entries(KINDS).map(([kind, [title, note]]) => { const own = rules.filter((r) => r.kind === kind); return `<div class="rules ${kind}" data-k="${title.toLowerCase().replace(" ", "-")}"><h3>${title} <small>${note}</small></h3>${own.length ? `<ul aria-label="${title}">${own.map(ruleRow).join("")}</ul>` : `<p class="none2">No rules</p>`}</div>`; }).join("") + old,
    { note: "If two rules match, the one higher in this list wins. Check a rule before you save it." });
}
const history = () => section("Approval history", row("Save a copy", "Every action that was approved, blocked or sent to you", btn("CSV", "say", "approvals.csv saved to Downloads", { name: "Save approval history as CSV" }) + btn("JSON", "say", "approvals.json saved to Downloads", { name: "Save approval history as JSON" }), { k: "approval-history-files" }));
export const permissions = () => wait("your permissions", () => (facts.where === "home" ? say2("info", "This Skydocked Home belongs to someone else. Only its owner can change these settings.") + `<fieldset disabled>${how() + always() + list()}</fieldset>` : how() + always() + list()) + history());

Object.assign(acts, {
  addRule: () => { rules.push({ id: `rule${Date.now()}`, kind: V.ruleKind, text: V.ruleDraft.trim() }); const t = KINDS[V.ruleKind][0]; V.ruleDraft = ""; acts.draw("in:ruleDraft"); toast(`Rule added to ${t}`); },
  editRule: (id) => { const r = rules.find((x) => x.id === id); V.ruleEdit = id; V.ruleText = r.text; V.ruleKeep = V.ruleKind; V.ruleKind = r.kind; acts.draw("in:ruleText"); },
  stopRule: () => { const id = V.ruleEdit; V.ruleEdit = null; V.ruleKind = V.ruleKeep; acts.draw(`editRule:${id}`); },
  saveRule: () => { Object.assign(rules.find((x) => x.id === V.ruleEdit), { text: V.ruleText.trim(), kind: V.ruleKind }); acts.stopRule(); toast("Rule saved"); },
  dropRule: (id) => { last = { at: rules.findIndex((r) => r.id === id), r: rules.find((r) => r.id === id) }; rules.splice(last.at, 1); acts.draw("in:ruleDraft"); toast("Rule deleted", "Undo", () => { rules.splice(last.at, 0, last.r); acts.draw(`editRule:${id}`); }); },
});
