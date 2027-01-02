import { useEffect, useState } from "react";
import type { BoxHost, Detection } from "../../core/boxes/types";
import { troubleOf } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { Glyph, None, Status, Sure, Tell } from "../dialogs/setting-parts";
import { Row, Section } from "../dialogs/setting-rows";
import { Icon } from "../Icon";
import { attachDetected } from "./AddHost";
import { client } from "./client";
import { InUse } from "./Computers";
import { NetworkSetup } from "./NetworkSetup";
import { isLocal, platformOf, platforms, whereHost, type Directory } from "./placement";
import type { Shown } from "./places";
import { changeOrTell } from "./state";
import { canCreate, noteOf } from "./words";

type Discovery = ReturnType<typeof useDiscovery>;

/** What agentd finds on its machine. It looks when Boxes opens, and again on request. A row that came later would move the buttons below it. */
export function useDiscovery() {
  const [found, setFound] = useState<readonly Detection[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const scan = () => {
    setBusy(true);
    setTrouble("");
    void client.discovery().then(setFound, (error: unknown) => setTrouble(troubleOf(error))).finally(() => setBusy(false));
  };
  useEffect(scan, []);
  return { found, busy, trouble, scan };
}

function Host({ data, open, host }: Shown & { host: BoxHost }) {
  const [asked, setAsked] = useState(false);
  const isReady = host.status.state === "ready";
  const place = data.placeOf(host.name);
  const targets = host.boxes.map((box) => ({ host: host.name, box: box.name, instanceId: box.instanceId })).filter(data.inUse);
  const where = whereHost(host);
  const note = noteOf(host, data.inHome);
  const about = !isReady ? <>{where}. <span className="is-trouble">{note}</span></> : where === "Docker" ? note : `${where}. ${note}`;
  const close = () => setAsked(false);
  const detach = () => {
    close();
    void changeOrTell(async (boxes) => {
      await boxes.detach(host.name);
      toast(`${place} detached`);
    });
  };
  return (
    <div data-host={host.name}>
      <Row label={place} note={about} lead={<Glyph icon={isLocal(host) ? "columns" : "environment"} />}>
        <Status kind={!isReady ? "bad" : canCreate(host) ? "on" : undefined}>{!isReady ? "Unavailable" : canCreate(host) ? "Ready" : "Connected"}</Status>
        <button type="button" className="pill" data-detach={host.name} aria-label={`Detach ${place}`} onClick={() => setAsked(true)}>Detach</button>
      </Row>
      {asked && (targets.length ? (
        <InUse data={data} targets={targets} what={`on ${place}`} then={`detach ${place}`} openDefault={() => open({ kind: "default", target: null })} onCancel={close} />
      ) : <Sure plain confirm="Detach" onConfirm={detach} onCancel={close}>Detach {place}? Its computers keep running. Add the host again to see them here.</Sure>)}
    </div>
  );
}

function Detected({ data, item }: { data: Directory; item: Detection }) {
  const [busy, setBusy] = useState(false);
  const name = platforms[item.platform];
  const hasVersion = item.available && item.detail.startsWith(name) && /\d/.test(item.detail);
  const attach = () => {
    setBusy(true);
    attachDetected(item, data.hosts.map((host) => host.name), data.inHome)
      .then(() => toast(`${name} attached. You can create a computer now.`), (error: unknown) => toast(troubleOf(error)))
      .finally(() => setBusy(false));
  };
  return (
    <div data-detected={item.platform}>
      <Row label={hasVersion ? item.detail : name} note={!item.available ? item.detail : hasVersion ? "Ready to attach" : `${item.detail}. Ready to attach`}>
        <button type="button" className="pill" data-attach={item.platform} aria-label={`Attach ${name}`} disabled={busy || !item.available} onClick={attach}>{busy ? "Checking…" : "Attach"}</button>
      </Row>
    </div>
  );
}

function Found({ data, discovery: { found, busy, trouble, scan } }: { data: Directory; discovery: Discovery }) {
  const fresh = found?.filter((item) => !data.local.some((host) => platformOf(host) === item.platform && host.address === item.address));
  return (
    <div className="s-sub" data-scan="">
      <div className="s-bar is-ends">
        <h3 role="status">{busy ? `Looking on ${data.here}…` : `Found on ${data.here}`}</h3>
        <button type="button" className="pill" data-action="scan" disabled={busy} aria-busy={busy || undefined} onClick={scan}>Scan again</button>
      </div>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {fresh?.map((item) => <Detected key={`${item.platform} ${item.address}`} data={data} item={item} />)}
      {fresh?.length === 0 && <None>Nothing new. Start Docker, VirtualBox or Hyper-V on {data.here} and scan again.</None>}
    </div>
  );
}

const ABOUT = "A host is a machine that runs these computers: this PC, or another computer such as an old laptop or a server. Skydocked keeps the sign-in details of a host where Skydocked runs. Bots cannot read them.";

export function Hosts({ data, open, discovery }: Shown & { discovery: Discovery }) {
  return (
    <Section title="Hosts" about={`${ABOUT}${data.inHome && !data.network ? " To use your own computer, add its SSH address." : ""}`} side={(
      <button type="button" className="pill" data-action="add-host" data-way="host" onClick={() => open({ kind: "host" })}><Icon name="plus" />Add host</button>
    )}>
      {data.hosts.map((host) => <Host key={host.name} data={data} open={open} host={host} />)}
      {data.network ? <NetworkSetup network={data.network} hasHosts={data.hosts.length > 0} /> : <Found data={data} discovery={discovery} />}
    </Section>
  );
}
