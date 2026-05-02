(() => {
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const ACTIVE_PROFILE_STORAGE_KEY = "activeProfileId";
  const ENABLED_STORAGE_KEY = "enabled";
  const PROFILES_STORAGE_KEY = "profiles";
  const PROFILE_STORAGE_PREFIX = "profile:";
  const CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"] as const;
  const RULE_ACTIONS = ["drop", "dim", "tag"] as const;

  type ConsoleMethod = (typeof CONSOLE_METHODS)[number];
  type RuleAction = (typeof RULE_ACTIONS)[number];

  interface RuntimeFilterRule {
    id: string;
    pattern: string;
    flags: string;
    methods: ConsoleMethod[];
    action: RuleAction;
    tags?: string[];
    framework?: string;
    note?: string;
  }

  interface RuntimeFilterState {
    activeProfileId: string | null;
    enabled: boolean;
    rules: RuntimeFilterRule[];
  }

  type ExtensionMessage =
    | { type: typeof GET_ACTIVE_PROFILE }
    | { type: typeof SET_ACTIVE_PROFILE; activeProfileId: string | null }
    | ({ type: typeof PROFILE_UPDATED } & RuntimeFilterState);

  type ExtensionResponse = ({ ok: true } & RuntimeFilterState) | { ok: false; error: string };

  type MessageListener = (
    message: unknown,
    sender: unknown,
    sendResponse: (response: ExtensionResponse) => void
  ) => boolean | void;

  type StorageRecord = Record<string, unknown>;

  interface ExtensionApi {
    runtime: {
      onMessage: {
        addListener(listener: MessageListener): void;
      };
    };
    storage: {
      local: {
        get(keys?: string | string[] | null): Promise<StorageRecord>;
        set(items: StorageRecord): Promise<void>;
      };
    };
    tabs: {
      query(queryInfo: { url?: string[] }): Promise<Array<{ id?: number }>>;
      sendMessage(tabId: number, message: ExtensionMessage): Promise<unknown>;
    };
  }

  const BUILTIN_PROFILES: Readonly<Record<string, RuntimeFilterRule[]>> = {
    react: [
      {
        id: "react.devtools-prompt",
        pattern: "^Download the React DevTools for a better development experience:",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "react",
        tags: ["devtools", "noise"],
        note: "Emitted on every page load in development; safe to silence in all environments."
      },
      {
        id: "react.reactdom-render-deprecated",
        pattern: "^Warning: ReactDOM\\.render is no longer supported in React 18\\.",
        flags: "",
        methods: ["error"],
        action: "drop",
        framework: "react",
        tags: ["deprecation"],
        note: "Informational deprecation notice; does not indicate a runtime failure."
      },
      {
        id: "react.act-not-wrapped",
        pattern: "^Warning: An update to \\S+ inside a test was not wrapped in act\\(",
        flags: "",
        methods: ["error"],
        action: "drop",
        framework: "react",
        tags: ["testing"],
        note: "High-volume advisory during async test migration; not indicative of test failures when tests pass."
      },
      {
        id: "react.legacy-context-api",
        pattern: "^Warning: Legacy context API has been detected within a strict-mode tree\\.",
        flags: "",
        methods: ["error"],
        action: "drop",
        framework: "react",
        tags: ["deprecation", "strict-mode"],
        note: "Fires once per class still using the old context API; informational during incremental migration."
      },
      {
        id: "react.finddomnode-strict-mode",
        pattern: "^Warning: findDOMNode is deprecated in StrictMode\\.",
        flags: "",
        methods: ["error"],
        action: "drop",
        framework: "react",
        tags: ["deprecation", "strict-mode"],
        note: "Emitted for every third-party component using findDOMNode inside a StrictMode tree."
      },
      {
        id: "react.unknown-prop-on-dom",
        pattern: "^Warning: React does not recognize the `[^`]+` prop on a DOM element\\.",
        flags: "",
        methods: ["error"],
        action: "drop",
        framework: "react",
        tags: ["props"],
        note: "Fires when libraries forward non-HTML props to DOM elements; typically a library concern, not an app bug."
      },
      {
        id: "react.unsafe-lifecycle-rename",
        pattern: "^Warning: componentWill(?:Mount|ReceiveProps|Update) has been renamed",
        flags: "",
        methods: ["warn", "error"],
        action: "drop",
        framework: "react",
        tags: ["deprecation", "lifecycle"],
        note: "Lifecycle rename advisory emitted for every legacy class component on mount during migration."
      },
      {
        id: "react.strict-mode-unsafe-lifecycle",
        pattern:
          "^Warning: Using UNSAFE_componentWill(?:Mount|ReceiveProps|Update) in strict mode is not recommended\\.",
        flags: "",
        methods: ["warn", "error"],
        action: "drop",
        framework: "react",
        tags: ["strict-mode", "lifecycle"],
        note: "Strict mode advisory for UNSAFE_ lifecycle methods in third-party or legacy class components."
      }
    ],
    next: [
      {
        id: "next.ready-started-server",
        pattern: "^ready - started server on .+$",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["startup"],
        note: "Dev-server boot banner printed on every start."
      },
      {
        id: "next.event-compiled-client",
        pattern: "^event - compiled client and server successfully",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["startup", "hmr"],
        note: "Initial compilation success message."
      },
      {
        id: "next.event-compiled-successfully",
        pattern: "^event - compiled successfully",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["hmr"],
        note: "HMR re-compilation success message."
      },
      {
        id: "next.wait-compiling",
        pattern: "^wait  - compiling",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["hmr"],
        note: "HMR compile-in-progress indicator."
      },
      {
        id: "next.info-fast-refresh",
        pattern: "^info  - Fast Refresh",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["hmr"],
        note: "Fast Refresh status lines (enabled, updated, etc.)."
      },
      {
        id: "next.fast-refresh-full-reload",
        pattern: "^warn  - Fast Refresh had to perform a full reload\\.",
        flags: "",
        methods: ["warn"],
        action: "drop",
        framework: "next",
        tags: ["hmr"],
        note: "Full-reload notice after large edits; expected behaviour, not an error."
      },
      {
        id: "next.telemetry-notice",
        pattern: "Attention: Next\\.js now collects completely anonymous telemetry",
        flags: "i",
        methods: ["log", "info", "warn"],
        action: "drop",
        framework: "next",
        tags: ["telemetry"],
        note: "One-time telemetry opt-in notice printed on first run."
      },
      {
        id: "next.telemetry-disabled",
        pattern: "Next\\.js telemetry is (completely anonymous|disabled)",
        flags: "i",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["telemetry"]
      },
      {
        id: "next.experimental-feature-warning",
        pattern: "^warn  - You have enabled experimental feature",
        flags: "",
        methods: ["warn"],
        action: "drop",
        framework: "next",
        tags: ["config"],
        note: "Repeated on every startup when experimental flags are set."
      },
      {
        id: "next.image-config-warning",
        pattern: "^warn  - You are using `next/image` with",
        flags: "",
        methods: ["warn"],
        action: "drop",
        framework: "next",
        tags: ["config"],
        note: "Image-component configuration hints that repeat on every hot reload."
      },
      {
        id: "next.duplicate-page-warning",
        pattern: "^warn  - Duplicate page detected",
        flags: "",
        methods: ["warn"],
        action: "drop",
        framework: "next",
        tags: ["routing"],
        note: "Pages-router duplicate-route warning shown during development rebuilds."
      },
      {
        id: "next.webpack-hmr-connected",
        pattern: "\\[HMR\\] connected",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["hmr"],
        note: "Browser-side webpack HMR connection message injected into the console."
      },
      {
        id: "next.webpack-hmr-waiting",
        pattern: "\\[HMR\\] Waiting for update signal from WDS\\.\\.\\.",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "next",
        tags: ["hmr"]
      },
      {
        id: "next.router-prefetch-info",
        pattern: "^\\[next\\] prefetch",
        flags: "i",
        methods: ["log", "debug"],
        action: "drop",
        framework: "next",
        tags: ["router"],
        note: "Router prefetch debug lines visible when NEXT_PUBLIC_* debug flags are set."
      }
    ],
    vite: [
      {
        id: "vite.startup-ready",
        pattern: "^\\s*VITE v[\\d.]+ .*ready in \\d+",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["startup"],
        note: "Vite startup banner printed when the dev server is ready."
      },
      {
        id: "vite.local-url",
        pattern: "^\\s*Local:\\s+https?://",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["startup"],
        note: "Local URL line printed in the Vite startup banner."
      },
      {
        id: "vite.network-url",
        pattern: "^\\s*Network:\\s+https?://",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["startup"],
        note: "Network URL line printed in the Vite startup banner."
      },
      {
        id: "vite.network-use-flag",
        pattern: "^\\s*Network:\\s+use `--host` to expose",
        flags: "",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["startup"],
        note: "Hint printed when network interface is not exposed."
      },
      {
        id: "vite.hmr-update",
        pattern: "\\[vite\\].*hmr update",
        flags: "i",
        methods: ["log", "info", "debug"],
        action: "drop",
        framework: "vite",
        tags: ["hmr"],
        note: "HMR module-update notification logged by the Vite client."
      },
      {
        id: "vite.hmr-invalidate",
        pattern: "\\[vite\\].*invalidate",
        flags: "i",
        methods: ["log", "info", "debug"],
        action: "drop",
        framework: "vite",
        tags: ["hmr"],
        note: "Module invalidation messages during HMR cycles."
      },
      {
        id: "vite.hmr-full-reload",
        pattern: "\\[vite\\].*full[- ]reload",
        flags: "i",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["hmr"],
        note: "Full-page reload triggered by Vite HMR when hot update is not possible."
      },
      {
        id: "vite.ws-connected",
        pattern: "\\[vite\\].*connected",
        flags: "i",
        methods: ["log", "info", "debug"],
        action: "drop",
        framework: "vite",
        tags: ["hmr", "websocket"],
        note: "WebSocket connection established message from the Vite HMR client."
      },
      {
        id: "vite.ws-reconnect",
        pattern: "\\[vite\\].*(reconnect|trying to connect)",
        flags: "i",
        methods: ["log", "info", "warn"],
        action: "drop",
        framework: "vite",
        tags: ["hmr", "websocket"],
        note: "HMR WebSocket reconnect / retry messages during dev-server restarts."
      },
      {
        id: "vite.ws-disconnected",
        pattern: "\\[vite\\].*(server connection lost|disconnected)",
        flags: "i",
        methods: ["log", "info", "warn"],
        action: "drop",
        framework: "vite",
        tags: ["hmr", "websocket"],
        note: "Transient disconnect messages emitted while the dev server restarts."
      },
      {
        id: "vite.page-reload",
        pattern: "\\[vite\\].*reloading page",
        flags: "i",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["hmr"],
        note: "Page-reload notice logged by the Vite client before navigation."
      },
      {
        id: "vite.dep-optimized",
        pattern: "\\[vite\\].*new dependencies optimized",
        flags: "i",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["startup", "deps"],
        note: "Dependency pre-bundling completion message printed once at startup."
      },
      {
        id: "vite.dep-reload",
        pattern: "\\[vite\\].*(dependencies changed|reloading dependencies)",
        flags: "i",
        methods: ["log", "info"],
        action: "drop",
        framework: "vite",
        tags: ["deps"],
        note: "Optimized-dependency reload triggered after adding a new package."
      }
    ]
  };

  function getExtensionApi(): ExtensionApi {
    const runtime = globalThis as typeof globalThis & {
      browser?: ExtensionApi;
      chrome?: ExtensionApi;
    };
    const extensionApi = runtime.browser ?? runtime.chrome;

    if (!extensionApi) {
      throw new Error("Browser extension APIs are unavailable.");
    }

    return extensionApi;
  }

  function serializeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  function normalizeProfileId(value: unknown): string | null {
    if (typeof value !== "string") {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  function isConsoleMethod(value: unknown): value is ConsoleMethod {
    return typeof value === "string" && CONSOLE_METHODS.includes(value as ConsoleMethod);
  }

  function isRuleAction(value: unknown): value is RuleAction {
    return typeof value === "string" && RULE_ACTIONS.includes(value as RuleAction);
  }

  function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  function isRuntimeFilterRule(value: unknown): value is RuntimeFilterRule {
    if (!isRecord(value)) {
      return false;
    }

    return (
      typeof value.id === "string" &&
      typeof value.pattern === "string" &&
      typeof value.flags === "string" &&
      Array.isArray(value.methods) &&
      value.methods.every((method) => isConsoleMethod(method)) &&
      isRuleAction(value.action) &&
      (value.tags === undefined || isStringArray(value.tags)) &&
      (value.framework === undefined || typeof value.framework === "string") &&
      (value.note === undefined || typeof value.note === "string")
    );
  }

  function isProfileValue(value: unknown): value is string | null {
    return typeof value === "string" || value === null;
  }

  function isSetActiveProfileMessage(
    message: Record<string, unknown>
  ): message is Extract<ExtensionMessage, { type: typeof SET_ACTIVE_PROFILE }> {
    return message.type === SET_ACTIVE_PROFILE && isProfileValue(message.activeProfileId);
  }

  function isExtensionMessage(message: unknown): message is ExtensionMessage {
    if (!isRecord(message)) {
      return false;
    }

    return message.type === GET_ACTIVE_PROFILE || isSetActiveProfileMessage(message);
  }

  function cloneRule(rule: RuntimeFilterRule): RuntimeFilterRule {
    return {
      id: rule.id,
      pattern: rule.pattern,
      flags: rule.flags,
      methods: [...rule.methods],
      action: rule.action,
      ...(rule.tags ? { tags: [...rule.tags] } : {}),
      ...(rule.framework ? { framework: rule.framework } : {}),
      ...(rule.note ? { note: rule.note } : {})
    };
  }

  function extractRules(value: unknown): RuntimeFilterRule[] | null {
    if (Array.isArray(value) && value.every((rule) => isRuntimeFilterRule(rule))) {
      return value.map((rule) => cloneRule(rule));
    }

    if (!isRecord(value)) {
      return null;
    }

    const nestedRules = value.rules;
    return Array.isArray(nestedRules) && nestedRules.every((rule) => isRuntimeFilterRule(rule))
      ? nestedRules.map((rule) => cloneRule(rule))
      : null;
  }

  function resolveStoredProfileRules(
    activeProfileId: string,
    stored: StorageRecord
  ): RuntimeFilterRule[] | null {
    const directProfile = extractRules(stored[`${PROFILE_STORAGE_PREFIX}${activeProfileId}`]);
    if (directProfile) {
      return directProfile;
    }

    const profiles = stored[PROFILES_STORAGE_KEY];
    if (!isRecord(profiles)) {
      return null;
    }

    return extractRules(profiles[activeProfileId]);
  }

  function resolveBuiltinProfileRules(activeProfileId: string): RuntimeFilterRule[] {
    const builtinProfile = BUILTIN_PROFILES[activeProfileId] ?? BUILTIN_PROFILES[activeProfileId.toLowerCase()];
    return builtinProfile ? builtinProfile.map((rule) => cloneRule(rule)) : [];
  }

  function resolveRules(activeProfileId: string, stored: StorageRecord): RuntimeFilterRule[] {
    const storedRules = resolveStoredProfileRules(activeProfileId, stored);
    return storedRules ?? resolveBuiltinProfileRules(activeProfileId);
  }

  async function readRuntimeState(extensionApi: ExtensionApi): Promise<RuntimeFilterState> {
    const stored = await extensionApi.storage.local.get(null);
    const activeProfileId = normalizeProfileId(stored[ACTIVE_PROFILE_STORAGE_KEY]);
    const enabled = typeof stored[ENABLED_STORAGE_KEY] === "boolean" ? stored[ENABLED_STORAGE_KEY] : true;

    return {
      activeProfileId,
      enabled,
      rules: activeProfileId ? resolveRules(activeProfileId, stored) : []
    };
  }

  async function writeActiveProfileId(
    extensionApi: ExtensionApi,
    activeProfileId: string | null
  ): Promise<void> {
    await extensionApi.storage.local.set({ [ACTIVE_PROFILE_STORAGE_KEY]: activeProfileId });
  }

  function isIgnorableBroadcastError(error: unknown): boolean {
    const message = serializeError(error);
    return (
      message.includes("Could not establish connection") ||
      message.includes("Receiving end does not exist")
    );
  }

  async function broadcastProfileUpdated(
    extensionApi: ExtensionApi,
    runtimeState: RuntimeFilterState
  ): Promise<void> {
    const tabs = await extensionApi.tabs.query({
      url: ["http://*/*", "https://*/*"]
    });
    const deliveries = tabs.flatMap((tab) =>
      typeof tab.id === "number"
        ? [extensionApi.tabs.sendMessage(tab.id, { type: PROFILE_UPDATED, ...runtimeState })]
        : []
    );
    const results = await Promise.allSettled(deliveries);
    const unexpectedErrors = results
      .filter(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected" && !isIgnorableBroadcastError(result.reason)
      )
      .map((result) => serializeError(result.reason));

    if (unexpectedErrors.length > 0) {
      throw new Error(unexpectedErrors.join("; "));
    }
  }

  const extensionApi = getExtensionApi();

  extensionApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isExtensionMessage(message)) {
      return false;
    }

    if (message.type === GET_ACTIVE_PROFILE) {
      void (async () => {
        try {
          sendResponse({ ok: true, ...(await readRuntimeState(extensionApi)) });
        } catch (error) {
          sendResponse({ ok: false, error: serializeError(error) });
        }
      })();
      return true;
    }

    void (async () => {
      try {
        await writeActiveProfileId(extensionApi, message.activeProfileId);
        const runtimeState = await readRuntimeState(extensionApi);
        await broadcastProfileUpdated(extensionApi, runtimeState);
        sendResponse({ ok: true, ...runtimeState });
      } catch (error) {
        sendResponse({ ok: false, error: serializeError(error) });
      }
    })();
    return true;
  });
})();
