import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { isSimulated, troubleOf, type PermissionSettings } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { client as marketplace } from "../connectors/client";
import { client } from "./rules-client";
import { Loading, Tell } from "./setting-parts";
import { Fact, Section, SwitchRow } from "./setting-rows";

const Certificates = lazy(() => import("./cloud-certificates"));

const ROUTE_POLL_MS = 5_000;

type Change = (settings: PermissionSettings) => Partial<PermissionSettings>;

/** The network settings are a part of the permissions, which agentd saves as a whole. */
function useNetwork() {
  const [settings, setSettings] = useState<PermissionSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const latest = useRef<PermissionSettings | null>(null);
  const working = useRef(false);
  const show = (next: PermissionSettings) => {
    latest.current = next;
    setSettings(next);
  };
  const load = async () => {
    try {
      show(await client.getPermissions());
      setTrouble("");
    } catch (error) {
      setTrouble(troubleOf(error));
    }
  };
  useEffect(() => void load(), []);
  const save = async (change: Change) => {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    try {
      // The Permissions page saves the same settings, and an Undo can come after that.
      const now = await client.getPermissions();
      show(await client.setPermissions({ ...now, ...change(now) }));
      return true;
    } catch (error) {
      toast(troubleOf(error));
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  const isRouted = settings?.cloud && settings.routeThroughComputer;
  useEffect(() => {
    if (!isRouted || isSimulated || busy) return;
    let current = true;
    const timer = setInterval(() => {
      void client.getPermissions().then(({ routeActive }) => {
        if (current && latest.current) show({ ...latest.current, routeActive });
      }, () => {});
    }, ROUTE_POLL_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [isRouted, busy]);
  return { settings, busy, trouble, load, save };
}

function useTailscale() {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    void marketplace.overview().then(({ connectors }) => setConnected(connectors.some(({ enabled, server }) =>
      enabled && server.type === "tailnet" && server.accounts.some(({ status }) => status === "connected"),
    )), () => {});
  }, []);
  return connected;
}

/** Shows only to somebody with cloud boxes or Tailscale, so it waits for the answer without a word. */
export function CloudNetwork() {
  const { settings, busy, trouble, load, save } = useNetwork();
  const tailscale = useTailscale();
  if (!settings) {
    return trouble ? (
      <Section title="Network">
        <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void load()}>Try again</button>}>{trouble}</Tell>
      </Section>
    ) : null;
  }
  const { cloud, routeThroughComputer, routeActive, certs } = settings;
  if (!cloud && !tailscale) return null;
  return (
    <>
      <Section title="Network" about={cloud && "For cloud boxes"}>
        {cloud && (
          <>
            <SwitchRow
              label="Route through this computer" note="Browsers and commands in the cloud use this computer’s network" disabled={busy}
              on={routeThroughComputer} onToggle={() => void save((now) => ({ routeThroughComputer: !now.routeThroughComputer }))}
            />
            <Fact label="Active route" value={routeActive ? "Through this computer" : "Direct cloud internet"} />
          </>
        )}
        {tailscale && <Fact label="Tailscale" value="Connected in Apps" />}
      </Section>
      {cloud && (
        <Section title="Trusted cloud certificates">
          <Suspense fallback={<Loading what="certificates" />}>
            <Certificates certs={certs} busy={busy} save={(change) => save((now) => ({ certs: change(now.certs) }))} />
          </Suspense>
        </Section>
      )}
    </>
  );
}
