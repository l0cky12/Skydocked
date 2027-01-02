import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./vite.mjs";

const { progressOf, tokensIn, typedTokens } = await load("/src/core/usage-limits.ts");

test("reads the ways people write a number of tokens, and nothing else", () => {
  const read = { "3M": 3_000_000, "1.5m": 1_500_000, "500 k": 500_000, "1,000,000": 1_000_000, "2b": 2_000_000_000, " 42 ": 42 };
  for (const [text, tokens] of Object.entries(read)) assert.equal(tokensIn(text), tokens, text);
  for (const text of ["", "0", "-5", "lots", "3 dollars", "1.2.3", "0.0001", "$5", "9".repeat(30)]) assert.equal(tokensIn(text), null, text);
});

test("says how much of a limit is used", () => {
  assert.equal(progressOf({ used: 1_240_000, tokens: 3_000_000 }), "1.2M of 3M tokens used");
  assert.equal(progressOf({ used: 3_000_100, tokens: 3_000_000 }), "Limit of 3M reached");
  assert.equal(progressOf({ used: 400_000, tokens: 500_000 }), "400k of 500k tokens used");
});

test("a limit in its form reads back as the same number", () => {
  assert.equal(typedTokens(3_000_000), "3M");
  assert.equal(typedTokens(1_234_567), "1,234,567");
  for (const tokens of [1, 999, 500_000, 999_999, 1_250_000, 2_000_000_000, 5_000_000_000_000]) assert.equal(tokensIn(typedTokens(tokens)), tokens);
});
