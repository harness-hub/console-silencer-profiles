(() => {
  const serviceWorkerGlobal = globalThis as typeof globalThis & {
    importScripts?: (...paths: string[]) => void;
  };
  serviceWorkerGlobal.importScripts?.("sync/storage.js");

  const GET_STATE = "getState";
  const SET_STATE = "setState";
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const PROFILE_VERSION = "1";
  const ACTIVE_PROFILE_STORAGE_KEY = "activeProfileId";
  const ENABLED_STORAGE_KEY = "enabled";
  const PROFILES_STORAGE_KEY = "profiles";
  const PROFILE_STORAGE_PREFIX = "profile:";
  const IMPORTED_PROFILE_PREFIX = "imported:";
  const CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"] as const;
  const RULE_ACTIONS = ["drop", "dim", "tag"] as const;
  const VALID_FLAG_CHARS = ["d", "g", "i", "m", "s", "u", "v", "y"] as const;

  type ConsoleMethod = (typeof CONSOLE_METHODS)[number];
  type RuleAction = (typeof RULE_ACTIONS)[number];
  type StorageAreaName = "sync" | "local";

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

  interface ExtensionStatePayload extends RuntimeFilterState {
    currentProfile: FilterProfile | null;
    storageArea: StorageAreaName;
  }

  interface FilterProfileMetadata {
    name?: string;
    description?: string;
  }

  interface FilterProfile {
    version: typeof PROFILE_VERSION;
    metadata: FilterProfileMetadata;
    rules: RuntimeFilterRule[];
  }

  interface SetStatePatch {
    enabled?: boolean;
    activeProfileId?: string | null;
    importedProfile?: FilterProfile;
  }

  type ExtensionMessage =
    | { type: typeof GET_STATE }
    | { type: typeof SET_STATE; state?: SetStatePatch }
    | { type: typeof GET_ACTIVE_PROFILE }
    | { type: typeof SET_ACTIVE_PROFILE; activeProfileId: string | null }
    | ({ type: typeof PROFILE_UPDATED } & ExtensionStatePayload);

  type ExtensionResponse =
    | ({ ok: true } & ExtensionStatePayload)
    | { ok: false; error: string };

  type MessageListener = (
    message: unknown,
    sender: unknown,
    sendResponse: (response: ExtensionResponse) => void
  ) => boolean | void;

  interface ExtensionApi {
    runtime: {
      onMessage: {
        addListener(listener: MessageListener): void;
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

  type StorageRecord = Record<string, unknown>;

  interface SharedStorageAdapter {
    area: StorageAreaName;
    get(keys?: string | string[] | null): Promise<StorageRecord>;
    set(items: StorageRecord): Promise<void>;
  }

  type ExtensionRuntimeScope = typeof globalThis & {
    browser?: ExtensionApi;
    chrome?: ExtensionApi;
    __consoleSilencerStorage?: SharedStorageAdapter;
  };

  const BUILTIN_PROFILE_METADATA: Readonly<Record<string, FilterProfileMetadata>> = {
    react: {
      name: "React preset",
      description: "Built-in filtering rules for common React development noise."
    },
    next: {
      name: "Next preset",
      description: "Built-in filtering rules for recurring Next.js dev-server output."
    },
    vite: {
      name: "Vite preset",
      description: "Built-in filtering rules for Vite startup and HMR chatter."
    }
  };

  function getExtensionApi(): ExtensionApi {
    const runtime = globalThis as ExtensionRuntimeScope;
    const extensionApi = runtime.browser ?? runtime.chrome;

    if (!extensionApi) {
      throw new Error("Browser extension APIs are unavailable.");
    }

    return extensionApi;
  }

  function getStorageAdapter(): SharedStorageAdapter {
    const runtime = globalThis as ExtensionRuntimeScope;
    const adapter = runtime.__consoleSilencerStorage;

    if (!adapter) {
      throw new Error("Shared storage adapter is unavailable.");
    }

    return adapter;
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

  function isSetStatePatch(value: unknown): value is SetStatePatch {
    if (!isRecord(value)) {
      return false;
    }

    return (
      (value.enabled === undefined || typeof value.enabled === "boolean") &&
      (value.activeProfileId === undefined || isProfileValue(value.activeProfileId)) &&
      (value.importedProfile === undefined || isRecord(value.importedProfile))
    );
  }

  function isSetActiveProfileMessage(
    message: Record<string, unknown>
  ): message is Extract<ExtensionMessage, { type: typeof SET_ACTIVE_PROFILE }> {
    return message.type === SET_ACTIVE_PROFILE && isProfileValue(message.activeProfileId);
  }

  function isSetStateMessage(
    message: Record<string, unknown>
  ): message is Extract<ExtensionMessage, { type: typeof SET_STATE }> {
    return message.type === SET_STATE && (message.state === undefined || isSetStatePatch(message.state));
  }

  function isExtensionMessage(message: unknown): message is ExtensionMessage {
    if (!isRecord(message)) {
      return false;
    }

    return (
      message.type === GET_STATE ||
      message.type === GET_ACTIVE_PROFILE ||
      isSetStateMessage(message) ||
      isSetActiveProfileMessage(message)
    );
  }

  function assert(condition: unknown, path: string, message: string): asserts condition {
    if (!condition) {
      throw new Error(`${path}: ${message}`);
    }
  }

  function assertNoAdditionalProperties(
    record: Record<string, unknown>,
    allowedKeys: readonly string[],
    path: string
  ): void {
    for (const key of Object.keys(record)) {
      assert(allowedKeys.includes(key), `${path}/${key}`, "unexpected property");
    }
  }

  function requireRecord(value: unknown, path: string): Record<string, unknown> {
    assert(isRecord(value), path, "must be an object");
    return value;
  }

  function requireString(
    value: unknown,
    path: string,
    options: {
      minLength?: number;
      maxLength?: number;
      pattern?: RegExp;
    } = {}
  ): string {
    assert(typeof value === "string", path, "must be a string");
    const trimmed = value.trim();
    const minLength = options.minLength ?? 0;

    assert(trimmed.length >= minLength, path, `must be at least ${minLength} character${minLength === 1 ? "" : "s"}`);

    if (options.maxLength !== undefined) {
      assert(
        trimmed.length <= options.maxLength,
        path,
        `must be at most ${options.maxLength} characters`
      );
    }

    if (options.pattern) {
      assert(options.pattern.test(trimmed), path, "has an invalid format");
    }

    return trimmed;
  }

  function requireOptionalString(
    value: unknown,
    path: string,
    options: {
      maxLength: number;
      pattern?: RegExp;
    }
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    return requireString(value, path, {
      minLength: 1,
      maxLength: options.maxLength,
      pattern: options.pattern
    });
  }

  function ensureUniqueStrings(values: string[], path: string): void {
    const seen = new Set<string>();

    for (const value of values) {
      assert(!seen.has(value), path, "must not contain duplicates");
      seen.add(value);
    }
  }

  function normalizeFlags(flags: string): string {
    const uniqueFlags = [...new Set(flags.split(""))];
    uniqueFlags.sort(
      (left, right) => VALID_FLAG_CHARS.indexOf(left as (typeof VALID_FLAG_CHARS)[number]) -
        VALID_FLAG_CHARS.indexOf(right as (typeof VALID_FLAG_CHARS)[number])
    );
    return uniqueFlags.join("");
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

  function cloneProfile(profile: FilterProfile): FilterProfile {
    return {
      version: profile.version,
      metadata: { ...profile.metadata },
      rules: profile.rules.map((rule) => cloneRule(rule))
    };
  }

  function validateAndNormalizeRule(value: unknown, index: number): RuntimeFilterRule {
    const path = `/rules/${index}`;
    const record = requireRecord(value, path);
    assertNoAdditionalProperties(
      record,
      ["id", "pattern", "flags", "methods", "action", "tags", "framework", "note"],
      path
    );

    const id = requireString(record.id, `${path}/id`, {
      minLength: 1,
      maxLength: 120,
      pattern: /^[a-zA-Z0-9._:-]+$/
    });
    const pattern = requireString(record.pattern, `${path}/pattern`, {
      minLength: 1
    });
    const flags = requireString(record.flags ?? "", `${path}/flags`, {
      minLength: 0,
      maxLength: 8,
      pattern: /^[dgimsuvy]*$/
    });

    assert(Array.isArray(record.methods), `${path}/methods`, "must be an array");
    assert(record.methods.length > 0, `${path}/methods`, "must contain at least one method");
    assert(
      record.methods.every((method) => isConsoleMethod(method)),
      `${path}/methods`,
      "must only include log, warn, error, info, or debug"
    );

    const methods = [...record.methods];
    ensureUniqueStrings(methods, `${path}/methods`);
    methods.sort((left, right) => CONSOLE_METHODS.indexOf(left) - CONSOLE_METHODS.indexOf(right));

    assert(isRuleAction(record.action), `${path}/action`, "must be drop, dim, or tag");

    let tags: string[] | undefined;
    if (record.tags !== undefined) {
      assert(Array.isArray(record.tags), `${path}/tags`, "must be an array");
      assert(record.tags.length > 0, `${path}/tags`, "must contain at least one tag");
      tags = record.tags.map((tag, tagIndex) =>
        requireString(tag, `${path}/tags/${tagIndex}`, {
          minLength: 1,
          maxLength: 64,
          pattern: /^[a-zA-Z0-9][a-zA-Z0-9:_-]*$/
        })
      );
      ensureUniqueStrings(tags, `${path}/tags`);
      tags.sort((left, right) => left.localeCompare(right));
    }

    const framework = requireOptionalString(record.framework, `${path}/framework`, {
      maxLength: 64,
      pattern: /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/
    });
    const note = requireOptionalString(record.note, `${path}/note`, {
      maxLength: 280
    });

    try {
      new RegExp(pattern, flags);
    } catch (error) {
      throw new Error(`${path}: ${serializeError(error)}`);
    }

    return {
      id,
      pattern,
      flags: normalizeFlags(flags),
      methods,
      action: record.action,
      ...(tags ? { tags } : {}),
      ...(framework ? { framework } : {}),
      ...(note ? { note } : {})
    };
  }

  function ruleKey(rule: RuntimeFilterRule): string {
    return [
      rule.id,
      rule.pattern,
      rule.flags,
      rule.action,
      rule.methods.join(","),
      (rule.tags ?? []).join(","),
      rule.framework ?? "",
      rule.note ?? ""
    ].join("\t");
  }

  function validateAndNormalizeProfile(value: unknown): FilterProfile {
    const record = requireRecord(value, "/");
    assertNoAdditionalProperties(record, ["version", "metadata", "rules"], "/");

    assert(record.version === PROFILE_VERSION, "/version", 'must be "1"');

    const metadataRecord = requireRecord(record.metadata, "/metadata");
    assertNoAdditionalProperties(metadataRecord, ["name", "description"], "/metadata");

    const name = requireOptionalString(metadataRecord.name, "/metadata/name", { maxLength: 120 });
    const description = requireOptionalString(metadataRecord.description, "/metadata/description", {
      maxLength: 280
    });

    assert(Array.isArray(record.rules), "/rules", "must be an array");
    assert(record.rules.length > 0, "/rules", "must contain at least one rule");

    const rules = record.rules.map((rule, index) => validateAndNormalizeRule(rule, index));
    const uniqueRules = [...new Map(rules.map((rule) => [ruleKey(rule), rule])).values()];
    uniqueRules.sort((left, right) => ruleKey(left).localeCompare(ruleKey(right)));

    return {
      version: PROFILE_VERSION,
      metadata: {
        ...(name ? { name } : {}),
        ...(description ? { description } : {})
      },
      rules: uniqueRules
    };
  }

  function buildLegacyProfile(profileId: string, value: unknown): FilterProfile | null {
    if (Array.isArray(value) && value.every((rule) => isRuntimeFilterRule(rule))) {
      return {
        version: PROFILE_VERSION,
        metadata: { name: profileId },
        rules: value.map((rule) => cloneRule(rule))
      };
    }

    if (!isRecord(value) || !Array.isArray(value.rules) || !value.rules.every((rule) => isRuntimeFilterRule(rule))) {
      return null;
    }

    const metadata = isRecord(value.metadata)
      ? {
          ...(typeof value.metadata.name === "string" && value.metadata.name.trim().length > 0
            ? { name: value.metadata.name.trim() }
            : {}),
          ...(typeof value.metadata.description === "string" &&
          value.metadata.description.trim().length > 0
            ? { description: value.metadata.description.trim() }
            : {})
        }
      : { name: profileId };

    return {
      version: PROFILE_VERSION,
      metadata,
      rules: value.rules.map((rule) => cloneRule(rule))
    };
  }

  function extractStoredProfile(profileId: string, value: unknown): FilterProfile | null {
    try {
      return validateAndNormalizeProfile(value);
    } catch {
      const legacyProfile = buildLegacyProfile(profileId, value);
      return legacyProfile ? validateAndNormalizeProfile(legacyProfile) : null;
    }
  }

  function resolveStoredProfile(activeProfileId: string, stored: StorageRecord): FilterProfile | null {
    const directProfile = extractStoredProfile(activeProfileId, stored[`${PROFILE_STORAGE_PREFIX}${activeProfileId}`]);
    if (directProfile) {
      return directProfile;
    }

    const profiles = stored[PROFILES_STORAGE_KEY];
    if (!isRecord(profiles)) {
      return null;
    }

    return extractStoredProfile(activeProfileId, profiles[activeProfileId]);
  }

  function resolveBuiltinProfile(activeProfileId: string): FilterProfile | null {
    const builtinRules =
      BUILTIN_PROFILES[activeProfileId] ?? BUILTIN_PROFILES[activeProfileId.toLowerCase()];

    if (!builtinRules) {
      return null;
    }

    return validateAndNormalizeProfile({
      version: PROFILE_VERSION,
      metadata: BUILTIN_PROFILE_METADATA[activeProfileId.toLowerCase()] ?? {
        name: activeProfileId
      },
      rules: builtinRules.map((rule) => cloneRule(rule))
    });
  }

  function resolveCurrentProfile(activeProfileId: string | null, stored: StorageRecord): FilterProfile | null {
    if (!activeProfileId) {
      return null;
    }

    return resolveStoredProfile(activeProfileId, stored) ?? resolveBuiltinProfile(activeProfileId);
  }

  function hashString(value: string): string {
    let hash = 2166136261;

    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function slugifyProfileName(name: string | undefined): string {
    const slug = (name ?? "profile")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    return slug.length > 0 ? slug : "profile";
  }

  function createImportedProfileId(profile: FilterProfile): string {
    const stableProfile = JSON.stringify(profile);
    return `${IMPORTED_PROFILE_PREFIX}${slugifyProfileName(profile.metadata.name)}-${hashString(stableProfile)}`;
  }

  interface ResolvedExtensionState extends ExtensionStatePayload {}

  async function readExtensionState(storage: SharedStorageAdapter): Promise<ResolvedExtensionState> {
    const stored = await storage.get(null);
    const activeProfileId = normalizeProfileId(stored[ACTIVE_PROFILE_STORAGE_KEY]);
    const enabled = typeof stored[ENABLED_STORAGE_KEY] === "boolean" ? stored[ENABLED_STORAGE_KEY] : true;
    const currentProfile = resolveCurrentProfile(activeProfileId, stored);

    return {
      activeProfileId,
      enabled,
      rules: currentProfile ? currentProfile.rules.map((rule) => cloneRule(rule)) : [],
      currentProfile: currentProfile ? cloneProfile(currentProfile) : null,
      storageArea: storage.area
    };
  }

  async function applyStatePatch(
    storage: SharedStorageAdapter,
    patch: SetStatePatch
  ): Promise<ResolvedExtensionState> {
    const updates: StorageRecord = {};

    if (patch.enabled !== undefined) {
      updates[ENABLED_STORAGE_KEY] = patch.enabled;
    }

    if (patch.activeProfileId !== undefined) {
      updates[ACTIVE_PROFILE_STORAGE_KEY] = patch.activeProfileId;
    }

    if (patch.importedProfile !== undefined) {
      const normalizedProfile = validateAndNormalizeProfile(patch.importedProfile);
      const importedProfileId = createImportedProfileId(normalizedProfile);
      updates[`${PROFILE_STORAGE_PREFIX}${importedProfileId}`] = normalizedProfile;
      updates[ACTIVE_PROFILE_STORAGE_KEY] = importedProfileId;
    }

    if (Object.keys(updates).length > 0) {
      await storage.set(updates);
    }

    return readExtensionState(storage);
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
    runtimeState: ResolvedExtensionState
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
  const storage = getStorageAdapter();

  extensionApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isExtensionMessage(message)) {
      return false;
    }

    if (message.type === GET_STATE || message.type === GET_ACTIVE_PROFILE) {
      void (async () => {
        try {
          sendResponse({ ok: true, ...(await readExtensionState(storage)) });
        } catch (error) {
          sendResponse({ ok: false, error: serializeError(error) });
        }
      })();
      return true;
    }

    void (async () => {
      try {
        const nextState =
          message.type === SET_STATE
            ? await applyStatePatch(storage, message.state ?? {})
            : await applyStatePatch(storage, { activeProfileId: message.activeProfileId });
        await broadcastProfileUpdated(extensionApi, nextState);
        sendResponse({ ok: true, ...nextState });
      } catch (error) {
        sendResponse({ ok: false, error: serializeError(error) });
      }
    })();
    return true;
  });
})();
