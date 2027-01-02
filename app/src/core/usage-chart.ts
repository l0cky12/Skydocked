import type { UsageGroup } from "./usage";

/** 0 is the gray of everything without a color of its own. */
export type Slot = 0 | 1 | 2 | 3 | 4;
const SLOTS = [1, 2, 3, 4] as const;

/** Below this part of the week, a color is too thin to see. */
const MIN_PART = 0.03;
const PLAIN = new Set(["deleted", "unknown", "none", "null", "other"]);
const FIXED: Readonly<Record<string, number>> = { you: 0, routine: 1, bot: 2 };

const hash = (key: string) => [...key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);

/**
 * The color of each group, by its key. The biggest four get one each. Size decides only who gets a color:
 * which one it is comes from the key, so that it stays when the order changes.
 */
export function colorSlots(groups: readonly Pick<UsageGroup, "key" | "tokens">[]): ReadonlyMap<string, Slot> {
  const total = groups.reduce((sum, { tokens }) => sum + tokens, 0);
  const keys = groups
    .filter(({ key, tokens }) => !PLAIN.has(key) && tokens > 0 && tokens >= total * MIN_PART)
    .sort((one, other) => other.tokens - one.tokens)
    .slice(0, SLOTS.length)
    .map(({ key }) => key)
    .sort((one, other) => Number(one in FIXED ? 0 : 1) - Number(other in FIXED ? 0 : 1) || (one < other ? -1 : 1));
  const free: Slot[] = [...SLOTS];
  const slots = new Map<string, Slot>();
  for (const key of keys) {
    const wanted = SLOTS[(FIXED[key] ?? hash(key)) % SLOTS.length];
    const slot = free.find((each) => each === wanted) ?? free[0] ?? 0;
    free.splice(free.indexOf(slot), 1);
    slots.set(key, slot);
  }
  return slots;
}

/** Whole percentages that add up to 100: the biggest remainders go up. */
export function wholeShares(parts: readonly number[]): readonly string[] {
  const total = parts.reduce((sum, part) => sum + part, 0);
  if (total <= 0) return parts.map(() => "0%");
  const exact = parts.map((part) => (part / total) * 100);
  const whole = exact.map(Math.floor);
  const left = 100 - whole.reduce((sum, part) => sum + part, 0);
  const up = new Set(exact.map((part, index) => ({ index, rest: part % 1 })).sort((one, other) => other.rest - one.rest).slice(0, left).map(({ index }) => index));
  return exact.map((part, index) => (part > 0 && part < 1 ? "<1%" : `${Math.floor(part) + Number(up.has(index))}%`));
}
