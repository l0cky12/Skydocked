import { useState } from "react";
import type { Bot } from "../../core/types";
import { toast } from "../../ui/overlay-state";
import { textIn } from "../dialogs/form";
import { BigChoices, Tell } from "../dialogs/setting-parts";
import { Fact, PickButton, PickRow, Row } from "../dialogs/setting-rows";
import { Confirm, FieldTrouble, Form, Labelled, NameField, Stage } from "./forms";
import { freeName, isLocal, platformOf, runsAs, type ComputerRequest, type Directory } from "./placement";
import type { Below } from "./places";
import { change } from "./state";
import { canCreate } from "./words";

/** Bots have free names and computers do not. */
function nameFor(data: Directory, bot: Bot | undefined): string {
  const plain = (bot?.name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28).replace(/^-|-$/g, "");
  return freeName(plain || "workspace", data.hosts.flatMap(({ boxes }) => boxes.map((box) => box.name)));
}

function ReviewComputer({ data, request, back, leave }: { data: Directory; request: ComputerRequest; back: () => void; leave: () => void }) {
  const { name, host, bot, isPrivate } = request;
  const { image, template, storage, network, bridge } = host.settings ?? {};
  const place = data.placeOf(host.name);
  const docker = platformOf(host) === "docker";
  // Creating the computer takes its name, so a request that runs must not turn into this question.
  const [isCreating, setCreating] = useState(false);
  if (!isCreating && !data.canProvision(request)) {
    return (
      <Stage key="changed" title="Computer settings changed" about="The host, computer name or Bot is no longer available as selected. Review your choices before you create this computer.">
        <Confirm back={leave} backLabel="Cancel" confirm="Review choices" act={back} />
      </Stage>
    );
  }
  const create = async () => {
    setCreating(true);
    try {
      await change((boxes) => boxes.provision(host.name, name, bot?.id ?? null, isPrivate));
    } catch (error) {
      setCreating(false);
      throw error;
    }
    toast(`Setup of ${name} started${bot ? `. ${bot.name} can use it once setup finishes.` : ""}`);
  };
  const facts = [["Image", image], ["Template", template], ["Storage", storage], ["Network", network], ["Bridge", bridge]] as const;
  return (
    <Stage title="Review computer" about={`Skydocked creates one ${docker ? "container" : "virtual machine"} on ${place}.`}>
      <Fact label="Name" value={name} />
      <Fact label="Host" value={place} />
      <Fact label="Access" value={isPrivate ? "Private" : "Shared"} />
      <Fact label="Bot" value={bot?.name ?? "Assign later"} />
      {facts.map(([label, value]) => value && <Fact key={label} label={label} value={value} />)}
      <p className="s-about">
        {docker ? "This container shares the Docker host kernel. " : "A new virtual machine takes a few minutes to set up. "}
        {docker && host.status.state === "ready" && !host.status.hasImage && "Docker downloads the desktop image first, so this can take a few minutes. "}
        {bot && `${bot.name} keeps its conversations. Its files and browser sign-ins stay where they are now. `}
        {isLocal(host) && !data.network ? `${data.inHome ? "The Home server" : "This PC"} must stay on.` : "The host must stay on."}
      </p>
      <Confirm back={back} confirm={docker ? "Create container" : "Create VM"} busyLabel="Creating…" disabled={isPrivate && !bot} act={create} done={leave} />
    </Stage>
  );
}

type Access = "shared" | "private";

export function NewComputer({ data, open, leave, first }: Below & { first?: string | undefined }) {
  const hosts = data.hosts.filter(canCreate);
  const [hostName, setHost] = useState("");
  const [access, setAccess] = useState<Access>(first === undefined ? "shared" : "private");
  const [id, setBot] = useState(first ?? "");
  const [request, setRequest] = useState<ComputerRequest | null>(null);
  const [name] = useState(() => nameFor(data, data.bots.find((bot) => bot.id === first)));
  const isPrivate = access === "private";
  const host = hosts.find((each) => each.name === hostName) ?? hosts[0];
  const bots = data.bots.filter((bot) => !isPrivate || !data.reserved(bot.id));
  const reserved = isPrivate && id ? data.reserved(id) : undefined;
  // The Bot that was chosen never turns into another one.
  const bot = bots.find((each) => each.id === id) ?? (isPrivate && !id ? bots[0] : undefined);
  const addHost = <button type="button" className="pill" data-way="host" onClick={() => open({ kind: "host" })}>Add host</button>;
  if (!host && !request) return <Tell side={addHost}>None of your hosts can create a computer now. Add a host, or check the ones you have.</Tell>;
  const prepare = (form: FormData) => {
    if (!host) throw new Error("Choose an available host.");
    const value = textIn(form, "name").trim();
    if (host.boxes.some((box) => box.name === value)) throw new FieldTrouble("name", "This host already has a computer with that name.");
    setRequest({ host, name: value, bot: bot && { id: bot.id, name: bot.name }, isPrivate });
  };
  return (
    <>
      <Form title="Create computer" hideTitle hidden={request !== null} confirm="Review computer" disabled={!host || (isPrivate && !bot)} submit={prepare} onCancel={leave}>
        <p className="s-about">Skydocked creates a virtual computer on one of your hosts and sets up its desktop.</p>
        <Row label="Use a machine that you already have" note="Add an old laptop or a server as a host first">{addHost}</Row>
        <div className="s-two">
          <NameField placeholder="workspace" defaultValue={name} />
          {host && <Labelled label="Host"><PickButton label="Host" name="host" value={host.name} onPick={setHost} choices={hosts.map((each) => ({ value: each.name, label: data.placeOf(each.name) }))} /></Labelled>}
        </div>
        {host && <Labelled label="Run as"><span className="fact">{runsAs(host)}</span></Labelled>}
        <BigChoices<Access> label="Access" name="access" value={access} onPick={setAccess} choices={[
          { value: "shared", label: "Shared computer", note: "Bots share files and installed software. Each has its own screen and browser sign-ins." },
          { value: "private", label: "Private computer", note: "One Bot works here. No other Bot can reach its files." },
        ]} />
        {reserved && (
          <Tell kind="warn" side={<button type="button" className="pill" data-action="review-reservation" onClick={leave}>View computers</button>}>
            {data.bots.find((each) => each.id === id)?.name ?? "This Bot"} already has a private computer, named {reserved.box}.
          </Tell>
        )}
        {isPrivate && bots.length === 0 ? <Row label="Bot" note="Every Bot already has a private computer." /> : (
          <PickRow label="Bot" name="bot" value={bot?.id ?? ""} onPick={setBot}
            choices={[...(isPrivate ? bot ? [] : [{ value: "", label: "Choose a Bot" }] : [{ value: "", label: "Choose later" }]), ...bots.map((each) => ({ value: each.id, label: each.name }))]} />
        )}
      </Form>
      {request && <ReviewComputer data={data} request={request} back={() => setRequest(null)} leave={leave} />}
    </>
  );
}
