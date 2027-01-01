import { V, facts, worst } from "../state.js";
import { acts, btn, changed, esc, field, finder, ib, icon, later, row, say2, section, seg, sheet, status, sure, toast, toggle, wait } from "../kit.js";
import { copy, menu } from "../../chat-mockup/app.js";

const ICON = { login: "globe", site: "globe", card: "card", contact: "contact", key: "key" };
const SHOWN = { all: "All", login: "Logins", card: "Payments", contact: "Contact", key: "Keys" };
const make = () => [
  { id: "library", kind: "login", name: "City Library", site: "library.example.com", user: "sam.okafor", pass: "reading-room-42", code: true, used: "Used 2 days ago by Marlow" },
  { id: "grocer", kind: "login", name: "Corner Grocer", site: "grocer.example.com", user: "sam@example.com", pass: "apples1", weak: true, used: "Used last week by Pip" },
  { id: "portal", kind: "site", name: "Venue portal", site: "venues.example.com", user: "sam@example.com", pass: "harbor-hall-evening", used: "Marlow asked to use it yesterday" },
  { id: "visa", kind: "card", name: "Visa ending in 4242", holder: "Sam Okafor", number: "4242 4242 4242 4242", expires: "08/29", zip: "94110", used: "Never used" },
  { id: "me", kind: "contact", name: "Sam Okafor", email: "sam@example.com", phone: "555 0134", street: "12 Pier Road", city: "Port Ellis", used: "Used 3 days ago by Marlow" },
  { id: "gh", kind: "key", name: "GITHUB_TOKEN", label: "GitHub API key", pass: "sample-key-not-real-1", used: "Used today by Sprocket" },
  { id: "weather", kind: "key", name: "WEATHER_KEY", label: "Weather service", pass: "sample-key-not-real-2", used: "Never used" },
];
let items = make();
export const resetVault = () => {
  items = facts.vault === "empty" ? [] : make();
  if (worst()) items.unshift({ id: "long", kind: "login", name: "Interdepartmental Procurement and Reimbursement Self-Service Portal (Staging)", site: "https://procurement-selfservice-staging.internal.a-very-long-subdomain.example.com", user: "bartholomew.featherstonehaugh-cholmondeley@procurement.example.com", pass: "x".repeat(80), used: "Used 14,302 times by 9 Bots" }, ...Array.from({ length: 40 }, (_, i) => ({ id: `k${i}`, kind: "key", name: `SERVICE_${i}_TOKEN`, label: "Sample key", pass: "sample", used: "Never used" })));
};
const detail = (i) => ({ login: i.user, site: `${i.user}, Bots may ask to sign in`, card: i.holder, contact: i.email, key: i.label })[i.kind];
const secret = (i, label, value, name = "pass") => { const on = V.seen === `${i.id}:${name}`; return row(label, "", `<span class="val mono">${on ? esc(value) : "••••••••••"}</span>${ib(on ? "eyeOff" : "eye", `${on ? "Hide" : "Show"} ${label.toLowerCase()}`, "put", `seen=${on ? "" : `${i.id}:${name}`}`)}${ib("copy", `Copy ${label.toLowerCase()}`, "copyItem", `${i.id}:${name}`)}`, { k: `value-${name}` }); };
const plain = (i, label, name) => (i[name] ? row(label, "", `<span class="val">${esc(i[name])}</span>${ib("copy", `Copy ${label.toLowerCase()}`, "copyItem", `${i.id}:${name}`)}`, { k: `value-${name}` }) : "");

function open(i) {
  if (V.sub === `edit:${i.id}`) return form(i.kind, i);
  const body = { login: () => plain(i, "Website", "site") + plain(i, "User name or email", "user") + secret(i, "Password", i.pass) + (i.code ? row("2FA code", "Changes in 18 seconds", `<span class="val mono">402 917</span>${ib("copy", "Copy 2FA code", "copyItem", `${i.id}:code`)}`) : "") + bots(i),
    card: () => plain(i, "Name on the card", "holder") + secret(i, "Card number", i.number, "number") + plain(i, "Expires", "expires") + plain(i, "Billing ZIP", "zip"),
    contact: () => plain(i, "Email", "email") + plain(i, "Phone", "phone") + plain(i, "Street", "street") + plain(i, "City", "city"), key: () => secret(i, "Value", i.pass) + row("Test key", V.tested === i.id ? "It works" : "Asks the service if it accepts this key", btn(V.tested === i.id ? "Test again" : "Test", "testKey", i.id, { name: "Test this key" })) };
  return `<div class="inside">${i.weak ? say2("warn", "This password is easy to guess. Change it on the website, then edit it here.") : ""}${(body[i.kind] ?? body.login)()}<div class="btns"><small>${i.used}</small><span class="grow"></span>${btn("Remove", "sure", `item:${i.id}`)}${btn("Edit", "sub", `edit:${i.id}`)}</div>${V.sure === `item:${i.id}` ? sure(`Remove ${i.name}? You can get it back only from a backup.`, "Remove", "dropItem", i.id) : ""}</div>`;
}
const bots = (i) => `<button type="button" class="set sw" role="switch" aria-checked="${i.kind === "site"}" data-k="website-login" data-a="share" data-v="${i.id}" data-f="share:${i.id}"><span class="t"><b>Bots can ask to sign in</b><small>A Bot never sees the password, and Skydocked asks you each time.</small></span><i></i></button>`;
function form(kind, i) {
  const two = (a, b) => `<div class="two">${a}${b}</div>`, kept = i ? "Leave empty to keep the saved one" : "";
  const body = { login: () => field("Name", "fName", { need: true }) + field("Website", "fSite", { hint: "example.com", need: true }) + two(field("User name or email", "fUser"), field("Password", "fPass", { type: "password", hint: kept, auto: "new-password" })) + field("2FA key", "fCode", { hint: i?.code ? kept : "Optional", note: i?.code ? "" : "The setup key that the website shows with its QR code" }) + (i?.code ? btn("Remove the saved 2FA key", "dropCode", i.id) : ""),
    card: () => field("Name on the card", "fName", { need: true }) + field("Card number", "fPass", { need: !i, hint: kept, note: "Skydocked doesn’t store the security code." }) + two(field("Expires", "fExp", { hint: "MM/YY" }), field("Billing ZIP", "fZip")),
    contact: () => field("Full name", "fName", { need: true }) + two(field("Phone", "fUser"), field("Email", "fSite", { type: "email" })) + field("Street", "fStreet") + two(field("City", "fCity"), field("ZIP", "fZip")) + toggle("Billing address is the same", "", "fSame") + `<p class="about">Your Bots can read your contact info to fill in forms and bookings.</p>`,
    key: () => field("Variable", "fName", { hint: "WEATHER_KEY", need: true, err: V.fErr }) + field("Value", "fPass", { type: "password", need: !i, hint: kept, auto: "new-password" }) };
  const k = kind === "site" ? "login" : kind, what = { login: "login", card: "card", contact: "contact info", key: "environment secret" }[k];
  return sheet(i ? `Edit ${i.name}` : `New ${what}`, body[k](), "saveItem", i ? "Save changes" : `Save ${what}`, { cancel: "back" });
}
function importer() {
  const rows = [["GITHUB_TOKEN", "Changed"], ["MAPS_KEY", "New"], ["WEATHER_KEY", "Already saved"], ["# a comment", "Skipped"]];
  if (V.sub !== "import2") return sheet("Import", `<div class="fld"><span class="lbl">From</span>${seg("Import from", "importFrom", [[".env", ".env file"], ["1p", "1Password"], ["bw", "Bitwarden"], ["ch", "Chrome"]])}</div>${btn("Choose a file", "fakeFile", "fImport", { ic: "page" })}${field("Or paste the text", "fImport", { area: true, rows: 4, need: true, hint: "MAPS_KEY=…" })}`, "preview", "Show what is inside", { cancel: "back" });
  return sheet("Choose what to save", `<ul class="rulelist">${rows.map(([n, s], i) => `<li><label><input type="checkbox" data-in="imp${i}" data-f="in:imp${i}" ${i < 2 && V[`imp${i}`] !== false ? "checked" : ""} ${i > 1 ? "disabled" : ""}><span class="l mono">${n}</span></label>${status(s, i < 2 ? "on" : "")}</li>`).join("")}</ul>${say2("warn", "The file you chose is plain text. Delete it after the import.")}`, "saveImport", `Save ${[0, 1].filter((i) => V[`imp${i}`] !== false).length}`, { cancel: "back" });
}
function tools() {
  const pw = (what, done, label, twice) => sheet(what, (twice ? "" : btn("Choose a backup", "fakeFile", "fFile", { ic: "page" }) + field("Backup file", "fFile", { need: true })) + `<div class="two">${field("Passphrase", "fPass1", { type: "password", need: true, note: twice ? "At least 8 characters. Skydocked cannot recover it." : "", auto: "new-password", err: V.fErr })}${twice ? field("Passphrase again", "fPass2", { type: "password", need: true, auto: "new-password" }) : ""}</div>`, done, label, { cancel: "back" });
  return section("Vault tools",
    row("Import", "From a .env file, 1Password, Bitwarden or Chrome", btn("Import", "sub", "import", { name: "Import into the Vault" }))
    + row("Back up", "Saves one encrypted file", btn("Back up", "sub", "backup", { name: "Back up the Vault" })) + (V.sub === "backup" ? pw("Back up the Vault", "backup", "Save backup", true) : "")
    + row("Restore", "Adds the items of a backup. It deletes nothing.", btn("Restore", "sub", "restore", { name: "Restore the Vault from a backup" })) + (V.sub === "restore" ? pw("Restore from a backup", "restore", "Restore", false) : ""))
    + section("Service keys", ["Brave Search", "Google Maps", "Resend"].map((n) => row(n, { "Brave Search": "Lets Bots search the web", "Google Maps": "Places and travel times", Resend: "Sends email for your apps" }[n], btn("Add key", "service", n, { name: `Add a key for ${n}` }), { k: `service-${n}` })).join("") + row("Used by Skydocked itself", "Sign-in tokens of Skydocked Cloud and your hosts. Sign out on the Account page to remove them.", '<span class="val">2 tokens</span>'), { note: "Keys for the tools that your Bots use" });
}
function locked() {
  const home = facts.where === "home";
  return `<div class="door" data-k="unlock-vault"><span class="lockmark">${icon("lock")}</span><h2>The Vault is locked</h2><p>${home ? "Enter your passphrase to open it. It locks again after 15 minutes, and Bots have no access to it." : "Your Bots cannot use anything in it. Sign-ins that are already open stay open."}</p>${home ? `<form class="add-line" data-form="unlock"><label class="sr" for="f-homePass">Passphrase</label><input id="f-homePass" type="password" data-in="homePass" data-f="in:homePass" placeholder="Passphrase" required autocomplete="off"><button class="pill main">Unlock</button></form>` : btn("Unlock Vault", "unlock", undefined, { main: true })}<small>${home ? "" : "Anyone who can use this app and your computer’s key store can unlock it."}</small></div>`;
}
function inside() {
  const q = (V.vaultQ ?? "").toLowerCase(), group = (i) => (i.kind === "site" ? "login" : i.kind), count = (k) => items.filter((i) => k === "all" || group(i) === k).length;
  const hits = items.filter((i) => (V.vaultShow === "all" || group(i) === V.vaultShow) && `${i.name} ${detail(i)}`.toLowerCase().includes(q));
  const add = V.sub?.startsWith("new:") ? form(V.sub.slice(4)) : /^import/.test(V.sub ?? "") ? importer() : "";
  return section("Saved items", `<div class="bar">${finder("Search Vault", "vaultQ")}<button type="button" class="pill main" aria-haspopup="menu" aria-expanded="false" data-a="addItem" data-f="addItem:">${icon("plus")}<span>Add item</span></button></div>${add}
    ${items.length ? `<div class="tabs" role="group" aria-label="Show">${Object.entries(SHOWN).filter(([k]) => count(k)).map(([k, t]) => `<button type="button" class="tab" aria-pressed="${V.vaultShow === k}" data-a="put" data-v="vaultShow=${k}" data-f="put:vaultShow=${k}">${t} <small>${count(k)}</small></button>`).join("")}</div>` : ""}
    ${hits.length ? `<div class="items">${hits.map((i) => { const on = V.item === i.id; return `<div class="item${on ? " open" : ""}" data-k="item-${i.id}"><button type="button" class="head" aria-expanded="${on}" data-a="put" data-v="item=${on ? "" : i.id}" data-f="item:${i.id}"><span class="ic">${icon(ICON[i.kind])}</span><span class="l"><b${i.kind === "key" ? ' class="mono"' : ""}>${esc(i.name)}</b><small>${esc(detail(i))}</small></span>${i.weak ? status("Weak password", "ask") : ""}${icon("chevronDown")}</button>${on ? open(i) : ""}</div>`; }).join("")}</div>` : items.length ? '<p class="none2">Nothing matches. Clear the search or show all items.</p>' : say2("info", "Nothing is saved yet. Add a login, a card or a key, or import what you have.", btn("Import", "sub", "import"))}`,
    { side: btn("Lock Vault", "lock", undefined, { ic: "lock" }), note: facts.where === "home" ? "Stored in Skydocked Home. It locks after 15 minutes." : "Stored on this device. A Bot gets only the item it needs." }) + (facts.where === "home" ? "" : tools());
}
export const vault = () => wait("the Vault", () => (facts.vault === "locked" ? locked() : inside()));
V.vaultShow = "all"; V.importFrom = ".env"; V.fSame = true;
const clear = () => { for (const k of Object.keys(V)) if (/^f[A-Z]/.test(k)) V[k] = k === "fSame"; V.fErr = ""; };
Object.assign(acts, {
  lock: () => { facts.vault = "locked"; V.item = V.seen = null; acts.bar(); acts.draw("unlock::Unlock Vault"); toast("The Vault is locked"); },
  unlock: () => { V.homePass = ""; facts.vault = "open"; acts.bar(); acts.draw("lock::Lock Vault"); toast("The Vault is open"); },
  addItem: (_, el) => menu(el, [["login", "Login"], ["card", "Card"], ["contact", "Contact info"], ["key", "Environment secret"]].map(([k, label]) => ({ icon: ICON[k], label, run: () => { clear(); acts.sub(`new:${k}`); } })).concat([null, { icon: "download", label: "Import", run: () => acts.sub("import") }]), "down-end"),
  copyItem: (v) => { const [id, name] = v.split(":"), i = items.find((x) => x.id === id); copy(name === "code" ? "402 917" : i[name], "Copied. Skydocked clears it in 60 seconds."); },
  share: (id) => { const i = items.find((x) => x.id === id); i.kind = i.kind === "site" ? "login" : "site"; acts.draw(); },
  testKey: (id) => acts.put("tested", id), dropCode: (id) => { items.find((x) => x.id === id).code = false; acts.draw(); toast("2FA key removed"); },
  dropItem: (id) => { items = items.filter((i) => i.id !== id); V.item = V.sure = null; acts.draw("addItem:"); toast("Removed"); },
  saveItem: () => {
    const [how, what] = V.sub.split(":"), name = V.fName?.trim();
    if (how === "edit") { const i = items.find((x) => x.id === what); if (name) i.kind === "card" ? (i.holder = name) : (i.name = name); if (V.fPass) i.kind === "card" ? (i.number = V.fPass) : (i.pass = V.fPass); if (V.fSite) i.kind === "contact" ? (i.email = V.fSite) : (i.site = V.fSite); if (V.fUser) i.kind === "contact" ? (i.phone = V.fUser) : (i.user = V.fUser); if (V.fCode) i.code = true; clear(); acts.back(); return toast("Changes saved"); }
    if (what === "key" && !/^[A-Z_][A-Z0-9_]*$/i.test(name)) { V.fErr = "Use letters, numbers and _ only, such as WEATHER_KEY."; return acts.draw("in:fName"); }
    const id = `n${items.length}${name}`; items.push({ id, kind: what, name: what === "card" ? `Card ending in ${(V.fPass || "0000").slice(-4)}` : name, holder: name, number: V.fPass, site: V.fSite, user: V.fUser, email: V.fSite, phone: V.fUser, pass: V.fPass, expires: V.fExp, zip: V.fZip, street: V.fStreet, city: V.fCity, code: !!V.fCode, label: "Added just now", used: "Never used" }); clear(); V.item = id; acts.back(`item:${id}`); toast("Saved in the Vault");
  },
  service: (n) => { clear(); V.fName = `${n.toUpperCase().replace(" ", "_")}_KEY`; acts.sub("new:key"); },
  preview: () => acts.sub("import2"), saveImport: () => { acts.back(); toast("Saved in the Vault"); },
  fakeFile: (name) => { V[name] = name === "fFile" ? "vault-backup.skydocked" : "GITHUB_TOKEN=sample\nMAPS_KEY=sample\nWEATHER_KEY=sample\n# a comment"; acts.draw(`in:${name}`); },
  backup: () => { if (V.fPass1.length < 8) V.fErr = "Use at least 8 characters."; else if (V.fPass1 !== V.fPass2) V.fErr = "The two passphrases are different."; else { clear(); acts.back(); return toast("Backup saved to Downloads"); } acts.draw("in:fPass1"); },
  restore: () => { clear(); acts.back(); toast("3 items added, nothing deleted"); },
});
changed.fill = (sub) => { if (!sub?.startsWith("edit:")) return; const i = items.find((x) => x.id === sub.slice(5)); clear(); Object.assign(V, { fName: i.kind === "card" ? i.holder : i.name, fSite: i.kind === "contact" ? i.email : i.site, fUser: i.kind === "contact" ? i.phone : i.user, fExp: i.expires, fZip: i.zip, fStreet: i.street, fCity: i.city }); };
