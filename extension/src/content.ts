(() => {
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const ACTIVE_PROFILE_ATTRIBUTE = "data-console-silencer-profile";
  const FILTER_ENABLED_ATTRIBUTE = "data-console-silencer-enabled";
  const PROFILE_EVENT_NAME = "console-silencer-profile-updated";
  const RUNTIME_FILTER_EVENT_NAME = "console-silencer-runtime-filter-updated";
  const RUNTIME_STATE_ELEMENT_ID = "console-silencer-runtime-state";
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
    | ({ type: typeof PROFILE_UPDATED } & RuntimeFilterState);

  type ExtensionResponse = ({ ok: true } & RuntimeFilterState) | { ok: false; error: string };

  type MessageListener = (
    message: unknown,
    sender: unknown,
    sendResponse: (response: ExtensionResponse) => void
  ) => boolean | void;

  interface ExtensionApi {
    runtime: {
      sendMessage(message: ExtensionMessage): Promise<ExtensionResponse>;
      onMessage: {
        addListener(listener: MessageListener): void;
      };
    };
  }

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

  function isConsoleMethod(value: unknown): value is ConsoleMethod {
    return typeof value === "string" && CONSOLE_METHODS.includes(value as ConsoleMethod);
  }

  function isRuleAction(value: unknown): value is RuleAction {
    return typeof value === "string" && RULE_ACTIONS.includes(value as RuleAction);
  }

  function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  function isRuntimeFilterRule(value: unknown): value is RuntimeFilterRule {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const candidate = value as Record<string, unknown>;
    return (
      typeof candidate.id === "string" &&
      typeof candidate.pattern === "string" &&
      typeof candidate.flags === "string" &&
      Array.isArray(candidate.methods) &&
      candidate.methods.every((method) => isConsoleMethod(method)) &&
      isRuleAction(candidate.action) &&
      (candidate.tags === undefined || isStringArray(candidate.tags)) &&
      (candidate.framework === undefined || typeof candidate.framework === "string") &&
      (candidate.note === undefined || typeof candidate.note === "string")
    );
  }

  function isRuntimeFilterState(value: unknown): value is RuntimeFilterState {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const candidate = value as Record<string, unknown>;
    return (
      (typeof candidate.activeProfileId === "string" || candidate.activeProfileId === null) &&
      typeof candidate.enabled === "boolean" &&
      Array.isArray(candidate.rules) &&
      candidate.rules.every((rule) => isRuntimeFilterRule(rule))
    );
  }

  function getDocumentRoot(): HTMLElement {
    const documentRoot = document.documentElement ?? document.head?.parentElement ?? document.body?.parentElement;
    if (!documentRoot) {
      throw new Error("Document root is unavailable.");
    }

    return documentRoot;
  }

  function getRuntimeStateElement(): HTMLScriptElement {
    let stateElement = document.getElementById(RUNTIME_STATE_ELEMENT_ID) as HTMLScriptElement | null;
    if (stateElement) {
      return stateElement;
    }

    stateElement = document.createElement("script");
    stateElement.id = RUNTIME_STATE_ELEMENT_ID;
    stateElement.type = "application/json";

    getDocumentRoot().prepend(stateElement);
    return stateElement;
  }

  function applyActiveProfile(activeProfileId: string | null): void {
    const documentRoot = getDocumentRoot();
    if (activeProfileId) {
      documentRoot.setAttribute(ACTIVE_PROFILE_ATTRIBUTE, activeProfileId);
    } else {
      documentRoot.removeAttribute(ACTIVE_PROFILE_ATTRIBUTE);
    }

    window.dispatchEvent(
      new CustomEvent(PROFILE_EVENT_NAME, {
        detail: { activeProfileId }
      })
    );
  }

  function applyRuntimeState(runtimeState: RuntimeFilterState): void {
    applyActiveProfile(runtimeState.activeProfileId);

    getDocumentRoot().setAttribute(
      FILTER_ENABLED_ATTRIBUTE,
      runtimeState.enabled ? "true" : "false"
    );

    const stateElement = getRuntimeStateElement();
    stateElement.textContent = JSON.stringify(runtimeState);

    window.dispatchEvent(
      new CustomEvent(RUNTIME_FILTER_EVENT_NAME, {
        detail: runtimeState
      })
    );
  }

  function isProfileUpdatedMessage(
    message: unknown
  ): message is Extract<ExtensionMessage, { type: typeof PROFILE_UPDATED }> {
    if (typeof message !== "object" || message === null) {
      return false;
    }

    const candidate = message as Record<string, unknown>;
    return candidate.type === PROFILE_UPDATED && isRuntimeFilterState(candidate);
  }

  function reportStartupError(error: unknown): void {
    console.error("Failed to initialize console silencer profile state.", serializeError(error));
  }

  const extensionApi = getExtensionApi();

  extensionApi.runtime.onMessage.addListener((message) => {
    if (!isProfileUpdatedMessage(message)) {
      return false;
    }

    applyRuntimeState(message);
    return false;
  });

  void extensionApi.runtime
    .sendMessage({ type: GET_ACTIVE_PROFILE })
    .then((response) => {
      if (!response.ok) {
        throw new Error(response.error);
      }

      applyRuntimeState(response);
    })
    .catch(reportStartupError);
})();
