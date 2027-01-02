import { use, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { isSimulated } from "../../native/bridge";
import { useHomeCapabilities } from "../../ui/home-capabilities";
import { useWorld } from "../../ui/session";
import { ByoCloud } from "../byo-boxes/ByoCloudPage";
import { Loading, Page, SettingsFrame, Tell, useDeep, useItems, useVisit } from "../dialogs/setting-parts";
import { Section } from "../dialogs/setting-rows";
import { AddHost } from "./AddHost";
import { AssignPage, Assignments, BotPage, DefaultPage } from "./Assignments";
import "./boxes.css";
import { Computers } from "./Computers";
import { Hosts, useDiscovery } from "./Hosts";
import { NewComputer } from "./NewComputer";
import { directory, type Directory } from "./placement";
import { wayTo, type Below, type Place } from "./places";
import { refresh, useOverview, usePolling, useTrouble } from "./state";

/** The title of that section, and what `find` calls it. */
export const BYO_CLOUD = "BYO Cloud";

interface Left {
  readonly item: string;
  readonly way: string;
  readonly top: number;
}

/** Opens the row again that led to a deeper page, and goes back to its button. */
function OpenAgain({ left }: { left: RefObject<Left | null> }) {
  const page = use(SettingsFrame)?.page;
  const { item, setItem } = useItems();
  useLayoutEffect(() => {
    const from = left.current;
    if (!from) return;
    if (item !== from.item) return setItem(from.item);
    left.current = null;
    const root = page?.current;
    if (!root) return;
    root.scrollTop = from.top;
    root.querySelector<HTMLElement>(`[data-item="${CSS.escape(from.item)}"] [data-way="${CSS.escape(from.way)}"]`)?.focus({ preventScroll: true });
  }, [item, left, page, setItem]);
  return null;
}

function Deeper({ place, ...below }: Below & { place: Place }) {
  const { data, leave } = below;
  const back = { label: "Boxes", go: leave };
  switch (place.kind) {
    case "host": return <Page title="Add host" back={back}><AddHost {...below} /></Page>;
    case "new": return <Page title="Create computer" back={back}><NewComputer {...below} first={place.bot} /></Page>;
    case "default": return <Page title="Default computer" back={back}><DefaultPage {...below} first={place.target} /></Page>;
    case "assign": return <Page title="Assign a Bot" back={back}><AssignPage {...below} target={place.target} /></Page>;
    case "bot": {
      const bot = data.bots.find(({ id }) => id === place.id);
      return (
        <Page title={bot?.name ?? "Bot"} back={back}>
          {bot ? <BotPage {...below} bot={bot} onto={place.onto} /> : <Tell>This Bot is archived or deleted.</Tell>}
        </Page>
      );
    }
  }
}

const Simulated = () => isSimulated && <Tell>Simulated. Nothing runs or costs money here, and the tokens you type are dropped.</Tell>;

function Content({ data, trouble, byoCloud }: { data: Directory; trouble: string | null; byoCloud: boolean }) {
  const page = use(SettingsFrame)?.page;
  const discovery = useDiscovery();
  const [place, setPlace] = useState<Place | null>(null);
  const { deep, open: openWay, leave } = useDeep();
  const left = useRef<Left | null>(null);
  const open = (to: Place, item?: string) => {
    if (item !== undefined) left.current = { item, way: wayTo(to), top: page?.current?.scrollTop ?? 0 };
    setPlace(to);
    openWay(wayTo(to));
  };
  if (deep !== undefined && place) return <Deeper key={deep} place={place} data={data} open={open} leave={leave} />;
  return (
    <Page title="Boxes">
      <OpenAgain left={left} />
      <Simulated />
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      <Computers data={data} open={open} byoCloud={byoCloud} />
      <Assignments data={data} open={open} />
      <Hosts data={data} open={open} discovery={discovery} />
      {byoCloud && <ByoCloud />}
    </Page>
  );
}

function HostManagement({ location, byoCloud }: { location: "local" | "home"; byoCloud: boolean }) {
  usePolling();
  const overview = useOverview();
  const trouble = useTrouble();
  const bots = useWorld((world) => world.bots);
  if (overview) return <Content data={directory(overview.hosts, overview.placement, bots, location, overview.network)} trouble={trouble} byoCloud={byoCloud} />;
  return (
    <Page title="Boxes">
      {trouble ? (
        <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void refresh()}>Try again</button>}>Skydocked could not load your boxes. {trouble}</Tell>
      ) : <Loading what="your boxes" />}
      {trouble && byoCloud && <ByoCloud />}
    </Page>
  );
}

const HostsOff = ({ deployment }: { deployment: "private" | "managed" }) => (
  <Section title="Hosts">
    {deployment === "managed" ? <Tell kind="warn">Your Skydocked Home needs an update before it can use hosts on your network. Until then, use BYO Cloud below.</Tell> : (
      <Tell>Host management is off. When it is on, every device that is signed in to Home can control your hosts and their computers. On your own Home server, the owner can set <code>SKYDOCKED_PRIVATE_HOME_BOXES=1</code> and restart Skydocked.</Tell>
    )}
  </Section>
);

export function BoxesPage({ find }: { find?: string | undefined }) {
  const access = useHomeCapabilities();
  const visit = useVisit();
  useEffect(() => {
    if (find === BYO_CLOUD) visit({ page: "boxes", seek: [{ text: BYO_CLOUD }] });
    // Only when the page opens: `visit` itself draws the window again.
  }, []);
  switch (access.kind) {
    case "local": return <HostManagement location="local" byoCloud />;
    case "loading": return <Page title="Boxes"><Loading what="your boxes" /></Page>;
    case "unavailable": return <Page title="Boxes"><Tell kind="bad">{access.message}</Tell></Page>;
    case "home": return access.boxes ? <HostManagement location="home" byoCloud={access.byoBoxes} /> : (
      <Page title="Boxes">
        <HostsOff deployment={access.deployment} />
        {access.byoBoxes && <ByoCloud />}
      </Page>
    );
  }
}
