import { useEffect, useState } from "react";
import { brandOf, brands } from "../../core/providers/catalog";
import { isWaiting } from "../../core/providers/store";
import type { Overview } from "../../core/providers/types";
import { providers, useDisabledModels, useProviders } from "../../ui/models";
import { mode } from "../../ui/session";
import { Icon } from "../Icon";
import { BrandLogo } from "../models/BrandLogo";
import { ProviderPage } from "./provider-accounts";
import { AgentForm } from "./provider-agent";
import { groupsOf, groupStanding, isCustomAgent, isSetUp, matchesGroup, summaryOf, type ProviderGroup } from "./provider-entries";
import { Models } from "./provider-models";
import { Finder, Glyph, Loading, None, Page, Status, Tell, useDeep, Way } from "./setting-parts";
import { Row, Section } from "./setting-rows";
import "./providers.css";

const POLL_MS = 1000;
const ADD_AGENT = "agent";

/** Asks agentd about the providers, and about an install or a sign-in that waits, for as long as the caller is shown. */
export function useLiveProviders() {
  const state = useProviders();
  const { overview } = state;
  const polling = isWaiting(overview);
  useEffect(() => void providers.load(), []);
  useEffect(() => {
    if (!polling) return;
    let timer = 0;
    let open = true;
    const wait = () => {
      timer = window.setTimeout(() => void providers.poll().then(() => open && wait()), POLL_MS);
    };
    wait();
    return () => {
      open = false;
      clearTimeout(timer);
    };
  }, [polling]);
  return state;
}

/** For onboarding in a Home that takes only API keys. */
export const HOME_KEYS = "In Skydocked Home, API keys you enter here are stored on your Skydocked Cloud box. Keys on a local Skydocked stay on that computer and never transfer when you move.";

function CheckAgain({ label = "Check again", icon = false }: { label?: string; icon?: boolean }) {
  const { checking } = useProviders();
  return (
    <button type="button" className="pill" data-action="check-providers" disabled={checking} onClick={() => void providers.load()}>
      {icon && <Icon name="refresh" size={16} />}{checking ? "Checking…" : label}
    </button>
  );
}

interface Shown {
  readonly query: string;
  readonly all: boolean;
}
interface ListProps {
  groups: readonly ProviderGroup[];
  overview: Overview;
  home: boolean;
  onOpen: (page: string) => void;
}

function ProviderWay({ group, overview, onOpen }: Omit<ListProps, "groups" | "home"> & { group: ProviderGroup }) {
  const disabled = useDisabledModels();
  const { id, name } = group.brand;
  const [kind, text] = groupStanding(group, overview);
  const run = group.entries.find(({ cli }) => cli?.agent?.isCustom)?.cli?.agent?.configuration;
  return (
    <Way
      to={`p:${id}`} data={{ "data-provider": id }} onOpen={() => onOpen(`p:${id}`)} label={name}
      note={run ? <>This computer, <span className="s-mono">{run.command}</span></> : summaryOf(group, overview, disabled)}
      lead={<span className="s-ic provider-mark"><BrandLogo provider={id} /></span>} right={<Status kind={kind}>{run?.disabled ? "Off" : text}</Status>}
    />
  );
}

/** `privateHomeCli` is missing where a Home takes only API keys. */
const HomeNote = ({ overview }: { overview: Overview }) => (
  <Tell>
    Providers run on your Home server. Anyone signed in to this Home can use and manage these accounts. API keys that you add here are stored on that server. Keys on your own computer stay there.
    {!overview.privateHomeCli && " To sign in with a plan, ask the Home owner to enable sign-in and install the provider’s program on the server."}
  </Tell>
);

function ProviderList({ groups, overview, home, onOpen, shown: { query, all }, onShow }: ListProps & { shown: Shown; onShow: (shown: Shown) => void }) {
  const own = groups.filter(isCustomAgent);
  const known = groups.filter((group) => !isCustomAgent(group));
  const mine = known.filter((group) => isSetUp(group, overview));
  const rest = known.filter((group) => !mine.includes(group));
  const firsts = rest.filter(({ brand }) => brands.some(({ id }) => id === brand.id));
  const searches = query.trim() !== "";
  const ways = (shown: readonly ProviderGroup[]) => shown.map((group) => <ProviderWay key={group.brand.id} group={group} overview={overview} onOpen={onOpen} />);
  const hits = searches ? known.filter((group) => matchesGroup(group, query)) : mine;
  return (
    <>
      {home && <HomeNote overview={overview} />}
      <Section title="Your providers" about="A provider gives your Bots their models. Use a plan that you pay for, or an API key.">
        <div className="s-bar"><Finder label="Search providers" value={query} onType={(query) => onShow({ query, all })} /><CheckAgain icon /></div>
        {ways(hits)}
        {!hits.length && (searches ? <None>No matching providers</None> : <Tell>No provider is connected. Your Bots need one to answer. Choose one below.</Tell>)}
      </Section>
      {!searches && rest.length > 0 && (
        <Section title="Add a provider">
          {ways(all ? rest : firsts)}
          {!all && firsts.length < rest.length && <div className="s-under"><button type="button" className="pill" onClick={() => onShow({ query, all: true })}>Show all {known.length} providers</button></div>}
        </Section>
      )}
      <Section title="Your own agents">
        {ways(own)}
        {home ? <None>Add your own agents in the desktop app.</None> : overview.takesAgents
          ? <Way to={ADD_AGENT} onOpen={() => onOpen(ADD_AGENT)} lead={<Glyph icon="plus" />} label="Add your own agent" note="Any program that speaks the Agent Client Protocol (ACP)" />
          : !own.length && <None>Update Skydocked’s service to add your own agents.</None>}
      </Section>
    </>
  );
}

/** A Home that lets nobody change its accounts. The models still turn on and off, because every device keeps that for itself. */
const ReadOnlyList = ({ groups, overview, onOpen }: Omit<ListProps, "home">) => (
  <>
    <Tell kind="warn" side={<CheckAgain />}>
      Provider settings are read-only. The server owner can allow all signed-in devices to manage accounts: restart Skydocked’s service with <code>SKYDOCKED_PRIVATE_HOME_CLI=1</code>, then check again.
    </Tell>
    <Section title="Providers on your Home server">
      {groups.filter((group) => isSetUp(group, overview)).map((group) => group.entries.some(({ cli, api }) => (cli ?? api)?.models.length)
        ? <ProviderWay key={group.brand.id} group={group} overview={overview} onOpen={onOpen} />
        : <ReadOnlyRow key={group.brand.id} group={group} overview={overview} />)}
      <p className="s-about is-after">Signing in with a plan is not available here. Ask the owner of this Home to turn it on and to install the program of the provider on the server.</p>
    </Section>
  </>
);
function ReadOnlyRow({ group, overview }: { group: ProviderGroup; overview: Overview }) {
  const [kind, text] = groupStanding(group, overview);
  return <Row label={group.brand.name}><Status kind={kind}>{text}</Status></Row>;
}

export function Providers({ find }: { find?: string | undefined }) {
  const { overview, checking, trouble } = useLiveProviders();
  return <ProvidersView find={find} overview={overview} checking={checking} trouble={trouble} home={mode.kind === "home"} />;
}

interface ViewProps {
  find?: string | undefined;
  overview: Overview | null;
  checking: boolean;
  trouble: string | null;
  home: boolean;
}
export function ProvidersView({ find, overview, checking, trouble, home }: ViewProps) {
  const { deep, open, leave } = useDeep<string>(find ? `p:${brandOf(find, overview)?.id ?? find}` : undefined);
  // Kept here, so that the list is the same after a visit to a provider.
  const [shown, setShown] = useState<Shown>({ query: "", all: false });
  const groups = overview?.accounts ? groupsOf(overview, home) : [];
  const group = groups.find(({ brand }) => deep === `p:${brand.id}`);
  const readOnly = home && overview?.privateHomeCli === false;
  const back = { label: "Providers", go: leave };
  const stale = overview && trouble && <Tell kind="bad" side={<CheckAgain label="Try again" />}>{trouble}</Tell>;
  if (overview && group) {
    return (
      <Page key={deep} title={group.brand.name} back={back}>
        {stale}
        {readOnly ? <Models group={group} overview={overview} /> : <ProviderPage group={group} overview={overview} home={home} onLeave={leave} />}
      </Page>
    );
  }
  if (overview && deep === ADD_AGENT && !home) {
    return <Page key={deep} title="Add your own agent" back={back}><AgentForm agents={overview.cli} onCancel={leave} onOpen={(provider) => open(`p:${brandOf(provider, providers.get().overview)?.id ?? provider}`)} /></Page>;
  }
  return (
    <Page key="list" title="Providers">
      {stale}
      {!overview ? trouble
        ? <Tell kind="bad" side={<CheckAgain label="Try again" />}>Skydocked could not load your providers. Your settings are safe. Check your connection{home && " and that your Home server is up to date"}, then try again.</Tell>
        : <Loading what="your providers" />
        : !overview.accounts
          ? <Tell kind="warn" side={<CheckAgain />}>{home ? "Update your Home server to see your providers here." : "Update Skydocked to see your providers here."} Nothing was changed.</Tell>
          : readOnly ? <ReadOnlyList groups={groups} overview={overview} onOpen={open} /> : <ProviderList groups={groups} overview={overview} home={home} onOpen={open} shown={shown} onShow={setShown} />}
      {checking && <span className="sr" role="status">Checking your providers</span>}
    </Page>
  );
}
