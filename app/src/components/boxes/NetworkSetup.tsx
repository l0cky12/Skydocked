import type { BoxNetwork } from "../../core/boxes/types";
import { CodeLine, Log } from "../dialogs/setting-parts";

const COMMANDS = [
  { does: "Sign in there with your Skydocked account.", command: "agentctl home login <service address> <email>", label: "Copy the sign-in command" },
  { does: "Allow each host, with its port.", command: "agentctl home network allow 192.168.1.5:8006", label: "Copy the allow command" },
  { does: "Connect, and keep this running.", command: "agentctl home network run", label: "Copy the run command" },
];

const Steps = () => (
  <ol className="s-howto">
    <li>Install Skydocked on that computer.</li>
    {COMMANDS.map(({ does, command, label }) => <li key={command}>{does}<CodeLine text={command} copyLabel={label} /></li>)}
  </ol>
);

/** Only a computer in the network of the owner can open it to Home, so this tells how and cannot do it. */
export function NetworkSetup({ network, hasHosts }: { network: BoxNetwork; hasHosts: boolean }) {
  const isNew = !network.connected && !hasHosts;
  return (
    <div className="s-sub" data-network={network.connected ? "connected" : "offline"}>
      <h3 role="status">{network.connected ? "Home is connected to your network" : hasHosts ? "Home lost the connection to your network" : "Connect Home to your network"}</h3>
      <p className="s-about">{network.connected ? "Home can reach only the hosts that you allowed there. Choose Add host to use one."
        : hasHosts ? <>Check that the computer that runs <code>agentctl home network run</code> is on. Your hosts come back when it connects.</>
        : "Skydocked Home runs in the cloud. To use a host at home, keep one Linux computer on your network on. It decides which hosts Home may reach."}</p>
      {isNew ? <Steps /> : <Log title="Setup steps"><Steps /></Log>}
      <p className="s-about">For Hyper-V, VirtualBox and Docker, add this SSH key to the user that Home signs in as.</p>
      <CodeLine text={network.sshKey} copyLabel="Copy the SSH key" copied="Copied the SSH key" />
    </div>
  );
}
