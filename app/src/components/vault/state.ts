import { useEffect } from "react";
import { explain, type VaultEntry, type VaultOverview } from "../../core/vault";
import { createStore, useStore } from "../../lib/store";
import { troubleOf } from "../../native/bridge";
import { closeMenus, overlays } from "../../ui/overlay-state";
import { mode } from "../../ui/session";
import { access, homeVault } from "./home";
import { localVault } from "./client";

export const isHome = mode.kind === "home";
export const vault = isHome ? homeVault : localVault;

const POLL_MS = 15_000;

interface Shown {
  readonly overview: VaultOverview | null;
  readonly trouble: string | null;
}
const shown = createStore<Shown>({ overview: null, trouble: null });

/** The menu stands outside the page, so it does not go away with the items. */
function closeVaultMenu() {
  if (overlays.get().menus.some((menu) => menu.className === "vault-menu")) closeMenus();
}

access.subscribe(() => {
  if (!isHome) return;
  if (!access.get().session) closeVaultMenu();
  newest = Promise.resolve();
  shown.set({ overview: null, trouble: null });
});

export const readable = (error: unknown) => explain(troubleOf(error));

let visible = false;
let newest: Promise<unknown> = Promise.resolve();
/**
 * Only the newest answer is shown, so a slow poll cannot undo a change on the page.
 * After a failure the last items stay, because a form between them can hold something that is not saved.
 */
export async function refresh(): Promise<void> {
  if (isHome && !visible) return;
  const asked = vault.overview();
  newest = asked;
  const answer = await asked.then((overview) => ({ overview, trouble: null }), (error: unknown) => ({ overview: shown.get().overview, trouble: readable(error) }));
  if (asked !== newest) return;
  if (answer.overview?.locked) closeVaultMenu();
  shown.set(answer);
}

export const savedEntries = (): readonly VaultEntry[] => shown.get().overview?.entries ?? [];

export async function change<T>(run: Promise<T>): Promise<T> {
  try {
    return await run;
  } finally {
    await refresh();
  }
}

export function useVault(): Shown {
  useEffect(() => {
    visible = true;
    void refresh();
    const polls = window.setInterval(() => void refresh(), POLL_MS);
    return () => {
      visible = false;
      clearInterval(polls);
      if (isHome) {
        newest = Promise.resolve();
        shown.set({ overview: null, trouble: null });
      }
    };
  }, []);
  return useStore(shown, (value) => value);
}
