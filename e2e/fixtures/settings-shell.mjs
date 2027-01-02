/**
 * Runs in the page before the app and answers it like the desktop shell. Everything here is simulated.
 * `home` signs the window in to Skydocked Home. `synced` keeps it local and syncs its settings.
 */
export function settingsShell({ home = false, hyprland = false, cloud = false, synced = false, locked = false } = {}) {
  const callbacks = [];
  const documents = { onboarding_completed: JSON.stringify({ version: 1, value: true }) };
  const ada = { id: "ada", name: "Ada", profile: null, selection: null, instructions: "" };
  const claude = {
    provider: "claude-cli", name: "Claude Code", path: null, version: null, problem: null, signedIn: null, login: null, methods: ["browser"],
    install: { command: "install claude", run: null }, models: [],
  };
  const fact = { category: "preference", subject: null, scope: null, createdAt: "2026-07-01T09:00:00Z", updatedAt: "2026-07-01T09:00:00Z" };
  const answers = {
    home_status: () => home ? { kind: "home", server: "https://skydocked.test", account: { id: "owner", email: "owner@skydocked.test" } } : { kind: "local" },
    home_profile: () => ({ revision: 1, byBot: { ada: "chat" }, botByRoutine: {}, bots: [ada] }),
    home_revision: () => 1,
    home_capabilities: () => ({ deployment: "private", boxes: true, byoBoxes: true, vault: true, editPermissions: true }),
    home_vault: ({ input }) => input.action === "status" ? { initialized: true } : null,
    home_sync_status: () => synced ? { session: "sample", email: "owner@skydocked.test", server: "https://skydocked.test", deviceId: "sample-device" } : null,
    vault_overview: () => ({ locked, entries: [], presets: [] }),
    load_documents: () => documents,
    desktop_status: () => ({
      agentd: { state: "connected", url: "http://127.0.0.1" }, shortcut: { state: "off" }, trayShown: true, notifications: "Sample", openAtLogin: false,
      hyprland: hyprland ? { version: "0.56.0", scales: [1], example: "windowrule = float, class:skydocked" } : null,
    }),
    follow: ({ updates }) => callbacks[updates.id]({ index: 0, message: { kind: "opening", lastSeq: 0 } }),
    chat_reminders: () => ({ items: [] }),
    claim_reminders: () => ({ bots: [] }),
    debug_logging: () => false,
    provider_overview: () => ({ configured: { provider: "fake" }, cli: [claude], accounts: [], agents: [], ...(home && { privateHomeCli: true }) }),
    list_microphones: () => [{ id: "laptop", name: "Built-in Audio" }, { id: "desk", name: "Desk Microphone" }],
    list_memories: () => [{ ...fact, id: 1, text: "Prefers short answers" }],
    trace_memories: () => ({ sources: [], history: [{ ...fact, id: 2, text: "Prefers long answers", replacedBy: 1, replacedAt: fact.updatedAt }] }),
    connector_overview: () => ({ connectors: [] }),
    list_dictionary: () => [],
    list_tool_rules: () => [],
    get_permissions: () => ({ mode: "auto", askFirst: [], neverAsk: [], neverAllow: [], computer: "auto", groups: {}, routeThroughComputer: false, routeActive: false, certs: [], cloud }),
    weekly_usage: () => ({ calls: [] }),
    usage_limits: () => ({ limits: [], model: null, models: [], problem: null }),
    box_overview: () => [],
    discover_box_hosts: () => [],
    box_placement: () => ({ defaultBox: null, assignments: [], privateBoxes: [] }),
    byo_clouds: () => [],
    cloud_view: () => ({ state: "signed_out" }),
  };
  Object.assign(globalThis, {
    isTauri: true,
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label: "main" } },
      transformCallback: (callback) => callbacks.push(callback) - 1,
      unregisterCallback() {},
      invoke: async (command, args) => answers[command]?.(args) ?? null,
    },
  });
}
