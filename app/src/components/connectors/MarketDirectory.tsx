import { useEffect, useRef, type ReactNode } from "react";
import { useTheme, view } from "../../ui/session";
import { openTemplates } from "../../native/templates";
import { closeDialog, openDialog } from "../../ui/overlay-state";
import symbol from "../../assets/brand/symbol-dark.svg";
import { Artwork, MarketIcon, type Glyph } from "./MarketArt";
import type { Suggestion } from "./AppSearch";
import type { CatalogItem } from "./app-search";

export interface Listing extends Suggestion, CatalogItem {
  action?: string;
  template?: boolean;
}

const glyphs: Record<string, Glyph> = {
  Productivity: "clock-3",
  Communication: "messages-square",
  "Design & media": "palette",
  "Developer tools": "code-xml",
  "Data & analytics": "chart-no-axes-column",
  Sales: "dollar-sign",
  Marketing: "megaphone",
  Finance: "landmark",
  Research: "book-open",
  "Business & operations": "briefcase-business",
};
const order = [
  "gmail",
  "drive",
  "notion",
  "linear",
  "obsidian",
  "tailscale",
  "docs",
  "vercel",
  "sheets",
  "docker",
  "cloudflare",
  "calendar",
  "slack",
  "github",
  "todoist",
  "canva",
];
const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
export function recommended(a: Listing, b: Listing) {
  return rank(a.id) - rank(b.id) || a.label.localeCompare(b.label);
}

export function Navigation({
  category,
  select,
  items,
  categories,
  count,
  search,
  title,
  children,
}: {
  category: string;
  select: (name: string) => void;
  items: Listing[];
  categories: string[];
  children: ReactNode;
  count: number;
  search: ReactNode;
  title: string;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  useEffect(() => {
    const wide = matchMedia("(min-width: 801px)");
    const close = () => drawer.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);
  const row = (name: string, icon: Glyph, n?: number, key = name) => (
    <button
      data-nav={name}
      key={key}
      aria-current={category === key ? "page" : undefined}
      onClick={() => {
        drawer.current?.close();
        select(key);
      }}
    >
      <MarketIcon name={icon} />
      {name}
      <small>{n}</small>
    </button>
  );
  const links = (
    <>
      {row("Marketplace", "compass", undefined, "All")}
      {row("Your apps", "blocks", items.filter(i => i.managed).length, "Connected")}
      {row("Skills", "sparkles", items.filter(i => i.pack || i.id === "obsidian").length)}
      <h2>Categories</h2>
      {row("Bot templates", "bot", count)}
      {categories.map(c => row(c, glyphs[c] ?? "blocks", items.filter(i => i.category === c).length))}
    </>
  );
  return (
    <>
      <aside>
        <div className="brand">
          <img src={symbol} alt="" />
          Skydocked
        </div>
        <nav aria-label="Apps">{links}</nav>
      </aside>
      <dialog
        id="drawer"
        ref={drawer}
        aria-label="Navigation"
        onClick={event => {
          if (event.target === event.currentTarget && event.clientX >= event.currentTarget.getBoundingClientRect().right)
            event.currentTarget.close();
        }}
        onClose={e => e.stopPropagation()}
      >
        <div className="line">
          <b>Apps</b>
          <button id="hide" aria-label="Close navigation" onClick={() => drawer.current?.close()}>
            <MarketIcon name="x" />
          </button>
        </div>
        {links}
      </dialog>
      <main className="apps-results">
        <header>
          <button id="menu" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}>
            <MarketIcon name="menu" />
          </button>
          <h1>{title}</h1>
          {search}
          <button id="theme" aria-label={`Switch to ${next} mode`} onClick={() => view.set({ theme: next })}>
            <MarketIcon name={next === "light" ? "sun" : "moon"} />
          </button>
        </header>
        {children}
      </main>
    </>
  );
}

function Status({ item }: { item: Listing }) {
  const status = item.status ?? (item.managed ? "Connected" : "Available");
  return (
    <span className={status === "Available" ? "available" : "market-status"}>
      {(status === "Connected" || status.endsWith(" on")) && <MarketIcon name="circle-check" />}
      {status}
    </span>
  );
}

export function Featured({ items }: { items: Listing[] }) {
  const featured = ["calendar", "slack", "github"].flatMap(id => items.filter(i => i.id === id).slice(0, 1));
  if (!featured.length) return null;
  return (
    <section id="featured" aria-label="Featured apps">
      <h2>Featured</h2>
      <div className="trio">
        {featured.map(item => (
          <button className="feature" key={item.key} data-app={item.id} onClick={item.open}>
            <span className={`banner ${item.id}`}>
              <Artwork id={item.id} />
              <span className={`logo ${item.id}`}>{item.icon}</span>
            </span>
            <span className="caption">
              <b>{item.label}</b>
              <Status item={item} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function DirectoryRow({ item, templates }: { item: Listing; templates: boolean }) {
  return (
    <button
      className="item"
      data-app={item.template ? undefined : item.id}
      data-template={item.template ? item.id : undefined}
      data-pack={item.pack ? item.id : undefined}
      data-google-service={item.key.startsWith("google:") ? item.id : undefined}
      data-connector={item.key.startsWith("connection:") ? item.hint : undefined}
      data-preset={item.key.startsWith("preset:") ? item.id : undefined}
      aria-haspopup={item.template ? "dialog" : undefined}
      onClick={item.open}
    >
      <span className={`logo ${item.template ? "template" : item.id}`}>{item.icon}</span>
      <span className="copy">
        {item.action && <i className="market-verb">{item.action} </i>}
        <b>{item.label}</b>
        <span>{item.template ? item.description : item.description.replace(/\.$/, "")}</span>
      </span>
      {item.template ? (
        <span className="market-status">
          {templates ? (
            <>
              Preview <MarketIcon name="chevron-down" />
            </>
          ) : (
            "Bot template"
          )}
        </span>
      ) : (
        <Status item={item} />
      )}
    </button>
  );
}

export function Picker({
  name,
  label,
  options,
  value,
  change,
}: {
  name: "filter" | "sort";
  label: string;
  options: string[];
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className="market-picker">
      <MarketIcon name={name === "sort" ? "arrow-down-wide-narrow" : "sliders-horizontal"} />
      <select id={name} aria-label={label} value={value} onChange={e => change(e.target.value)}>
        {options.map(option => (
          <option key={option}>{option}</option>
        ))}
      </select>
      <MarketIcon name="chevron-down" />
    </label>
  );
}

export function previewTemplate(name: string, topic: string, description: string, instructions: string) {
  openDialog({
    label: name,
    className: "dialog-template",
    body: (
      <>
        <h2>{name}</h2>
        <p>Template topic · {topic}</p>
        <p>{description}</p>
        <h3>Instructions</h3>
        <p>{instructions}</p>
        <button
          className="pill is-quiet"
          onClick={() => {
            closeDialog();
            openTemplates();
          }}
        >
          Browse templates online
        </button>
      </>
    ),
  });
}
