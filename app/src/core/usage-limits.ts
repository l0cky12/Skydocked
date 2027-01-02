export interface UsageLimit {
  readonly kind: "bot" | "routine";
  readonly id: string;
  readonly tokens: number;
  readonly used: number;
}
export interface UsageLimits {
  readonly limits: readonly UsageLimit[];
  /** The Ollama model that goes on after a limit. Null stops the Bot. */
  readonly model: string | null;
  readonly models: readonly string[];
  /** Why the models of this computer cannot be listed. */
  readonly problem: string | null;
}
export type LimitTarget = Pick<UsageLimit, "kind" | "id"> & { readonly name: string };
export type LimitChange = { readonly model: string | null } | (Pick<UsageLimit, "kind" | "id"> & { readonly tokens: number | null });

const UNITS: Readonly<Record<string, number>> = { "": 1, k: 1_000, m: 1_000_000, b: 1_000_000_000 };

/** Reads "3M", "500k" or "1,000,000". Null means that it is not a number of tokens. */
export function tokensIn(text: string): number | null {
  const [, digits = "", unit = ""] = /^([\d.,\s]*\d)\s*([kmb]?)$/i.exec(text.trim()) ?? [];
  const plain = digits.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(plain)) return null;
  const tokens = Math.round(Number(plain) * UNITS[unit.toLowerCase()]!);
  return tokens > 0 && Number.isSafeInteger(tokens) ? tokens : null;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
/** Written as people type it: "500k" or "1.2M". */
export const compactTokens = (tokens: number) => compact.format(tokens).replace("K", "k");
/** The text that `tokensIn` reads back as the same number. */
export const typedTokens = (tokens: number) => (tokensIn(compactTokens(tokens)) === tokens ? compactTokens(tokens) : tokens.toLocaleString("en-US"));
export const progressOf = ({ used, tokens }: UsageLimit) =>
  used >= tokens ? `Limit of ${compactTokens(tokens)} reached` : `${compactTokens(used)} of ${compactTokens(tokens)} tokens used`;
