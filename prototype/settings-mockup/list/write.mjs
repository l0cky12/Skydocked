// Writes SETTINGS.md, the list for people, from settings.json. Usage: node list/write.mjs
import { readFileSync, writeFileSync } from "node:fs";
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const list = read("settings.json"), links = read("parts/skills-links.json"), searches = read("searches.json");
const cell = (t) => String(t ?? "").replace(/\s+/g, " ").replaceAll("|", "\\|").replaceAll("<", "&lt;").trim();
const PAGES = { general: "General", voice: "Voice", account: "Account", providers: "Providers", boxes: "Boxes", permissions: "Permissions", vault: "Vault", memory: "Memory", usage: "Usage", skills: "Skills" };
const count = (l, v) => l.filter((e) => e.verdict === v).length, VERDICTS = ["keep", "move", "merge", "remove"];
const out = ["# Every setting of Skydocked", "", `${list.length} entries from the code: settings, buttons, messages and questions. \`settings.json\` has the same list with the options and the place of each one in the mock-up. \`node tests/check.mjs list\` looks for every entry that is not removed in the mock-up.`, "", "| Page | Entries | Keep | Move | Merge | Remove |", "| --- | --- | --- | --- | --- | --- |",
  ...Object.entries(PAGES).map(([id, name]) => { const l = list.filter((e) => e.page === id); return `| ${name} | ${l.length} | ${VERDICTS.map((v) => count(l, v)).join(" | ")} |`; }), `| All | ${list.length} | ${VERDICTS.map((v) => count(list, v)).join(" | ")} |`, "",
  "## Removed", "", "| Setting | Reason |", "| --- | --- |", ...list.filter((e) => e.verdict === "remove").map((e) => `| ${cell(`${PAGES[e.page]}, ${e.section}: ${e.label}`)} | ${cell(e.reason)} |`), "",
  "## Where the links to Settings, Skills go", "", "| Source | What it is | New place |", "| --- | --- | --- |", ...links.map((l) => `| \`${l.source}\` | ${cell(l.what)} | ${cell(l.goes)} |`), "",
  "## Settings that search shows under a new name", "", "| Before | Now | Reason |", "| --- | --- | --- |", ...Object.entries(searches).map(([k, v]) => `| ${cell(k)} | ${cell(v.now)} | ${cell(v.why)} |`), ""];
for (const [id, name] of Object.entries(PAGES)) out.push(`## ${name}`, "", "| Section | Label | Control | States | When it appears | Result | Reason | Source |", "| --- | --- | --- | --- | --- | --- | --- | --- |", ...list.filter((e) => e.page === id).map((e) => `| ${[e.section, e.label || "(no label)", e.control, [...(e.options ?? []), ...(e.states ?? [])].join("; "), e.when ?? "Always", e.verdict + (e.now && e.now.page !== e.page ? ` to ${PAGES[e.now.page] ?? e.now.page}` : ""), e.reason + (e.safety ? ` Safety: ${e.safety}` : "")].map(cell).join(" | ")} | \`${e.source.replace("app/src/components/", "")}\` |`), "");
writeFileSync(new URL("SETTINGS.md", import.meta.url), out.join("\n"));
