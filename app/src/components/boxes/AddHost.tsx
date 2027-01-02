import { useState } from "react";
import type { Detection, NewHost, Platform, Setting } from "../../core/boxes/types";
import { toast } from "../../ui/overlay-state";
import { textIn } from "../dialogs/form";
import { CodeLine, Log } from "../dialogs/setting-parts";
import { Fact, PickButton } from "../dialogs/setting-rows";
import { client } from "./client";
import { Confirm, FieldTrouble, Form, Labelled, NameField, Stage, TextField } from "./forms";
import { freeName, platforms, type Directory } from "./placement";
import type { Below } from "./places";
import { change } from "./state";

interface HostField {
  readonly name: Setting;
  readonly label: string;
  readonly placeholder: string;
  readonly help?: string;
}
interface HostForm {
  readonly address: { readonly label: string; readonly placeholder: string; readonly pattern: string; readonly help?: string };
  /** Comes before the token. */
  readonly login?: HostField;
  readonly token?: { readonly label: string; readonly placeholder?: string };
  readonly fields: readonly HostField[];
  readonly advanced: readonly HostField[];
}

const settingsOf = (platform: Platform) => {
  const { login, fields, advanced } = forms[platform];
  return { required: [...(login ? [login] : []), ...fields], advanced };
};

const https = (placeholder: string) => ({ label: "Server address", placeholder, pattern: "https://[^\\/@\\s?#]+/?" });
const desktopHost = (placeholder: string, product: string) => ({
  label: "SSH address", placeholder, pattern: "local|ssh://[^\\/\\s?#]+/?",
  help: `Enter local to use ${product} where Skydocked runs, or use SSH with a trusted key. A Home in the cloud needs SSH.`,
});

const OWN_IMAGE = "Leave this empty and Skydocked downloads Debian 13.";

const forms: Readonly<Record<Platform, HostForm>> = {
  pve: {
    address: https("https://pve.home.arpa:8006"),
    token: { label: "API token", placeholder: "user@realm!id=secret" },
    fields: [],
    advanced: [
      { name: "node", label: "Node", placeholder: "pve-01", help: "Needed when the cluster has more than one." },
      { name: "storage", label: "Disk storage", placeholder: "local-lvm", help: "Leave this empty and Skydocked picks one." },
      { name: "image", label: "Image", placeholder: "local:import/debian.qcow2", help: OWN_IMAGE },
      { name: "bridge", label: "Network bridge", placeholder: "vmbr0", help: "Leave this empty to use vmbr0." },
    ],
  },
  nas: {
    address: { ...https("https://nas.home.arpa"), help: "Needs TrueNAS 25.10 or later." },
    token: { label: "API key" },
    fields: [
      { name: "storage", label: "Parent dataset", placeholder: "tank/boxes", help: "Skydocked creates the disks inside this dataset." },
      { name: "image", label: "Image", placeholder: "/mnt/tank/images/debian.qcow2", help: "The full path on the TrueNAS system." },
    ],
    advanced: [],
  },
  hv: {
    address: desktopHost("ssh://user@hv01.home.arpa", "Hyper-V"),
    fields: [],
    advanced: [
      { name: "storage", label: "VM folder", placeholder: "D:\\VMs", help: "A folder on the computer that runs Hyper-V." },
      { name: "network", label: "Virtual switch", placeholder: "Default Switch" },
      { name: "image", label: "Image", placeholder: "C:\\Images\\debian-gen2.vhdx", help: OWN_IMAGE },
    ],
  },
  vb: {
    address: desktopHost("ssh://user@lab.home.arpa", "VirtualBox"),
    fields: [],
    advanced: [
      { name: "storage", label: "VM folder", placeholder: "/home/user/vms", help: "A folder on the computer that runs VirtualBox." },
      { name: "image", label: "Image", placeholder: "/home/user/images/debian.vdi", help: OWN_IMAGE },
    ],
  },
  vs: {
    address: https("https://vcenter.home.arpa"),
    login: { name: "user", label: "User", placeholder: "user@vsphere.local" },
    token: { label: "Password" },
    fields: [
      { name: "template", label: "Template", placeholder: "vm-123", help: "The inventory ID of the VM that Skydocked clones. It is in the address of that VM in vCenter." },
    ],
    advanced: [],
  },
  docker: {
    address: {
      label: "Docker address", placeholder: "ssh://user@debian.home.arpa", pattern: "(ssh|unix|npipe)://\\S+",
      help: "Use SSH with a trusted key or enter the Docker socket where Skydocked runs, such as unix:///var/run/docker.sock.",
    },
    fields: [],
    advanced: [],
  },
};

function readHost(form: FormData, platform: Platform): NewHost {
  const value = (key: string) => textIn(form, key).trim();
  const host = { name: value("name"), address: value("address") };
  if (platform === "docker") return host;
  const { required, advanced } = settingsOf(platform);
  for (const { name, label } of required) if (!value(name)) throw new FieldTrouble(name, `Fill in ${label}.`);
  const settings = Object.fromEntries([...required, ...advanced].filter(({ name }) => value(name)).map(({ name }) => [name, value(name)]));
  const token = value("token");
  return { ...host, platform, settings, ...(token && { token }) };
}

export async function attachDetected({ platform, address }: Detection, taken: readonly string[], inHome: boolean): Promise<void> {
  const base = inHome ? "home-server" : "this-pc";
  const name = freeName(platform === "docker" ? base : `${base}-${platform}`, taken);
  await change((boxes) => boxes.attach({ name, address, platform }));
}

const WHERE: Partial<Record<Platform, string>> = {
  pve: "In Proxmox, choose the node, then System, then Certificates. Compare pveproxy-ssl.pem, or pve-ssl.pem if that one is missing.",
  nas: "In your browser, open the TrueNAS page, select the lock next to the address, and compare the SHA-256 fingerprint.",
  vs: "In your browser, open the vCenter page, select the lock next to the address, and compare the SHA-256 fingerprint.",
};

interface Unknown {
  readonly host: NewHost;
  readonly certificate: string;
}

function TrustServer({ unknown: { host, certificate }, back, trusted }: { unknown: Unknown; back: () => void; trusted: (host: NewHost) => void }) {
  const overSsh = host.address.startsWith("ssh:");
  const secret = host.platform === "vs" ? "password" : "token";
  const trust = async () => {
    const known = { ...host, settings: { ...host.settings, certificate } };
    await client.check(known);
    trusted(known);
  };
  return (
    <Stage title="Is this your server?" about={overSsh
      ? "Home has not connected to this server before. Compare its key before you trust it."
      : `It uses a certificate that it made itself. That is normal at home, but Skydocked cannot tell whose server it is. Skydocked has not sent your ${secret} yet. Compare this fingerprint with the one on the server.`}>
      <Fact label="Address" value={host.address} />
      <CodeLine text={certificate} copyLabel="Copy fingerprint" copied="Copied the fingerprint" />
      <p className="s-about">{overSsh
        ? <>On that server, run <code>ssh-keygen -lf</code> with its host key file, such as <code>/etc/ssh/ssh_host_ed25519_key.pub</code>, and compare the result.</>
        : host.platform && WHERE[host.platform]}</p>
      <Confirm back={back} confirm="Trust this server" busyLabel="Checking…" act={trust} />
    </Stage>
  );
}

function HostReady({ host, back, leave }: { host: NewHost; back: () => void; leave: () => void }) {
  const platform = host.platform ?? "docker";
  const { required, advanced } = settingsOf(platform);
  const save = async () => {
    await change((boxes) => boxes.attach(host));
    toast(`${host.name} saved. You can create a computer there now.`);
  };
  return (
    <Stage title="Host connected" about="The connection works. Save the host to see its status and its computers.">
      <Fact label="Host name" value={host.name} />
      <Fact label="Platform" value={platforms[platform]} />
      <Fact label="Address" value={host.address} />
      {[...required, ...advanced].map(({ name, label }) => {
        const value = host.settings?.[name];
        return value && <Fact key={name} label={label} value={value} />;
      })}
      <Confirm back={back} confirm="Save host" busyLabel="Saving…" act={save} done={leave} />
    </Stage>
  );
}

function introOf({ network, inHome }: Directory): string {
  if (network) return "Use an address on your own network. Allow it in the connector there first.";
  if (inHome) return "The Home server connects to this host and keeps its credentials. Local addresses and sockets refer to the Home server. To use your PC, enter an SSH address reachable from Home.";
  return "Connect to a computer on your network or a remote server.";
}

const PLATFORMS = (["pve", "nas", "hv", "vs", "vb", "docker"] as const satisfies readonly Platform[]).map((value) => ({ value, label: platforms[value] }));

export function AddHost({ data, leave }: Below) {
  const [platform, setPlatform] = useState<Platform>("pve");
  const [checked, setChecked] = useState<NewHost | null>(null);
  const [unknown, setUnknown] = useState<Unknown | null>(null);
  const { address: { help, ...address }, login, token, fields, advanced } = forms[platform];
  const check = async (form: FormData) => {
    const host = readHost(form, platform);
    // Adding a server again gives it a new token or certificate.
    const isTaken = data.hosts.some((each) => each.name === host.name && (!token || each.platform !== platform || each.address !== host.address));
    if (isTaken) throw new FieldTrouble("name", "You already have a host with that name.");
    const certificate = await client.check(host);
    if (certificate) setUnknown({ host, certificate });
    else setChecked(host);
  };
  const field = ({ help: note, ...input }: HostField, required: boolean) => <TextField key={input.name} note={note} required={required} {...input} />;
  return (
    <>
      <Form title="Add host" hideTitle hidden={!!checked || !!unknown} confirm="Check connection" busyLabel="Checking…" submit={check} onCancel={leave}>
        <p className="s-about">{introOf(data)} The check creates nothing and can take half a minute.</p>
        <div className="s-two">
          <Labelled label="Platform"><PickButton<Platform> label="Platform" name="platform" value={platform} onPick={setPlatform} choices={PLATFORMS} /></Labelled>
          <NameField label="Host name" placeholder="homelab" />
        </div>
        <div key={platform}>
          <TextField name="address" maxLength={500} title={`Enter an address such as ${address.placeholder}`} note={help} required {...address} />
          {login && field(login, true)}
          {token && <TextField type="password" name="token" autoComplete="new-password" maxLength={8000} required {...token} />}
          {fields.map((each) => field(each, true))}
          {advanced.length > 0 && <Log title="Advanced">{advanced.map((each) => field(each, false))}</Log>}
        </div>
        {platform === "docker" && <p className="s-about">To prepare a new Debian 13 server, run <code>scripts/proxmox-box-host.sh</code> on it first.</p>}
      </Form>
      {unknown && !checked && <TrustServer unknown={unknown} back={() => setUnknown(null)} trusted={setChecked} />}
      {checked && <HostReady host={checked} back={() => { setChecked(null); setUnknown(null); }} leave={leave} />}
    </>
  );
}
