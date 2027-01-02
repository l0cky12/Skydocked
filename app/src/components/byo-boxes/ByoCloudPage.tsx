import { useEffect, useState } from "react";
import { costOf, hasToken, type BoxState, type Cloud, type CloudBox } from "../../core/byo-boxes";
import { troubleOf } from "../../native/bridge";
import { useHomeCapabilities } from "../../ui/home-capabilities";
import { openMenu, toast, type MenuEntry } from "../../ui/overlay-state";
import { mode } from "../../ui/session";
import { Connect } from "../boxes/Connect";
import { Form, Labelled, NameField, TextField } from "../boxes/forms";
import { textIn } from "../dialogs/form";
import { IconButton, Loading, None, Status, Sure, Tell, useVisit } from "../dialogs/setting-parts";
import { PickButton, Row, Section } from "../dialogs/setting-rows";
import { client } from "./client";
import { change, refresh, useClouds, usePolling, useTrouble } from "./state";

const STATES = {
  starting: "Starting", running: "Running", stopping: "Stopping", stopped: "Stopped", unhealthy: "Needs attention",
} as const satisfies Record<BoxState, string>;

const TOKEN_STATES = {
  no_token: { label: "Not connected", kind: undefined },
  ready: { label: "Connected", kind: "on" },
  error: { label: "Cannot list your boxes", kind: "bad" },
  keychain_error: { label: "Cannot read the keychain", kind: "bad" },
} as const satisfies Record<Cloud["status"]["state"], unknown>;

/** agentd names the field of a wrong value on a line of its own. */
const readable = async (run: Promise<void>) => {
  try {
    await run;
  } catch (error) {
    throw new Error(troubleOf(error).replace(/✖ (.+)\n\s*→ at (\w+)/g, "The $2 $1."));
  }
};

const tell = (error: unknown) => toast(troubleOf(error));
const Out = ({ href, children }: { href: string; children: string }) => <a className="s-link" href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

function BoxRow({ cloud, box }: { cloud: Cloud; box: CloudBox }) {
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<"delete" | "connect" | null>(null);
  const { id, regions, sizes, wakesOnConnect, connectHelp, label } = cloud;
  const { name, state, region, size } = box;
  const close = () => setAsked(null);
  const run = (action: Promise<unknown>) => {
    setBusy(true);
    void change(action).catch(tell).finally(() => setBusy(false));
  };
  const destroy = () => {
    close();
    run(client.destroy(id, name).then(() => toast(`${name} deleted`)));
  };
  const start = () => run(client.start(id, name));
  const more = (anchor: HTMLElement) => {
    const entries: MenuEntry[] = [{ label: "Delete", icon: "trash", danger: true, run: () => setAsked("delete") }];
    if (state === "running") entries.unshift({ label: "Stop", icon: "pause", run: () => run(client.stop(id, name)) });
    if (state === "stopped" && wakesOnConnect) entries.unshift({ label: "Start", icon: "play", run: start });
    openMenu(anchor, entries, { side: "end", width: 170 });
  };
  const place = [regions.find((each) => each.id === region)?.label ?? region, sizes.find((each) => each.id === size)?.label ?? size].filter(Boolean).join(", ");
  return (
    <div className="s-cloud-box" data-cloud-box={name}>
      <Row label={name} note={`${place ? `${place}. ` : ""}${costOf(cloud, box)}`}>
        <Status kind={state === "running" ? "on" : undefined}><span data-box={name} data-state={state} role="status">{STATES[state]}</span></Status>
        {state === "stopped" && !wakesOnConnect ? (
          <button type="button" className="pill" data-action="start-box" aria-label={`Start ${name}`} disabled={busy} onClick={start}>Start</button>
        ) : (
          <button type="button" className="pill" data-action="connect-box" aria-label={`Connect to ${name}`} disabled={busy || (state !== "running" && state !== "stopped")} onClick={() => setAsked("connect")}>Connect</button>
        )}
        <IconButton icon="more" label={`More for ${name}`} title="More" aria-haspopup="menu" data-more={name} disabled={busy} onClick={(event) => more(event.currentTarget)} />
      </Row>
      {asked === "delete" && (
        <Sure confirm="Delete" onConfirm={destroy} onCancel={close}>Delete {name}? This deletes the box and all its files on {label}, and ends its cost. You cannot undo it.</Sure>
      )}
      {asked === "connect" && (
        <Connect title={`Connect to ${name}`} name={name} help={connectHelp} load={() => client.connect(id, name)} onClose={close}
          phones="To use this box from your iPhone, type these in the Skydocked app. Whoever has the token controls the box." />
      )}
    </div>
  );
}

function TokenForm({ cloud: { id, label, tokenHelp, tokenUrl }, close }: { cloud: Cloud; close: () => void }) {
  return (
    <Form title={`Connect ${label}`} confirm="Save token" busyLabel="Checking…" onCancel={close} done={() => { close(); toast(`${label} is connected`); }}
      submit={(form) => readable(change(client.saveToken(id, textIn(form, "token"))))}>
      <p className="s-about">{tokenHelp}</p>
      <a className="pill" href={tokenUrl} target="_blank" rel="noreferrer noopener">Open {label}</a>
      <TextField label={`${label} API token`} name="token" type="password" autoComplete="new-password" required
        note={`Skydocked checks the token, then stores it in the keychain on ${mode.kind === "home" ? "the Home server" : "this computer"}.`} />
    </Form>
  );
}

function NewBox({ cloud: { id, label, needsTailscaleKey, priceNote, regions, sizes, stoppedCost }, close }: { cloud: Cloud; close: () => void }) {
  const [region, setRegion] = useState(regions[0]?.id ?? "");
  const [sizeId, setSize] = useState((sizes.find(({ recommended }) => recommended) ?? sizes[0])?.id ?? "");
  const price = sizes.find((each) => each.id === sizeId)?.price;
  const create = (form: FormData) => readable(change(client.create(id, {
    name: textIn(form, "name"), region, size: sizeId, ...(needsTailscaleKey && { tailscaleKey: textIn(form, "tailscaleKey") }),
  })));
  return (
    <Form title={`New box on ${label}`} confirm="Create box" busyLabel="Creating…" submit={create} done={close} onCancel={close}>
      <NameField defaultValue="skydocked" />
      <div className="s-two">
        <Labelled label="Region"><PickButton label="Region" name="region" value={region} onPick={setRegion} choices={regions.map((each) => ({ value: each.id, label: each.label }))} /></Labelled>
        <Labelled label="Size"><PickButton label="Size" name="size" value={sizeId} onPick={setSize} choices={sizes.map((each) => ({ value: each.id, label: each.label }))} /></Labelled>
      </div>
      {needsTailscaleKey && (
        <TextField label="Tailscale auth key" name="tailscaleKey" type="password" autoComplete="new-password" placeholder="tskey-auth-" required
          note={<>The box joins your tailnet with this key, so that only you can reach it. Create a one-time key on <Out href="https://login.tailscale.com/admin/settings/keys">Tailscale</Out>. Skydocked uses it once and does not keep it.</>} />
      )}
      <p className="s-about" data-price="">{price}. {stoppedCost} {priceNote}</p>
    </Form>
  );
}

function CloudPart({ cloud }: { cloud: Cloud }) {
  const [asked, setAsked] = useState<"token" | "remove" | "new" | null>(null);
  const { id, label, priceNote, sizes, status } = cloud;
  const { label: state, kind } = TOKEN_STATES[status.state];
  const close = () => setAsked(null);
  const removeToken = () => {
    close();
    void change(client.deleteToken(id)).then(() => toast("Token removed"), tell);
  };
  return (
    <div className="s-sub s-cloud" data-cloud={id}>
      <Row label={label} note={`From ${sizes[0]?.price}. ${priceNote}`}>
        <Status kind={kind}>{state}</Status>
        {status.state === "no_token" && <button type="button" className="pill" data-action="connect-cloud" aria-label={`Connect ${label}`} onClick={() => setAsked("token")}>Connect</button>}
        {status.state === "ready" && <button type="button" className="pill" data-action="create-box" aria-label={`Create box on ${label}`} onClick={() => setAsked("new")}>Create box</button>}
        {hasToken(cloud) && <button type="button" className="pill" data-action="remove-token" aria-label={`Remove the ${label} token`} onClick={() => setAsked("remove")}>Remove token</button>}
      </Row>
      {"message" in status && <Tell kind="bad">{status.message}</Tell>}
      {asked === "remove" && (
        <Sure confirm="Remove token" onConfirm={removeToken} onCancel={close}>
          Remove the {label} token? Your boxes keep running and keep costing money. Skydocked cannot show or stop them until you paste a token again.
        </Sure>
      )}
      {asked === "token" && <TokenForm cloud={cloud} close={close} />}
      {status.state === "ready" && status.boxes.map((box) => <BoxRow key={box.name} cloud={cloud} box={box} />)}
      {status.state === "ready" && status.boxes.length === 0 && <None>No boxes yet</None>}
      {asked === "new" && <NewBox cloud={cloud} close={close} />}
    </div>
  );
}

export function ByoCloud() {
  usePolling();
  const clouds = useClouds();
  const trouble = useTrouble();
  return (
    <Section title="BYO Cloud" about="Bring your own cloud: run a box on a server in your own cloud account. The cloud bills you directly.">
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {!clouds && !trouble && <Loading what="your clouds" />}
      {clouds?.map((cloud) => <CloudPart key={cloud.id} cloud={cloud} />)}
    </Section>
  );
}

const BYO_CLOUD = { page: "boxes", find: "BYO Cloud", seek: [{ text: "BYO Cloud", at: '[data-action="byo-cloud"], section[aria-label="BYO Cloud"]' }] } as const;

/** Shown in the Vault, because the tokens are secrets too. */
export function StoredCloudTokens() {
  const visit = useVisit();
  const access = useHomeCapabilities();
  const allowed = access.kind === "local" || (access.kind === "home" && access.byoBoxes);
  const stored = useClouds()?.filter(hasToken) ?? [];
  useEffect(() => { if (allowed) void refresh(); }, [allowed]);
  if (!allowed || stored.length === 0) return null;
  return (
    <Section title="Used by Skydocked itself" about="Bots cannot see or use this">
      {stored.map(({ id, label }) => (
        <Row key={id} label={`${label} API token`} note="Stored. Remove it in Boxes, under BYO Cloud.">
          <button type="button" className="pill" aria-label={`Open Boxes for ${label}`} onClick={() => visit(BYO_CLOUD)}>Open Boxes</button>
        </Row>
      ))}
    </Section>
  );
}
