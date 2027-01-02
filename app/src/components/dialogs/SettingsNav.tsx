import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { calm } from "../../lib/calm";
import type { IconName } from "../../lib/icon-paths";
import { useMedia, watchMedia } from "../../ui/session";
import { openSkillsFromSettings } from "./apps";
import { Icon } from "../Icon";
import { Notch } from "../sidebar/Notch";
import type { SettingsPage } from "./settings";
import { openShare } from "./share";

const lowWindow = watchMedia("(max-height: 739px)");

/** How far below the top of the page a section starts to count as the one you read. */
const READING_EDGE = 120;
/** A section that somebody chose stays marked while the page scrolls to it. */
const HOLD_MS = 400;

const titleOf = (part: HTMLElement) => part.dataset.part ?? "";
const partsIn = (page: HTMLElement) => [...page.querySelectorAll<HTMLElement>("section[data-part]")];

function readingIn(page: HTMLElement) {
  const parts = partsIn(page);
  const isAtEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 4;
  if (isAtEnd) return parts.at(-1);
  const edge = page.getBoundingClientRect().top + READING_EDGE;
  return parts.filter((part) => part.getBoundingClientRect().top <= edge).at(-1) ?? parts[0];
}

const isSame = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((text, index) => text === b[index]);

/** The sections of the open page, and the one that you read or work in. */
function useParts(page: RefObject<HTMLElement | null>) {
  const [titles, setTitles] = useState<readonly string[]>([]);
  const [reading, setReading] = useState<string>();
  const held = useRef(0);
  useLayoutEffect(() => {
    const follow = () => {
      const root = page.current;
      if (!root || performance.now() - held.current < HOLD_MS) return;
      const part = readingIn(root);
      setReading(part && titleOf(part));
    };
    /* Runs before the browser paints, so the pages below never jump. */
    const collect = () => flushSync(() => {
      const next = page.current ? partsIn(page.current).map(titleOf) : [];
      setTitles((now) => (isSame(now, next) ? now : next));
      follow();
    });
    /* The section with the focus is the one you work in, also when another one is at the top. */
    const work = ({ target }: FocusEvent) => {
      const part = target instanceof Element ? target.closest<HTMLElement>("section[data-part]") : null;
      if (part) hold(titleOf(part));
    };
    const observer = new MutationObserver(collect);
    const listening = new AbortController();
    /* The page stands after this list, so its ref is set only when all layout effects have run. */
    queueMicrotask(() => {
      const root = page.current;
      if (!root || listening.signal.aborted) return;
      observer.observe(root, { childList: true, subtree: true });
      root.addEventListener("scroll", follow, { passive: true, signal: listening.signal });
      root.addEventListener("focusin", work, { signal: listening.signal });
      collect();
    });
    return () => {
      observer.disconnect();
      listening.abort();
    };
  }, [page]);
  const hold = (title: string) => {
    held.current = performance.now();
    setReading(title);
  };
  const show = (title: string) => {
    const part = page.current && partsIn(page.current).find((each) => titleOf(each) === title);
    if (!part) return;
    part.scrollIntoView({ block: "start", behavior: calm() ? "instant" : "smooth" });
    part.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
    hold(title);
  };
  return { titles, reading, show };
}

interface NavProps {
  readonly groups: readonly (readonly { readonly id: SettingsPage; readonly label: string; readonly icon: IconName }[])[];
  readonly shown: SettingsPage;
  readonly page: RefObject<HTMLElement | null>;
  readonly onGo: (page: SettingsPage) => void;
}

const Foot = () => (
  <div className="settings-foot">
    <button type="button" className="settings-row" data-action="skills" onClick={openSkillsFromSettings}>
      <Icon name="star" size={20} />
      <span>Skills</span>
      <small>In Apps</small>
    </button>
    <button type="button" className="settings-row settings-invite" data-action="share" onClick={openShare}>
      <Icon name="people" size={20} />
      <span>Invite teammates</span>
    </button>
  </div>
);

/** The pages of Settings. The open one opens into the page, like the chosen Bot in the sidebar, and lists its sections. */
export function SettingsNav({ groups, shown, page, onGo }: NavProps) {
  const nav = useRef<HTMLElement>(null);
  const { titles, reading, show } = useParts(page);
  const isLow = useMedia(lowWindow);
  const [more, setMore] = useState(false);
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [shown]);
  useEffect(() => {
    const list = nav.current;
    if (!list) return;
    const check = () => setMore(list.scrollTop + list.clientHeight < list.scrollHeight - 2);
    const observer = new ResizeObserver(check);
    observer.observe(list);
    list.addEventListener("scroll", check, { passive: true });
    check();
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", check);
    };
  }, [titles, isLow]);
  return (
    <>
      <nav className="settings-nav" aria-label="Settings" data-more={more || undefined} ref={nav}>
        {groups.map((pages) => (
          <div className="settings-group-of-pages" key={pages[0]?.id}>
            {pages.map(({ id, label, icon }) => {
              const isShown = id === shown;
              return (
                <div key={id}>
                  <button type="button" className="settings-row" data-page={id} aria-current={isShown ? "page" : "false"} onClick={() => onGo(id)}>
                    {isShown && <Notch />}
                    <Icon name={icon} size={20} />
                    <span>{label}</span>
                  </button>
                  {isShown && titles.length > 1 && (
                    <div className="settings-parts">
                      {titles.map((title) => (
                        <button key={title} type="button" aria-current={title === reading ? "location" : undefined} onClick={() => show(title)}>{title}</button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {isLow && <Foot />}
      </nav>
      {!isLow && <Foot />}
    </>
  );
}
