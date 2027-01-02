import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./vite.mjs";

const { colorSlots, wholeShares } = await load("/src/core/usage-chart.ts");
const groups = (used) => Object.entries(used).map(([key, tokens]) => ({ key, tokens }));

test("a Bot keeps its color when another one uses more", () => {
  const before = colorSlots(groups({ "bot:marlow": 500, "bot:pip": 300, "bot:tally": 100 }));
  const after = colorSlots(groups({ "bot:tally": 900, "bot:pip": 800, "bot:marlow": 700 }));
  for (const key of before.keys()) assert.equal(after.get(key), before.get(key), key);
});

test("no two groups share a color, and the rest stay gray", () => {
  const slots = colorSlots(groups({ deleted: 900, a: 600, b: 500, c: 400, d: 300, e: 200, f: 1 }));
  assert.deepEqual([...slots.keys()].sort(), ["a", "b", "c", "d"]);
  assert.deepEqual([...slots.values()].sort(), [1, 2, 3, 4]);
});

test("whole shares add up to 100, and a tiny one is not zero", () => {
  assert.deepEqual(wholeShares([1, 1, 1]), ["34%", "33%", "33%"]);
  assert.deepEqual(wholeShares([999, 1]), ["100%", "<1%"]);
  assert.deepEqual(wholeShares([0, 0]), ["0%", "0%"]);
});
