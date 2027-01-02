import { useRef, useState } from "react";
import { troubleOf } from "../../native/bridge";
import type { BrokenSkill } from "../../core/skills/types";
import { Tell } from "../dialogs/setting-parts";

interface Part {
  readonly name: string;
  readonly text: string;
}
type Shown =
  | { readonly kind: "loading"; readonly id: string }
  | { readonly kind: "text"; readonly id: string; readonly parts: readonly Part[] }
  | { readonly kind: "trouble"; readonly id: string; readonly message: string };

/** The one skill whose text is open. A late answer never replaces a newer choice. */
export function useReading() {
  const [shown, setShown] = useState<Shown | null>(null);
  const latest = useRef(0);
  const hide = () => {
    latest.current++;
    setShown(null);
  };
  const read = (id: string, load: () => Promise<readonly Part[]>) => {
    const request = ++latest.current;
    const answer = (next: Shown) => request === latest.current && setShown(next);
    setShown({ kind: "loading", id });
    void load().then(
      (parts) => answer({ kind: "text", id, parts }),
      (error: unknown) => answer({ kind: "trouble", id, message: troubleOf(error) }),
    );
  };
  return { shown, read, hide };
}

export function SkillText({ shown }: { shown: Shown }) {
  if (shown.kind === "loading") return <p className="s-none" role="status">Loading skill…</p>;
  if (shown.kind === "trouble") return <Tell kind="bad">{shown.message}</Tell>;
  return shown.parts.map(({ name, text }) => (
    <div className="skill-text" key={name}>
      {shown.parts.length > 1 && <small>{name}</small>}
      <pre className="s-code" role="region" tabIndex={0} aria-label={shown.parts.length > 1 ? name : "Skill instructions"}>{text}</pre>
    </div>
  ));
}

/** For when the button that had the focus is gone. */
export const focusItem = (id: string) => setTimeout(() => {
  if (document.activeElement !== document.body) return;
  const head = document.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"] .s-item-head`);
  head?.focus({ preventScroll: true });
  head?.scrollIntoView({ block: "nearest" });
});

export function Problems({ broken }: { broken: readonly BrokenSkill[] }) {
  if (broken.length === 0) return null;
  return (
    <Tell kind="warn">
      {broken.length === 1 ? "1 skill" : `${broken.length} skills`} cannot be used:
      {broken.map(({ folder, problem }) => <span className="skill-problem" key={folder}><code>{folder}</code> {problem}</span>)}
    </Tell>
  );
}
