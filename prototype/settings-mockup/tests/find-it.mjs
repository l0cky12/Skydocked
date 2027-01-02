// Counts the find-it test from its click logs: node prototype/settings-mockup/tests/find-it.mjs [version ...]
// Each log is one agent doing one task. A wrong turn is a page opened that does not lead to the answer.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const dir = new URL("./find-it/", import.meta.url);
// Pages and sections that lead to each answer, in every version. Anything else that changes the page is a wrong turn.
const WAY = {
  "01": /^(Permissions|Safety|Rules|What may|Which rules)/, "02": /^(Permissions|Safety|Rules|What may|Which rules)/, "03": /^(Voice|Microphone|Which microphone)/, "04": /^(Vault|Safety|Saved items|Add item|Card$|Which passwords)/,
  "05": /^(General|Notifications|When does)/, "06": /^(Voice|Microphone|Your dictionary|How are words)/, "07": /^(Voice|Read aloud|Change the voice|Which voice)/, "08": /^(General|Appearance|Density|Compact|How does it look)/,
  "09": /^(Vault|Lock|Safety|Saved items|Which passwords)/, 10: /^(Voice|Microphone|Advanced|Transcript cleanup|How are words)/, 11: /^(Account|Start over|How do I)/, 12: /^(Account|Skydocked Home|Sync|Use this look|Do my devices)/,
  13: /^(Providers|Manage OpenRouter|OpenRouter|O OpenRouter|Personal Default|AI accounts|Which AI)/, 14: /^(Providers|Models|Choose|Claude Code|(O )?OpenAI|(A )?Anthropic|Which AI)/, 15: /^(Boxes|Computers|Your hosts|Hosts|Add host|Where do)/, 16: /^(Memory|Activity|Saved facts|What do they|What your Bots|Add a fact)/,
  17: /^(Usage|Activity|Weekly limits|Add a limit|How much)/, 18: /^(Skills|Apps|Work|Who can|Which skills)/,
};
// first: the finished design. second: tasks 11-18 again, after a fault in the sample data. third: after the fixes of the second run. fourth: after council round 1. fifth: after council round 2. sixth: with the only account of a provider open. seventh: after council round 3. eighth: after council round 4. final: after council round 5.
// Judged by hand against the answer key. Everything else named the right control.
const MISS = { "second-t15p": "picked New computer", "second-t15q": "picked New computer", "now-t07p": "gave up", "now-t12s": "gave up", "now-t07q": "named a list that holds the voices, not the control" };
const want = process.argv.slice(2), out = {};
for (const f of readdirSync(dir).sort()) {
  const [, v, t, run] = f.match(/^(\w+)-t(\d\d)(\w)\.json$/) ?? []; if (!v || (want.length && !want.includes(v))) continue;
  const log = JSON.parse(readFileSync(new URL(f, dir))), used = log.filter(([a]) => a === "click" || a === "key" || a === "type"), id = `${v}-t${t}${run}`;
  const wrong = used.filter(([a, , , l]) => a === "click" && l && !WAY[t].test(l)).map((x) => x[3]);
  const o = (out[v] ??= { runs: 0, found: 0, steps: 0, wrongTurns: 0, runsWithAWrongTurn: 0, first10: { found: 0, steps: 0, wrongTurns: 0 }, last8: { found: 0, steps: 0, wrongTurns: 0 }, detail: {} }), part = +t <= 10 ? o.first10 : o.last8, ok = log.at(-1)?.[0] === "pick" && !MISS[id];
  o.runs++; for (const x of [o, part]) { x.found += ok; x.steps += used.length; x.wrongTurns += wrong.length; } o.runsWithAWrongTurn += !!wrong.length;
  o.detail[t + run] = `${ok ? "found" : `missed: ${MISS[id] ?? "no answer"}`}, ${used.length} steps${wrong.length ? `, wrong: ${wrong.join(" / ")}` : ""}`;
}
for (const [v, o] of Object.entries(out)) console.log(v.padEnd(6), `found ${o.found}/${o.runs}  steps ${o.steps}  wrong turns ${o.wrongTurns} in ${o.runsWithAWrongTurn} runs   tasks 1-10: ${JSON.stringify(o.first10)}  11-18: ${JSON.stringify(o.last8)}`);
if (!want.length) writeFileSync(new URL("find-it-results.json", import.meta.url), JSON.stringify(out, null, 1));
