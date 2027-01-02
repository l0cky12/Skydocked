// Three versions of Permissions, Vault and Boxes inside the finished mock-up. Each version orders
// the same facts in another way. Build: node build.mjs variants. Open variants/variants.html.
import "../main.js";
import { V, facts } from "../state.js";
import { acts, avatar, bigs, btn, esc, finder, item, row, say2, section, shownBots, status, wait, way, icon } from "../kit.js";
import { settings, shell } from "../core.js";
import { DOES, SAYS, composer, happens, history, how, list, ruleRow, rules } from "../pages/permissions.js";
import { GETS, ICON, detail, form, home, importer, items, locked, open, tools, webLogins } from "../pages/vault.js";
import { assignments, boxes, cloud, computer, computers, hosting, hosts } from "../pages/boxes.js";

const AXIS = {
  permissions: ["Permissions, ordered by", { A: "Mode, then result", B: "Result", C: "Action, both modes" }],
  vault: ["Vault, ordered by", { A: "Kind of item", B: "What a Bot can do", C: "Item" }],
  boxes: ["Boxes, ordered by", { A: "Computer", B: "Host", C: "Bot" }],
};
const pickd = { permissions: "A", vault: "A", boxes: "A" };
const current = () => (settings.hidden || V.deep ? "" : V.page);

const add = () => section("Add a rule", composer("Add a rule", "addRule", "Add rule", "ruleDraft"));
const mouse = `<div class="tell info" role="note">${icon("warn")}<p><b>Computer Use is outside all of this.</b> When you let a Bot use your mouse and keyboard, no mode or rule checks its clicks. To approve each one, choose Start with review in its window.</p></div>`;
const lane = (title, note, kind, what) => {
  const own = rules.filter((r) => r.kind === kind), acts_ = what ? DOES.filter((d) => d[V.mode === "auto" ? 1 : 2] === what) : [];
  return section(title, (acts_.length ? `<ul class="does" aria-label="${title}">${acts_.map((d) => `<li><span class="l">${d[0]}</span></li>`).join("")}</ul>` : "") + (own.length ? `<div class="rules ${kind}"><h3>Your rules</h3><ul aria-label="Your rules: ${title}">${own.map(ruleRow).join("")}</ul></div>` : what ? "" : '<p class="none2">Nothing. Add a Never allow rule to block something.</p>'), { note });
};
const PERMISSIONS = {
  B: () => how() + lane("Never happens", "A Never allow rule wins over everything else, in both modes", "deny") + (V.mode === "auto" ? lane("Always waits for you", "No rule can change this", "none", "always") + lane("Waits for you", "If the reviewer is unsure or cannot answer, the action lands here", "ask", "asks") : lane("Always waits for you", "Also when you have no rules", "ask", "always")) + lane("Runs without asking", V.mode === "auto" ? "A Never ask rule must name exactly what and why" : "Your Never ask rules change nothing in this mode", "allow", "runs") + section("Not covered", mouse) + add(),
  C: () => how() + section("What a Bot may do", `<div class="scroll"><table class="modes"><thead><tr><th scope="col">When a Bot wants to</th><th scope="col"${V.mode === "auto" ? ' class="now"' : ""}>Auto-review</th><th scope="col"${V.mode === "run" ? ' class="now"' : ""}>Run everything</th></tr></thead><tbody>${DOES.map((d) => `<tr><th scope="row">${d[0]}</th>${[1, 2].map((i) => `<td${(V.mode === "auto" ? 1 : 2) === i ? ' class="now"' : ""}>${status(...SAYS[d[i]])}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="about">“Always asks” means that a Never ask rule cannot change it. If the reviewer is unsure or cannot answer, the Bot asks you.</p>${mouse}`, { note: "When none of your rules fits. The column of your mode is marked." }) + list(),
};

const bar = () => `<div class="bar">${finder("Search Vault", "vaultQ")}<button type="button" class="pill main" aria-haspopup="menu" aria-expanded="false" data-a="addItem" data-f="addItem:">${icon("plus")}<span>Add item</span></button></div>${V.sub?.startsWith("new:") ? form(V.sub.slice(4)) : /^import/.test(V.sub ?? "") ? importer() : ""}`;
const hits = () => items.filter((i) => `${i.name} ${detail(i)}`.toLowerCase().includes((V.vaultQ ?? "").toLowerCase()));
const line = (i, right = "") => item(i.id, i.name, esc(detail(i)), () => open(i), { ic: ICON[i.kind], mono: i.kind === "key", right });
const top = () => section("", row("Vault is unlocked", "It stays unlocked until you lock it.", btn("Lock Vault", "lock", undefined, { ic: "lock" })));
const group = (title, note, kinds) => { const own = hits().filter((i) => kinds.includes(i.kind)); return section(title, own.length ? `<div class="items">${own.map((i) => line(i)).join("")}</div>` : '<p class="none2">Nothing saved</p>', { note }); };
const GOT = { contact: ["Can read all of it", "ask"], login: ["Sees the website name"], card: ["Sees the last 4 digits"], key: ["Sees the name"] };
const unlocked = (body) => () => wait("the Vault", () => (facts.vault === "locked" || (facts.vault === "fresh" && home()) ? locked() : body()));
const VAULT = {
  B: unlocked(() => top() + section("Saved items", bar()) + group("Bots can read this", "All of it, without asking you", ["contact"]) + webLogins() + group("An MCP server can use this", "Only a server that you set up with the key. A Bot sees just the name.", ["key"]) + group("Only you can use this", "A Bot sees the website name, or the last 4 digits and the name on a card. It cannot sign in or pay with these.", ["login", "card"]) + tools()),
  C: unlocked(() => top() + section("Saved items", bar() + `<div class="items">${hits().map((i) => line(i, `<span class="val">Bots: </span>${status(...GOT[i.kind])}`)).join("")}</div>`, { note: "Each line says what a Bot gets. No Bot sees a password, a card number or the value of a key." }) + webLogins() + tools()),
};

const BOXES = {
  B: () => (hosts.length ? "" : computers()) + hosts.map((h) => { const own = boxes.filter((b) => b.host === h.id); return section(h.name, own.length ? `<div class="items">${own.map(computer).join("")}</div>` : '<p class="none2">No computers here</p>', { note: h.note, side: btn("New computer", "deep", "new", { ic: "plus", name: `New computer on ${h.name}` }) }); }).join("") + cloud() + assignments() + hosting(),
  C: () => section("Bots", shownBots().filter((b) => !b.group).slice(0, 8).map((b) => { const x = boxes.find((c) => c.bots.includes(b.id)) ?? boxes.find((c) => c.main); return way(b.name, x ? `${esc(x.name)}, ${x.own ? "private" : "shared"}, on ${esc(hosts.find((h) => h.id === x.host)?.name ?? "")}` : "Works directly on this PC", `b:${b.id}`, { lead: avatar(b), right: x ? status(x.state, x.state === "Running" ? "on" : "ask") : "", k: `bot-${b.id}` }); }).join(""), { note: "Each Bot works on one computer. Choose a Bot to change which." }) + computers() + hosting() + cloud(),
};

for (const [id, versions] of Object.entries({ permissions: PERMISSIONS, vault: VAULT, boxes: BOXES })) {
  const p = shell.pages.find((x) => x.id === id), A = p.render;
  p.render = Object.assign(() => (pickd[id] === "A" ? A() : id === "boxes" ? wait("your boxes", versions[pickd[id]]) : id === "permissions" ? wait("your permissions", () => versions[pickd[id]]() + history()) : versions[pickd[id]]()), { sub: A.sub });
}
const box = document.createElement("div"); box.id = "versions"; document.body.append(box);
const show = () => { const a = AXIS[current()]; box.hidden = !a; if (a) box.innerHTML = `<div role="group" aria-label="Version"><b>${a[0]}</b>${Object.entries(a[1]).map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${pickd[current()] === k}">${k}. ${t}</button>`).join("")}</div>`; };
box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; pickd[current()] = b.dataset.v; acts.draw(); show(); box.querySelector(`[data-v="${b.dataset.v}"]`).focus(); });
new MutationObserver(show).observe(document.querySelector("#settings"), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
window.mock.version = (id, v) => { pickd[id] = v; acts.draw(); show(); };
show();
