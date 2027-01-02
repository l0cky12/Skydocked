import { mode } from "../../ui/session";
import { Tell } from "./setting-parts";

/** Stands in for a part of a page that did not load. */
export const LoadTrouble = ({ what, reason, onRetry }: { what: string; reason?: string; onRetry: () => void }) => (
  <Tell kind="bad" side={<button type="button" className="pill" onClick={onRetry}>Try again</button>}>
    Skydocked could not load {what}. {reason && `${reason} `}Your settings are safe. Check your connection{mode.kind === "home" && " and that your Home server is up to date"}, then try again.
  </Tell>
);
