import { brandOf, brandsIn, isConnected, isUsable, matchesProvider, type Brand } from "../../core/providers/catalog";
import type { ApiProvider, CliStatus, Install, KeyStatus, Login, Overview, ProviderAccount } from "../../core/providers/types";
import { LOGIN_ENDINGS } from "./provider-cli";

/** One way to reach a provider: a program that signs in, or an API. */
export interface Entry {
  readonly provider: string;
  readonly name: string;
  readonly accounts: readonly ProviderAccount[];
  /** An agent in Home whose sign-in opens a browser, which only the server itself has. */
  readonly requiresLocalSignIn?: boolean;
  readonly cli?: CliStatus;
  readonly api?: ApiProvider;
}

export interface ProviderGroup {
  readonly brand: Brand;
  readonly entries: readonly Entry[];
}

/** The sign-in or key that the computer has itself. */
export const PRIMARY = "primary";
/** A server of the user's own that speaks the OpenAI API. */
export const CUSTOM = "openai-compatible";

export type Standing = readonly [kind: "on" | "ask" | "bad" | undefined, text: string];

export const PLANS: Readonly<Partial<Record<string, string>>> = {
  openai: "ChatGPT Plus, $20 a month",
  anthropic: "Claude Pro, $20 a month",
  gemini: "Google AI Pro, $19.99 a month",
  xai: "SuperGrok, $30 a month",
  "github-copilot": "Copilot Pro, $10 a month",
};

export const loginOf = ({ cli }: Entry, { id, login }: ProviderAccount) => (id === PRIMARY ? cli?.login ?? null : login);
export const countOf = ({ accounts }: Entry) => accounts.filter(({ isNew }) => !isNew).length;
export const signsIn = ({ cli }: Entry) => Boolean(cli?.methods.length);
export const isCustomAgent = ({ entries }: ProviderGroup) => entries.some(({ cli }) => cli?.agent?.isCustom);

/** A key works with a provider that has an API, and with an agent that has no better way in. */
const takesKey = ({ cli, api }: Entry, siblings: readonly Entry[]) =>
  api ? api.key !== null : Boolean(cli?.agent?.keyName) && !(cli?.methods.length && siblings.some((each) => each.api));

export function canAddKey(entry: Entry, siblings: readonly Entry[], home: boolean) {
  const { provider, cli, accounts } = entry;
  if (provider === CUSTOM && !home) return true;
  const hasOwnServer = accounts.some(({ isDefault, endpoint }) => isDefault && endpoint);
  return !hasOwnServer && (!cli || isUsable(cli)) && takesKey(entry, siblings);
}

/** How an account gets in, as its row says it. */
export function wayOf({ cli, api, provider }: Entry, { endpoint }: ProviderAccount) {
  if (cli) return cli.name;
  if (endpoint) return "Your own server";
  if (api?.key) return "API key";
  return provider === "ollama" ? "Local" : "config.json";
}

function defaultStanding({ cli, api }: Entry, { endpoint }: ProviderAccount): Standing {
  if (cli) {
    const { agent, path, problem, signedIn, usesApiKey, methods, worksSignedOut } = cli;
    if (agent?.configuration?.disabled) return [undefined, "Off"];
    if (!path) return [undefined, "Not installed"];
    if (problem) return ["bad", "Not usable"];
    if (signedIn === null) return [undefined, "Not checked"];
    if (signedIn) return ["on", usesApiKey || (agent?.keyName && !methods.length) ? "Key saved" : agent && !methods.length ? "Connected" : "Signed in"];
    return [worksSignedOut ? undefined : "bad", "Signed out"];
  }
  if (api?.key && !api.key.configured) return ["bad", "No key"];
  if (api?.problem || api?.modelsProblem) return ["bad", "Needs attention"];
  if (endpoint) return ["on", "Server saved"];
  return ["on", api?.key ? "Key saved" : "Running"];
}

const hasFailed = (entry: Entry, account: ProviderAccount, login: Login) =>
  login.state !== "completed" && login.state !== "pending" && !(account.isDefault && entry.cli?.signedIn && login.state !== "failed");

export function accountStanding(entry: Entry, account: ProviderAccount): Standing {
  const login = loginOf(entry, account);
  if (login?.state === "pending") return ["ask", "Signing in"];
  if (login && hasFailed(entry, account, login)) return ["bad", login.state === "cancelled" ? "Not signed in" : "Sign-in failed"];
  if (account.isDefault) return defaultStanding(entry, account);
  if (login?.state === "completed") return ["on", "Signed in"];
  if (account.endpoint) return ["on", "Server saved"];
  if (account.key?.configured || (entry.api && account.id !== PRIMARY)) return ["on", "Key saved"];
  return [undefined, account.key ? "No key" : "Not checked"];
}

/** Why an account cannot answer, or null when nothing is known to be wrong. */
export function troubleWith(entry: Entry, account: ProviderAccount): string | null {
  const login = loginOf(entry, account);
  const { cli, api } = entry;
  const stops = "Bots with this account cannot answer.";
  if (login && login.state !== "completed" && login.state !== "pending" && hasFailed(entry, account, login)) return `${login.error ?? LOGIN_ENDINGS[login.state]} ${stops}`;
  if (!account.isDefault || cli?.agent?.configuration?.disabled) return null;
  if (cli) {
    if (cli.path && cli.problem) return cli.problem;
    return cli.signedIn === false && !cli.worksSignedOut ? `${cli.name} is signed out. ${stops} Sign in again.` : null;
  }
  if (api?.key && !api.key.configured) return `This account has no key. ${stops}`;
  return api?.modelsProblem ?? api?.problem ?? null;
}

const answersAlone = (overview: Overview) => (entry: Entry) =>
  countOf(entry) === 0 && (entry.cli ?? entry.api)?.models.length !== 0 && isConnected(overview, entry.provider);

export const worksWithoutAccount = ({ entries }: ProviderGroup, overview: Overview) => entries.some(answersAlone(overview));

export function groupStanding(group: ProviderGroup, overview: Overview): Standing {
  const { entries } = group;
  if (entries.some(({ cli }) => cli?.install?.run?.state === "pending")) return ["ask", "Installing"];
  if (entries.some(({ cli, accounts }) => [cli?.login, ...accounts.map(({ login }) => login)].some((login) => login?.state === "pending"))) return ["ask", "Signing in"];
  const all = entries.flatMap((entry) => entry.accounts.filter(({ isNew }) => !isNew).map((account) => accountStanding(entry, account)));
  const [first] = all;
  if (!first) return worksWithoutAccount(group, overview) ? ["on", "Connected"] : [undefined, "Not connected"];
  if (all.some(([kind]) => kind === "bad")) return ["bad", "Needs attention"];
  return all.some(([kind]) => kind === "on") ? ["on", "Connected"] : first;
}

/** Whether somebody set it up or is at it, so that it belongs to "Your providers". */
export const isSetUp = (group: ProviderGroup, overview: Overview) =>
  group.entries.some((entry) => countOf(entry) > 0) || groupStanding(group, overview)[0] !== undefined;

/** What a provider asks for before anybody has set it up. */
function waysIn({ brand, entries }: ProviderGroup) {
  if (entries.every((entry) => entry.requiresLocalSignIn)) return "Needs a sign-in on the server";
  if (entries.some(({ provider }) => provider === "ollama")) return "Runs on your own computer, no key";
  if (brand.id === CUSTOM) return "A server of your own, such as LM Studio";
  // A program that is not installed may not say yet how it signs in.
  const hasSignIn = entries.some((entry) => signsIn(entry) || (entry.cli && !entry.cli.agent));
  const hasKey = entries.some((entry) => takesKey(entry, entries));
  if (!hasSignIn) return hasKey ? "API key" : "";
  const plan = PLANS[brand.id] ?? "Sign in";
  return hasKey ? `${plan}, or an API key` : plan;
}

export function summaryOf(group: ProviderGroup, overview: Overview, disabled: readonly string[]) {
  const accounts = group.entries.flatMap((entry) => entry.accounts.filter(({ isNew }) => !isNew));
  const [first] = accounts;
  if (!first && !worksWithoutAccount(group, overview)) return waysIn(group);
  const models = group.entries.flatMap(({ provider, cli, api }) => (cli ?? api)?.models.map(({ id }) => `${provider}:${id}`) ?? []);
  const on = models.filter((key) => !disabled.includes(key)).length;
  const who = !first ? "No account needed" : accounts.length === 1 ? first.label : `${accounts.length} accounts`;
  return models.length ? `${who}, ${on} ${models.length === 1 ? "model" : "models"}` : who;
}

/** What stays when Skydocked stops using an account. */
export function leftBehind(entry: Entry, { id, key }: ProviderAccount, home: boolean) {
  const { cli, name, provider } = entry;
  if (cli && signsIn(entry)) {
    if (home) return "This deletes its sign-in from the server. The server’s own account is only disconnected from Skydocked.";
    return id === PRIMARY ? `You stay signed in to ${name} outside Skydocked.` : "Skydocked deletes the sign-in that it saved.";
  }
  if (key?.source === "environment") return `${key.name} stays in the environment of Skydocked’s service.`;
  return provider === "ollama" ? "Ollama stays on this computer." : "Skydocked deletes the key that it saved.";
}

export function keySource({ configured, source, shadowedBy }: KeyStatus) {
  if (shadowedBy) return `${shadowedBy} in the environment of Skydocked’s service wins over the key you saved. Remove the variable to use the saved key.`;
  if (source === "environment") return "The key comes from the environment of Skydocked’s service. It wins over a key that you save here.";
  if (source === "secrets.json") return "The key is in secrets.json on the computer that runs Skydocked’s service, without encryption. A key in the environment of that service wins over it.";
  return configured ? "The key is saved and encrypted on the computer that runs Skydocked’s service." : "No key is set.";
}

/** An install or a sign-in that waits for its end. */
export type Flow =
  | { readonly kind: "install"; readonly cli: CliStatus; readonly run: Install }
  | { readonly kind: "login"; readonly cli: CliStatus; readonly login: Login; /** Missing for the computer's own sign-in. */ readonly account?: string };

export function flowOf(entries: readonly Entry[]): Flow | undefined {
  for (const { cli, accounts } of entries) {
    if (!cli) continue;
    const run = cli.install?.run;
    if (run?.state === "pending") return { kind: "install", cli, run };
    for (const { id, login } of accounts) if (login?.state === "pending" && id !== PRIMARY) return { kind: "login", cli, login, account: id };
    if (cli.login?.state === "pending") return { kind: "login", cli, login: cli.login };
  }
  return undefined;
}

export function groupsOf(overview: Overview, home: boolean): readonly ProviderGroup[] {
  const accountsOf = (provider: string) => overview.accounts?.filter((each) => each.provider === provider) ?? [];
  const clis = home && overview.privateHomeCli === undefined ? [] : overview.cli.map((cli): Entry => {
    const accounts = accountsOf(cli.provider);
    const requiresLocalSignIn = home && !!cli.agent && !cli.agent.keyName && !cli.methods.includes("device")
      && !cli.worksSignedOut && !cli.signedIn && !accounts.some((account) => !account.isNew && cli.signedIn !== false);
    // Leave pending installations cancellable even when the server no longer offers a sign-in.
    const unavailable = requiresLocalSignIn && cli.install?.run?.state !== "pending";
    return { name: cli.name, provider: cli.provider, accounts, requiresLocalSignIn: unavailable, cli: unavailable ? { ...cli, install: null, methods: [] } : cli };
  });
  const apis = (overview.api ?? []).filter(({ provider }) => !(home && provider === "ollama")).map((api): Entry => ({
    name: api.name ?? brandOf(api.provider)?.name ?? "OpenAI-compatible server", provider: api.provider, api, accounts: accountsOf(api.provider),
  }));
  const entries = [...clis, ...apis];
  const grouped = Map.groupBy(entries, ({ provider }) => brandOf(provider, overview)?.id);
  return brandsIn(overview, entries.map(({ provider }) => provider)).map((brand) => ({ brand, entries: grouped.get(brand.id) ?? [] }));
}

export const matchesGroup = ({ brand, entries }: ProviderGroup, query: string) => matchesProvider(brand, entries.flatMap(({ provider, name, cli }) =>
  [provider, name, ...(cli?.agent ? ["ACP agent"] : []), ...(provider === CUSTOM ? ["LM Studio", "custom endpoint"] : [])]), query);
