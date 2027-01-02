import { V, facts, worst } from "../state.js";
import { acts, btn, changed, esc, field, finder, ib, icon, item, row, say2, section, sheet, status, sure, tick, toast, two, wait } from "../kit.js";
import { rented } from "./boxes.js";
import { copy, menu, say } from "../../chat-mockup/app.js";

export const ICON = { login: "globe", card: "card", contact: "contact", key: "key" };
const SHOWN = { all: "All", login: "For you only", card: "Payments", contact: "Contact info", key: "Keys" };
// What a Bot gets from each kind. Taken from the code (list/parts/safety-truth.md, part 6).
export const GETS = {
  contact: ["Contact info", "Bots can read all of this without asking you."],
  login: ["Logins for you only", "A Bot sees just the website’s name and cannot sign in with these. To let a Bot sign in, add a website login above."],
  card: ["Payments", "A Bot sees the card type, the last 4 digits and the name. It cannot pay with the card."],
  key: ["Keys", "A Bot sees only the name. An MCP server that you set up with a key can use it."],
};
const make = () => [
  { id: "me", kind: "contact", name: "Sam Okafor", email: "sam@example.com", phone: "555 0134", street: "12 Pier Road", city: "Port Ellis", region: "CA", country: "United States", zip: "94110", used: "Juno, yesterday" },
  { id: "library", kind: "login", name: "City Library", site: "library.example.com", user: "sam.okafor", code: true },
  { id: "grocer", kind: "login", name: "Corner Grocer", site: "grocer.example.com", user: "sam@example.com", weak: true },
  { id: "visa", kind: "card", name: "Visa ending in 4242", holder: "Sam Okafor", number: "4242", expires: "08/29", zip: "94110" },
  { id: "gh", kind: "key", name: "GITHUB_TOKEN", label: "GitHub", test: true, used: "an MCP server, 2 hours ago" },
  { id: "weather", kind: "key", name: "WEATHER_KEY", label: "Environment secret" },
];
const makeSites = () => [{ id: "s1", site: "venues.example.com", user: "sam@example.com" }, { id: "s2", site: "www.cityhall.example.com", user: "sam.okafor" }];
export let items = make(), sites = makeSites();
const SERVICES = [["Anthropic", 1], ["OpenAI", 1], ["xAI", 1], ["Deepgram", 1], ["ElevenLabs", 1], ["Stripe", 1], ["Fly.io", 1], ["Hetzner", 1], ["GitHub", 1]];
const keyOf = (n) => items.find((i) => i.kind === "key" && i.label === n);
export const resetVault = () => {
  items = ["empty", "fresh"].includes(facts.vault) ? [] : make(); sites = ["empty", "fresh"].includes(facts.vault) || facts.vault === "empty" ? [] : makeSites();
  if (worst()) {
    items.unshift({ id: "long", kind: "login", name: "Interdepartmental Procurement and Reimbursement Self-Service Portal (Staging)", site: "procurement-selfservice-staging.internal.a-very-long-subdomain.example.com", user: "bartholomew.featherstonehaugh-cholmondeley@procurement.example.com" }, ...Array.from({ length: 40 }, (_, i) => ({ id: `k${i}`, kind: "key", name: `SERVICE_${i}_TOKEN`, label: "Environment secret" })));
    sites.unshift({ id: "slong", site: "procurement-selfservice-staging.internal.a-very-long-subdomain.example.com", user: "bartholomew.featherstonehaugh-cholmondeley@procurement.example.com" });
  }
};
export const home = () => facts.where === "home", desktop = () => facts.where === "desktop";
export const detail = (i) => ({ login: [i.site, i.user].filter(Boolean).join(", "), card: [i.holder, i.expires && `expires ${i.expires}`].filter(Boolean).join(", "), contact: [i.email, i.phone].filter(Boolean).join(", "), key: i.label })[i.kind] || "";
const plain = (label, value) => (value ? row(label, "", `<span class="val">${esc(value)}</span>`) : "");
const hidden = (label) => row(label, "Saved. Skydocked does not show it again.", '<span class="val mono" aria-hidden="true">••••••••</span>');

export function open(i) {
  if (V.sub === `edit:${i.id}`) return form(i.kind, i);
  const body = { login: () => plain("Website", i.site) + plain("User name or email", i.user) + hidden("Password") + (i.code ? row("2FA code", "Changes in 18 seconds", `<span class="val mono">402 917</span>${ib("copy", "Copy 2FA code", "copyCode")}`) : ""),
    card: () => plain("Name on the card", i.holder) + hidden("Card number") + plain("Expires", i.expires) + plain("Billing ZIP", i.zip),
    contact: () => plain("Full name", i.name) + plain("Email", i.email) + plain("Phone", i.phone) + plain("Address", [i.street, i.street2].filter(Boolean).join(", ")) + plain("City", [i.city, i.region, i.zip].filter(Boolean).join(", ")) + plain("Country", i.country) + row("Billing address", "", `<span class="val">${i.billing ? esc(i.billing) : "The same"}</span>`),
    key: () => hidden("Value") + (i.test ? row("Test key", V.tested === i.id ? "GitHub accepts this key" : "Asks GitHub if it accepts this key", (V.tested === i.id ? status("Works", "on") : "") + btn(V.tested === i.id ? "Test again" : "Test", "put", `tested=${i.id}`, { name: "Test this key" })) : "") };
  return `${i.weak ? say2("warn", "This password is too short or too common. Skydocked cannot hide it if a tool prints it. Change it on the website, then edit it here.") : ""}${body[i.kind]()}${i.used ? plain("Last used by", i.used) : ""}${V.sure === `item:${i.id}` ? sure(`Delete ${i.name}? Only a backup can bring it back.${i.kind === "key" ? " An MCP server that runs now keeps the key until it restarts." : ""}`, "Delete", "dropItem", i.id) : `<div class="btns end">${btn("Delete", "sure", `item:${i.id}`, { name: `Delete ${i.name}` })}${btn("Edit", "sub", `edit:${i.id}`, { name: `Edit ${i.name}` })}</div>`}`;
}
const address = (p) => field("Address", `${p}Street`, { auto: "off" }) + field("Address line 2", `${p}Street2`) + two(field("City", `${p}City`), field("State or region", `${p}Region`)) + two(field("ZIP or postal code", `${p}Zip`), field("Country", `${p}Country`));
const secret = (label, name, need, kept) => field(label, name, { type: V.showing === name ? "text" : "password", need, hint: kept, auto: "new-password" }) + `<div class="under">${btn(V.showing === name ? "Hide what I type" : "Show what I type", "put", `showing=${V.showing === name ? "" : name}`, { ic: V.showing === name ? "eyeOff" : "eye" })}</div>`;
export function form(k, i) {
  const kept = i ? "Leave empty to keep the saved one" : "", service = V.fService;
  const body = { login: () => two(field("Name", "fName", { need: true }), field("Website", "fSite", { hint: "example.com", need: true })) + field("User name or email", "fUser") + secret("Password", "fPass", !i, kept) + field("2FA key", "fCode", { hint: i?.code ? kept : "Optional", note: "The setup key that the website shows with its QR code" }) + (i?.code ? tick("Remove the saved 2FA key", "fDropCode") : ""),
    card: () => field("Name on the card", "fName", { need: true }) + secret("Card number", "fPass", !i, kept) + '<p class="about">Skydocked doesn’t store the security code.</p>' + two(field("Expires", "fExp", { hint: "MM/YY" }), field("Billing ZIP", "fZip")),
    contact: () => `<p class="about">${home() ? "Bots cannot read anything in the Home Vault." : "Your Bots can read your contact info to fill in forms and bookings."}</p>` + field("Full name", "fName", { need: true }) + two(field("Phone", "fUser"), field("Email", "fSite", { type: "email" })) + address("f") + tick("Billing address is the same", "fSame") + (V.fSame ? "" : `<fieldset class="bill"><legend>Billing address</legend>${address("fBill")}</fieldset>`),
    key: () => field("Variable", "fName", { hint: "WEATHER_KEY", need: true, err: V.fErr }) + secret("Value", "fPass", !i, kept) + (service ? btn(`Get a key from ${service}`, "say", `The real app opens ${service} in your browser`) : "") }[k];
  const what = { login: "a login", card: "a card", contact: "contact info", key: "an environment secret" }[k];
  return sheet(i ? `Edit ${i.name}` : service ? `Add a key for ${service}` : `Add ${what}`, body(), "saveItem", i ? "Save changes" : { login: "Save login", card: "Save card", contact: "Save contact", key: "Save key" }[k], { cancel: "back" });
}
const ROWS = [["GITHUB_TOKEN", "Changed"], ["MAPS_KEY", "New"], ["WEATHER_KEY", "Already saved"], ["# a comment", "Skipped"]];
const chosen = () => [0, 1].filter((i) => V[`imp${i}`]).length;
export function importer() {
  const at = V.sub.endsWith("-t") ? "-t" : "";
  const sent = home() ? say2("warn", "The preview sends the whole file or text, including passwords, to your Home server.") : "";
  if (V.sub !== `import2${at}`) return sheet("Import", `<p class="about">A .env file, or a CSV file from 1Password, Bitwarden or Chrome. Nothing is saved until you choose what to keep.</p>${btn(V.fImport ? "Choose another file" : "Choose file", "fakeFile", "fImport", { ic: "page" })}${field("Or paste its text", "fImport", { area: true, rows: 4, need: true, hint: "MAPS_KEY=…" })}${sent}`, "preview", "Preview", { cancel: "back" });
  return sheet("Choose what to save", `<p class="about">.env file: 1 new, 1 changed, 1 already saved, 1 skipped</p>${tick("Select all", "impAll")}<ul class="rulelist">${ROWS.map(([n, s], i) => `<li><label><input type="checkbox" data-in="imp${i}" data-f="in:imp${i}" ${i < 2 && V[`imp${i}`] ? "checked" : ""} ${i > 1 ? "disabled" : ""}><span class="l mono">${n}</span></label>${status(s, i < 2 ? "on" : "")}</li>`).join("")}</ul>${say2("warn", "An export holds your passwords as plain text. Delete the file after you import it.")}<div class="under">${btn("Back to the file", "sub", `import${at}`)}</div>`, "saveImport", `Save ${chosen()}`, { cancel: "back", off: !chosen() });
}
// A cloud that is connected in Boxes has its token here.
const tokens = () => [["hetzner", "Hetzner"], ["fly", "Fly.io"]].filter(([id]) => rented?.[id]).map(([, n]) => n);
export function tools() {
  const backup = () => sheet("Back up the Vault", two(field("Passphrase", "fPass1", { type: "password", need: true, note: "At least 8 characters", auto: "new-password", err: V.fErr }), field("Passphrase again", "fPass2", { type: "password", need: true, auto: "new-password" })) + '<p class="about">Keep the passphrase somewhere safe. Nobody can open the backup without it.</p>', "backup", "Save backup", { cancel: "back" });
  const restore = () => sheet("Restore a backup", `${btn("Choose backup", "fakeFile", "fFile", { ic: "page" })}${field("Backup file", "fFile", { need: true, hint: "No file chosen" })}${field("Passphrase", "fPass1", { type: "password", need: true, auto: "off" })}${home() ? say2("warn", "Restore sends the backup and passphrase to your Home server. Restore backups with forms from Bots on your computer instead.") : ""}`, "restore", "Restore", { cancel: "back" });
  return section("Vault tools",
    row("Import", "From a .env file, 1Password, Bitwarden or Chrome", btn("Import", "sub", "import-t", { name: "Import into the Vault" })) + (/^import2?-t$/.test(V.sub ?? "") ? importer() : "")
    + row("Back up", `Saves one encrypted file${desktop() ? ". Website logins are not in it." : ""}`, btn("Back up", "sub", "backup", { name: "Back up the Vault" })) + (V.sub === "backup" ? backup() : "")
    + row("Restore", "Adds what is missing and keeps the newer version of each item. Deletes nothing.", btn("Restore", "sub", "restore", { name: "Restore the Vault from a backup" })) + (V.sub === "restore" ? restore() : ""))
    + (home() ? "" : section("Service keys", `<div class="chips">${SERVICES.map(([n]) => { const has = keyOf(n); return btn(n, "service", n, { ic: has ? "check" : "plus", name: has ? `Show the saved key for ${n}` : `Add a key for ${n}` }); }).join("")}</div>${V.sub === "new:key" && V.fService ? form("key") : ""}`, { note: "For MCP servers that need a key. Add one here and test it. A check mark means that the Vault has one. Manage model keys in Providers." })
    + (tokens().length ? section("Used by Skydocked itself", tokens().map((n) => row(`${n} API token`, "Stored. Remove it in Boxes, under BYO Cloud.", btn("Open Boxes", "part", "boxes/BYO Cloud", { name: `Open Boxes for ${n}` }))).join(""), { note: "Bots cannot see or use this" }) : ""));
}
export function webLogins() {
  const note = "A Bot can sign in to a website with one of these. It asks you each time, and it never sees the user name or password." + (!desktop() ? "" : facts.vault === "plain" ? " This computer has no keychain, so the logins are encrypted in the folder of the service, with the key in the same folder. Anyone who can read that folder can read them." : " They are encrypted with the keychain of this computer.");
  if (!desktop()) return section("Website logins", say2("info", "Website logins need the desktop app"), { note });
  return section("Website logins", (V.sub === "site" ? sheet("Add a website login", two(field("Website", "fSite", { hint: "https://example.com", need: true, err: V.fErr, note: "example.com and www.example.com are two sites" }), field("User name", "fUser", { need: true })) + secret("Password", "fPass", true, "8 characters or more"), "saveSite", "Save login", { cancel: "back" }) : "") + (sites.map((s) => row(s.site, `Signs in as ${esc(s.user)}`, V.sure === `site:${s.id}` ? "" : btn("Delete", "sure", `site:${s.id}`, { name: `Delete the login for ${s.site}` }), { k: s.id, lead: `<span class="ic">${icon("globe")}</span>` }) + (V.sure === `site:${s.id}` ? sure(`Delete the login for ${s.site}? A page that is already open stays signed in.`, "Delete", "dropSite", s.id) : "")).join("") || '<p class="none2">No logins saved</p>'),
  { note, side: btn("Add website login", "newSite", undefined, { ic: "plus" }) });
}
const stops = (title, list) => `<div><h3>${title}</h3><ul>${list.map((t) => `<li>${t}</li>`).join("")}</ul></div>`;
export function locked() {
  if (home()) {
    const fresh = facts.vault === "fresh";
    return `<div class="door" data-k="unlock-home-vault"><span class="lockmark">${icon("lock")}</span><h2>${fresh ? "Create your Home Vault" : "The Home Vault is locked"}</h2><p>Home keeps these items apart from your computer’s Vault. Bots can never read or use them.</p><form novalidate class="sheet" data-form="unlock" aria-label="Unlock the Home Vault">${field("Vault passphrase", "homePass", { type: "password", need: true, err: V.fErr, note: fresh ? "At least 8 characters. There is no way to recover a lost passphrase." : "" })}${fresh ? field("Repeat passphrase", "homePass2", { type: "password", need: true }) : ""}<div class="btns"><button class="pill main" data-f="submit:unlock">${fresh ? "Create Vault" : "Unlock"}</button></div></form><small>Continue only if you trust this server. It gets your passphrase and can read these items while the Vault is open. Unlocking here locks it on your other devices.</small></div>`;
  }
  return `<div class="door" data-k="unlock-vault"><span class="lockmark">${icon("lock")}</span><h2>The Vault is locked</h2><p>It stays locked until you unlock it, also after a restart.</p>${btn("Unlock Vault", "unlock", undefined, { main: true })}<small>There is no passphrase. Anyone who uses this app on this computer can unlock it.</small>
    <div class="stops">${stops("Stops while it is locked", ["Bots cannot read your contact info", "Bots cannot sign in with a website login", "An MCP server that needs a key cannot start", "You cannot see, add or back up items"])}${stops("Keeps going", ["Websites where a Bot is already signed in", "MCP servers that already run", "AI models, speech and connected apps"])}</div></div>`;
}
function inside() {
  const fake = facts.where === "web" ? say2("info", "In this preview the Vault is simulated. Skydocked throws away any secret that you type here.") : "";
  const q = (V.vaultQ ?? "").toLowerCase(), count = (k) => items.filter((i) => k === "all" || i.kind === k).length;
  const hits = items.filter((i) => (V.vaultShow === "all" || i.kind === V.vaultShow) && `${i.name} ${detail(i)}`.toLowerCase().includes(q));
  const add = V.sub?.startsWith("new:") && !V.fService ? form(V.sub.slice(4)) : /^import2?$/.test(V.sub ?? "") ? importer() : "";
  const group = (k) => { const own = hits.filter((i) => i.kind === k); return own.length ? `<h3 class="group">${GETS[k][0]}<small>${home() ? "For you only. Bots cannot read or use these." : GETS[k][1]}</small></h3><div class="items">${own.map((i) => item(i.id, i.name, esc(detail(i)), () => open(i), { ic: ICON[k], mono: k === "key", right: i.weak ? status("Weak password", "ask") : "" })).join("")}</div>` : ""; };
  const saved = section("Saved items", `<div class="bar">${finder("Search saved items", "vaultQ")}<button type="button" class="pill main" aria-haspopup="menu" aria-expanded="false" data-a="addItem" data-f="addItem:">${icon("plus")}<span>Add item</span></button></div>${add}
    ${items.length ? `<div class="tabs" role="group" aria-label="Show">${Object.entries(SHOWN).filter(([k]) => count(k)).map(([k, t]) => `<button type="button" class="tab" aria-pressed="${V.vaultShow === k}" data-a="put" data-v="vaultShow=${k}" data-f="put:vaultShow=${k}">${t} <small>${count(k)}</small></button>`).join("")}</div>` : ""}
    ${hits.length ? Object.keys(GETS).map(group).join("") : items.length ? '<p class="none2">Nothing matches.</p>' : say2("info", "Nothing is saved yet. Add a login, a card or a key, or import what you have.", btn("Import", "sub", "import"))}`);
  return fake + section(home() ? "Home Vault" : "Lock", row("Unlocked", home() ? "It locks by itself 15 minutes after you unlock it. Bots have no access." : "Stored on this device. Lock it to hide your saved items, here and from Bots. It never locks by itself.", btn("Lock Vault", "lock", undefined, { ic: "lock" }), { k: "lock-vault", lead: `<span class="ic">${icon("vault")}</span>` }))
    + (home() ? "" : webLogins()) + saved + tools();
}
export const vault = () => wait("the Vault", () => (facts.vault === "locked" || (facts.vault === "fresh" && home()) ? locked() : inside()));
V.vaultShow = "all"; V.fSame = true; V.imp0 = V.imp1 = V.impAll = true;
const clear = () => { for (const k of Object.keys(V)) if (/^f[A-Z]/.test(k)) V[k] = k === "fSame" ? true : ""; V.fErr = V.showing = ""; };
Object.assign(acts, {
  lock: () => { facts.vault = "locked"; V.item = V.sub = null; acts.bar(); acts.draw(home() ? "in:homePass" : "unlock::Unlock Vault"); say("The Vault is locked"); },
  unlock: () => {
    if (home() && facts.vault === "fresh" && V.homePass !== V.homePass2) { V.fErr = "The passphrases are not the same."; return acts.draw("in:homePass"); }
    if (home() && V.homePass.length < 8) { V.fErr = "The passphrase has at least 8 characters."; return acts.draw("in:homePass"); }
    V.homePass = V.homePass2 = V.fErr = ""; facts.vault = "open"; acts.bar(); acts.draw("lock::Lock Vault"); say("The Vault is open"); acts.resume();
  },
  addItem: (_, el) => menu(el, [["login", "Login", "For you only. Bots cannot sign in with it"], ["card", "Card"], ["contact", "Contact info"], ["key", "Environment secret"]].map(([k, label, note]) => ({ icon: ICON[k], label, note, run: () => { clear(); acts.sub(`new:${k}`); } })).concat([null, { icon: "download", label: "Import", run: () => acts.sub("import") }]), "down-end"),
  copyCode: () => copy("402 917", "2FA code copied"),
  dropItem: (id) => { const n = items.find((i) => i.id === id).name; items = items.filter((i) => i.id !== id); V.item = V.sure = null; acts.draw("addItem:"); toast(`${n} deleted`); },
  newSite: () => { clear(); acts.sub("site"); },
  saveSite: () => {
    const at = V.fSite.trim().replace(/\/.*$/, "").replace(/^https:$/, ""), site = V.fSite.trim().replace(/^https:\/\//, "").replace(/\/.*$/, "");
    V.fErr = /^http:/.test(at) || !site.includes(".") ? "Enter an address that starts with https://." : "";
    if (V.fErr) return acts.draw("in:fSite");
    if (V.fPass.length < 8) { toast("The password needs 8 characters or more"); return acts.draw("in:fPass"); }
    sites = [...sites.filter((s) => s.site !== site), { id: `s${Date.now()}`, site, user: V.fUser }]; clear(); acts.back(); toast("Login saved");
  },
  dropSite: (id) => { sites = sites.filter((s) => s.id !== id); V.sure = null; acts.draw("newSite::Add website login"); toast("Login deleted"); },
  saveItem: () => {
    const [how, what] = V.sub.split(":"), name = V.fName.trim(), k = how === "edit" ? items.find((x) => x.id === what).kind : what;
    if (k === "key" && !/^[A-Z_][A-Z0-9_]*$/i.test(name)) { V.fErr = "Use letters, numbers and _ only, such as WEATHER_KEY."; return acts.draw("in:fName"); }
    const i = how === "edit" ? items.find((x) => x.id === what) : { id: `n${Date.now()}`, kind: k }, last4 = V.fPass.replace(/\D/g, "").slice(-4) || i.number || "0000";
    Object.assign(i, { name, ...(k === "login" && { site: V.fSite, user: V.fUser, code: V.fCode ? true : V.fDropCode ? false : i.code }), ...(k === "card" && { name: `${i.number ? i.name.split(" ending")[0] : "Card"} ending in ${last4}`, holder: name, number: last4, expires: V.fExp, zip: V.fZip }), ...(k === "contact" && { email: V.fSite, phone: V.fUser, street: V.fStreet, street2: V.fStreet2, city: V.fCity, region: V.fRegion, country: V.fCountry, zip: V.fZip, billing: V.fSame ? "" : [V.fBillStreet, V.fBillCity].filter(Boolean).join(", ") }), ...(k === "key" && { label: V.fService || i.label || "Environment secret" }) });
    if (V.fPass) i.weak = k === "login" && V.fPass.length < 8;
    if (how !== "edit") items.push(i);
    const chip = V.fService; clear(); V.item = chip ? null : i.id; V.vaultShow = "all"; acts.back(chip ? `service:${chip}:${chip}` : `item:${i.id}`); toast(how === "edit" ? "Changes saved" : "Saved in the Vault");
  },
  service: (n) => { const has = keyOf(n); if (has) { V.item = has.id; V.vaultQ = ""; acts.draw(`item:${has.id}`); return document.activeElement?.scrollIntoView({ block: "center" }); } clear(); V.fService = n; V.fName = `${n.toUpperCase().replace(/\W/g, "_")}_API_KEY`; acts.sub("new:key"); },
  preview: () => acts.sub(V.sub.replace("import", "import2")), saveImport: () => { const n = chosen(); V.fImport = ""; acts.back(); toast(`${n} saved in the Vault`); },
  fakeFile: (name) => { V[name] = name === "fFile" ? "vault-backup.skydocked" : "GITHUB_TOKEN=sample\nMAPS_KEY=sample\nWEATHER_KEY=sample\n# a comment"; acts.draw(`in:${name}`); },
  backup: () => { V.fErr = V.fPass1.length < 8 ? "Use at least 8 characters." : V.fPass1 !== V.fPass2 ? "The two passphrases are different." : ""; if (V.fErr) return acts.draw("in:fPass1"); clear(); acts.back(); toast("Backup saved to Downloads"); },
  restore: () => { clear(); acts.back(); toast("3 items added, nothing deleted"); },
});
Object.assign(changed, { impAll: (v) => { V.imp0 = V.imp1 = v; }, imp0: () => { V.impAll = V.imp0 && V.imp1; }, imp1: () => { V.impAll = V.imp0 && V.imp1; } });
changed.fill = (sub) => { if (!sub?.startsWith("edit:")) return; const i = items.find((x) => x.id === sub.slice(5)); if (!i) return; clear(); Object.assign(V, { fName: i.kind === "card" ? i.holder : i.name, fSite: (i.kind === "contact" ? i.email : i.site) ?? "", fUser: (i.kind === "contact" ? i.phone : i.user) ?? "", fExp: i.expires ?? "", fZip: i.zip ?? "", fStreet: i.street ?? "", fStreet2: i.street2 ?? "", fCity: i.city ?? "", fRegion: i.region ?? "", fCountry: i.country ?? "", fSame: !i.billing }); };
