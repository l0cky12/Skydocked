import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isSimulated } from "../../native/bridge";
import { HOME_TOO_OLD } from "../../native/home-apps";
import { bundledTemplates } from "../../core/templates";
import { MarketIcon } from "./MarketArt";
import { DirectoryRow, Featured, Navigation, Picker, previewTemplate, recommended, type Listing } from "./MarketDirectory";
import { skills, useSkills } from "../../ui/skills";
import type { SkillSummary } from "../../core/skills/types";
import { hasUpdate, isDockerPack, matchesCatalog, matchesPack } from "../../core/skills/packs";
import { useEscapeSteps } from "../dialogs/setting-parts";
import { CatalogStatus, useCatalog } from "../skills/Catalog";
import { SkillsPage, type SkillTarget } from "../skills/SkillsPage";
import { AppSearch, type Suggestion } from "./AppSearch";
import { AppDetailPage, type OpenAppDetail } from "./AppDetail";
import { ConnectorDetail, connectorStatus, OWN_SERVER, Tile } from "./ConnectorDetail";
import { CUSTOM_TITLE, CustomForm } from "./ConnectorForm";
import { openObsidian } from "./ObsidianDetail";
import { openPack, PackMark } from "../skills/PackDetail";
import obsidianLogo from "../../assets/obsidian.svg";
import slackLogo from "../../assets/slack/slack.svg?raw";
import type { Preset } from "../../core/connectors/types";
import { Icon } from "../Icon";
import { AI_ACCESS, GoogleAvailability, GoogleServiceRow, GoogleTile, GoogleTrouble, openGoogleDetail } from "./google/GoogleSection";
import { useGoogle } from "./google/state";
import { openSlack } from "./slack/SlackSection";
import { useSlack } from "./slack/state";
import { workspaceStatus } from "./slack/words";
import { useOverview, usePolling, useTrouble } from "./state";
import { LEGACY_WORKSPACE, titleOf } from "./words";
import { catalogCategories, filterCatalog } from "./app-search";
import "./connectors.css";
import "./marketplace.css";
import "./directory.css";

export interface AppsStart {
  readonly initial: "All" | "Skills";
  readonly skill?: SkillSummary | undefined;
  readonly fromSettings?: boolean;
}

const matchesObsidian = (query: string) =>
  matchesCatalog(query, "Obsidian", "skills for notes", "Markdown", "Bases", "JSON Canvas", "Defuddle", "Knap", "Headless", "CLI");

const presetCategory = (preset?: Preset) => {
  if (preset && "category" in preset && typeof preset.category === "string" && preset.category.trim()) return preset.category;
  return preset?.id === LEGACY_WORKSPACE ? "Productivity" : preset ? "Developer tools" : "Your apps";
};

const appMatches = (query: string, ...words: string[]) => /^apps?$/i.test(query.trim()) || matchesCatalog(query, ...words);

export function ConnectorsPage({ initial, skill, fromSettings = false }: AppsStart) {
  usePolling();
  const overview = useOverview();
  const trouble = useTrouble();
  const google = useGoogle();
  const slack = useSlack();
  const library = useSkills();
  const catalog = useCatalog();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(initial);
  const [focus, setFocus] = useState<SkillTarget | undefined>(skill);
  const [detail, setDetail] = useState<{ label: string; body: ReactNode; isForm?: boolean }>();
  const [filter, setFilter] = useState("All apps");
  const [sort, setSort] = useState("Recommended");
  const [layout, setLayout] = useState("Directory");
  const browse = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const nowhere = useRef<HTMLDivElement>(null);
  useEscapeSteps(detail ? nowhere : browse);
  const select = (value: string, target?: SkillTarget) => {
    setCategory(value);
    setFilter("All apps");
    setSort("Recommended");
    setFocus(target);
    if (target) setQuery("");
  };
  const openAppDetail: OpenAppDetail = (label, body) => {
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDetail({ label, body });
  };
  const back = useCallback(() => setDetail(undefined), []);
  const openCustom = () => {
    origin.current ??= document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDetail({ label: CUSTOM_TITLE, body: <CustomForm back={back} />, isForm: true });
  };

  useEffect(() => {
    void skills.load();
  }, []);
  useEffect(() => {
    const dialog = browse.current?.closest("dialog");
    if (!dialog || detail) return;
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], #drawer")) return;
      event.preventDefault();
      browse.current?.querySelector("input")?.focus();
    };
    dialog.addEventListener("keydown", focusSearch);
    return () => dialog.removeEventListener("keydown", focusSearch);
  }, [detail]);
  useEffect(() => {
    browse.current?.querySelector("main")?.scrollTo(0, 0);
  }, [category, query, filter, sort]);
  useLayoutEffect(() => {
    if (detail || !origin.current) return;
    const previous = origin.current;
    const replacement =
      previous.dataset.app && browse.current?.querySelector<HTMLElement>(`.item[data-app="${CSS.escape(previous.dataset.app)}"]`);
    origin.current = null;
    (browse.current?.contains(previous) ? previous : replacement || browse.current?.querySelector("input"))?.focus({
      preventScroll: true,
    });
  }, [detail]);

  const { presets = [], connectors = [] } = overview ?? {};
  const { services = [], login = null, configured = false } = google.overview ?? {};
  const workspaces = slack.overview?.workspaces ?? [];
  const items: Listing[] = [];

  for (const service of services) {
    const { id, label, description, accounts } = service;
    const managed = accounts.length > 0 || (login?.service === id && login.state === "pending");
    items.push({
      key: `google:${id}`,
      label,
      category: id === "gmail" ? "Communication" : "Productivity",
      managed,
      icon: <GoogleTile id={id} />,
      matches: value => appMatches(value, "Google", label, description, ...accounts.map(({ email }) => email)),
      open: () => openGoogleDetail(id, label, openAppDetail),
      id,
      description,
      action: "View",
      status:
        login?.service === id
          ? login.state === "pending"
            ? "Signing in"
            : "Retry"
          : accounts.some(account => account.problem)
            ? "Reconnect"
            : !(service.configured ?? configured) && !managed
              ? "Unavailable"
              : managed
                ? "Connected"
                : "Available",
    });
  }
  if (slack.overview)
    items.push({
      key: "slack",
      action: "View",
      label: "Slack",
      category: "Communication",
      managed: workspaces.length > 0,
      icon: <i className="app-tile slack-logo" dangerouslySetInnerHTML={{ __html: slackLogo }} />,
      matches: value => appMatches(value, "Slack", ...workspaces.flatMap(({ name, host }) => [name, host])),
      open: () => openSlack(openAppDetail),
      id: "slack",
      description: "Read channels, search conversations and post messages",
      status: workspaceStatus(workspaces),
    });
  for (const connector of connectors) {
    const { name, preset } = connector;
    const definition = presets.find(({ id }) => id === preset);
    const label = titleOf(connector, presets);
    const description = definition?.description ?? "Custom MCP server";
    const icon = <Tile preset={preset} name={name} />;
    const open = () => openAppDetail(label, <ConnectorDetail presetId={preset} name={name} openCustom={openCustom} />);
    items.push({
      key: `connection:${name}`,
      label,
      icon,
      open,
      category: presetCategory(definition),
      managed: true,
      hint: name,
      matches: value => appMatches(value, name, label, definition?.label ?? "", description),
      id: preset ?? "custom",
      description,
      action: "Manage",
      status: connectorStatus(connector),
    });
  }
  for (const preset of presets) {
    const { id, label, description } = preset;
    if (id === LEGACY_WORKSPACE || connectors.some(item => item.preset === id)) continue;
    const icon = <Tile preset={id} />;
    const open = () => openAppDetail(label, <ConnectorDetail presetId={id} openCustom={openCustom} />);
    items.push({
      key: `preset:${id}`,
      label,
      icon,
      open,
      category: presetCategory(preset),
      matches: value => appMatches(value, label, description),
      id,
      description,
      action: "View",
    });
  }
  const obsidian = (
    <i className="app-tile">
      <img src={obsidianLogo} alt="" width="68%" />
    </i>
  );
  const showObsidian = () => openObsidian(openAppDetail);
  items.push({
    key: "obsidian",
    label: "Obsidian",
    category: "Productivity",
    icon: obsidian,
    open: showObsidian,
    managed: !!library.list?.obsidian,
    matches: value => /^apps?$/i.test(value.trim()) || matchesObsidian(value),
    id: "obsidian",
    description: "Work with notes, Bases and Canvas in a local vault",
    action: "View",
  });
  for (const entry of catalog.packs) {
    const { pack, download, repository } = entry;
    const icon = <PackMark entry={entry} />;
    const open = () => openPack(entry, openAppDetail, back);
    const action = hasUpdate(entry) ? "Review update" : download ? "Manage" : isDockerPack(entry) ? "View" : "Connect";
    items.push({
      key: `pack:${repository}/${pack.id}`,
      label: pack.name,
      category: pack.category || "Skills",
      pack: true,
      icon,
      open,
      hint: repository,
      managed: !!download,
      matches: value => matchesPack(value, entry),
      id: pack.id,
      description: pack.description,
      action,
      ...(hasUpdate(entry)
        ? { status: "Review update" }
        : download && isDockerPack(entry)
          ? { status: `${download.skills.length} of ${download.pack.skills.length} on` }
          : {}),
    });
  }
  for (const item of library.list?.skills ?? []) {
    if (item.pack || item.provider === "Obsidian") continue;
    const icon = (
      <i className="app-tile">
        <Icon name="page" />
      </i>
    );
    const open = () => select("Skills", item);
    items.push({
      key: `skill:${item.slug}`,
      label: item.name,
      category: "Skills",
      icon,
      open,
      hint: item.provider ?? "Skill",
      matches: value => matchesCatalog(value, item.name, item.slug, item.description),
      id: "skill",
      description: item.description,
      action: "Open",
      status: "Skill",
    });
  }
  const custom: Suggestion = {
    key: "custom",
    label: "Add a custom app",
    icon: <Tile preset={null} />,
    open: openCustom,
  };
  const all = category === "All";
  const searched = !!query.trim();
  const connected = category === "Connected";
  const personal = category === "Skills";
  const templates = category === "Bot templates";
  const sources = isSimulated ? catalog.templates : [...bundledTemplates, ...catalog.templates];
  const visible = filterCatalog(items.sort(recommended), category, query, filter);
  if (templates || (all && searched && filter === "All apps")) {
    for (const { id, name, category: topic, description, instructions, repository } of sources) {
      const match = (q: string) => matchesCatalog(q, "Bot templates", topic, name, description, instructions);
      if (!match(query)) continue;
      visible.push({
        key: `template:${repository}/${id}`,
        id,
        label: name,
        category: topic,
        description,
        template: true,
        hint: "Bot template",
        matches: match,
        icon: <MarketIcon name={topic === "Developer tools" ? "code-xml" : "book-open"} />,
        open: () => previewTemplate(name, topic, description, instructions),
      });
    }
  }
  if (sort !== "Recommended") visible.sort((a, b) => a.label.localeCompare(b.label) * (sort === "Name A–Z" ? 1 : -1));
  else if (searched) {
    const score = (item: Listing) =>
      item.label.toLowerCase() === query.trim().toLowerCase()
        ? 2
        : item.label.toLowerCase().includes(query.trim().toLowerCase())
          ? 1
          : 0;
    visible.sort((a, b) => score(b) - score(a));
  }
  const pending = !detail && login?.state === "pending" && services.find(s => s.id === login.service && !s.accounts.length);
  const categories = catalogCategories(items).filter(name => name !== "Your apps");
  const homeTooOld = [trouble, google.trouble, slack.trouble, library.trouble].includes(HOME_TOO_OLD);
  const showCustom =
    all && !homeTooOld && !overview?.viaHome && (!searched || appMatches(query, custom.label, OWN_SERVER.label, OWN_SERVER.note));
  const showsGoogle = visible.some(item => item.key.startsWith("google:"));
  const hasSkills = personal && (!searched || items.some(item => item.id === "skill" && item.matches(query)) ||
    library.list?.broken.some(({ folder, problem }) => matchesCatalog(query, folder, problem)));
  const hasResults = visible.length > 0 || showCustom || hasSkills;
  const hasLoaded = overview && google.overview && slack.overview && !library.loading && !catalog.loading;
  const suggestions = searched ? [...visible, ...(showCustom ? [custom] : [])] : [];

  const name = all ? "Marketplace" : connected ? "Your apps" : category;
  const reset = () => {
    select("All");
    setQuery("");
  };
  return (
    <div className="apps-market">
      <div id="frame" className={layout === "Cards" ? "apps-browse grid" : "apps-browse"} ref={browse} inert={!!detail}>
        <Navigation
          category={category}
          select={select}
          categories={categories}
          items={items}
          count={sources.length}
          title={all && !searched ? "Apps" : name}
          search={
            <AppSearch
              placeholder={`Search ${name.toLowerCase()}`}
              query={query}
              setQuery={value => {
                setFocus(undefined);
                setQuery(value);
              }}
              items={suggestions}
            />
          }
        >
          {all && !searched && filter === "All apps" && sort === "Recommended" && <Featured items={items} />}
          {!personal && <div id="tools">
            <div id="total">
              <h2>{searched ? "Results" : templates ? "Templates" : connected ? "Connected" : filter}</h2>
              <span aria-live="polite">{visible.length}</span>
            </div>
            <div className="controls">
              {!templates && !connected && (
                <Picker
                  name="filter"
                  label="Connection status"
                  options={["All apps", "Connected", "Available"]}
                  value={filter}
                  change={setFilter}
                />
              )}
              <Picker
                name="sort"
                label="Sort results"
                options={["Recommended", "Name A–Z", "Name Z–A"]}
                value={sort}
                change={setSort}
              />
              <div className="layout-toggle">
                {["Directory", "Cards"].map(value => (
                  <button
                    key={value}
                    aria-label={value}
                    aria-pressed={value === layout}
                    data-layout={value}
                    title={value}
                    onClick={() => setLayout(value)}
                  >
                    <MarketIcon name={value === "Cards" ? "layout-grid" : "list"} />
                  </button>
                ))}
              </div>
            </div>
          </div>}
          {homeTooOld && (
            <p className="connector-trouble" role="alert">
              {HOME_TOO_OLD}
            </p>
          )}
          {trouble && trouble !== HOME_TOO_OLD && (
            <p className="connector-trouble" role="alert">
              {trouble}
            </p>
          )}
          {google.trouble && google.trouble !== HOME_TOO_OLD && <GoogleTrouble trouble={google.trouble} />}
          {google.overview && showsGoogle && <GoogleAvailability overview={google.overview} />}
          {pending && (
            <GoogleServiceRow
              service={pending}
              login={login}
              configured={pending.configured ?? configured}
              openDetail={openAppDetail}
            />
          )}
          {slack.trouble && slack.trouble !== HOME_TOO_OLD && (
            <p className="connector-trouble" role="alert">
              {slack.trouble}
            </p>
          )}
          {library.trouble && library.trouble !== HOME_TOO_OLD && (
            <p className="connector-trouble" role="alert">
              {library.trouble}
            </p>
          )}

          <section id="results" aria-label={templates ? "Bot templates" : searched ? "Search results" : "Apps"}>
            {visible.filter(item => !personal || !item.pack).map(item => (
              <DirectoryRow key={item.key} item={item} templates={templates} />
            ))}
            {!hasResults && hasLoaded && (
              <div className="empty" role="status">
                <MarketIcon name="inbox" />
                <h2>{templates ? "No matching templates" : connected && !searched ? "No connected apps" : "No matches"}</h2>
                {searched && (!all || filter !== "All apps") ? (
                  <button id="broaden" onClick={() => select("All")}>
                    Search marketplace
                  </button>
                ) : (
                  <button onClick={reset}>Browse all apps</button>
                )}
                {templates && searched && <button onClick={() => setQuery("")}>Clear search</button>}
              </div>
            )}
          </section>
          {!hasResults && !hasLoaded && !trouble && !google.trouble && !slack.trouble && <p role="status">Loading apps…</p>}
          {configured && showsGoogle && !detail && <p className="google-share-note">{AI_ACCESS}</p>}
          {(all || templates) && <CatalogStatus />}
          {personal && <SkillsPage query={query.trim()} skill={focus} page={browse} fromSettings={fromSettings} />}
          {showCustom && (
            <div className="apps-custom">
              <button className="pill is-quiet" onClick={custom.open}>
                {custom.label}
              </button>
            </div>
          )}
          {isSimulated && <small className="apps-demo">Simulated. Nothing connects here, and the keys you type are dropped.</small>}
        </Navigation>
      </div>
      {detail && (
        <div
          className="market-shade"
          onClick={e => {
            if (e.target === e.currentTarget) back();
          }}
        >
          <AppDetailPage {...detail} back={back} />
        </div>
      )}
    </div>
  );
}
