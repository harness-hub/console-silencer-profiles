(() => {
  const RUNTIME_FILTER_EVENT_NAME = "console-silencer-runtime-filter-updated";
  const RUNTIME_STATE_ELEMENT_ID = "console-silencer-runtime-state";
  const GLOBAL_STATE_KEY = "__consoleSilencerRuntimeFilter__";
  const CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"] as const;
  const DIM_MARKER_STYLE =
    "opacity:0.65;color:inherit;background:rgba(128,128,128,0.12);padding:0 4px;border-radius:3px;";
  const RESET_STYLE = "";

  type ConsoleMethod = (typeof CONSOLE_METHODS)[number];

  interface RuntimeFilterRule {
    id: string;
    pattern: string;
    flags: string;
    methods: ConsoleMethod[];
    action: "drop" | "dim" | "tag";
    tags?: string[];
  }

  interface RuntimeFilterState {
    activeProfileId: string | null;
    enabled: boolean;
    rules: RuntimeFilterRule[];
  }

  interface CompiledRuntimeFilterRule extends RuntimeFilterRule {
    regex: RegExp;
  }

  interface RuntimeFilterController {
    applyState(state: RuntimeFilterState | null): void;
  }

  type ConsoleMethodImplementation = (...args: unknown[]) => void;
  type ConsoleMethodMap = Record<ConsoleMethod, ConsoleMethodImplementation>;

  function isConsoleMethod(value: unknown): value is ConsoleMethod {
    return typeof value === "string" && CONSOLE_METHODS.includes(value as ConsoleMethod);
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
      (candidate.action === "drop" || candidate.action === "dim" || candidate.action === "tag") &&
      (candidate.tags === undefined || isStringArray(candidate.tags))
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

  function readEmbeddedState(): RuntimeFilterState | null {
    const stateElement = document.getElementById(RUNTIME_STATE_ELEMENT_ID);
    if (!stateElement || !stateElement.textContent) {
      return null;
    }

    try {
      const parsed = JSON.parse(stateElement.textContent) as unknown;
      return isRuntimeFilterState(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function createCircularReplacer(): (key: string, value: unknown) => unknown {
    const seen = new WeakSet<object>();
    return (_key, value) => {
      if (typeof value === "object" && value !== null) {
        if (seen.has(value)) {
          return "[Circular]";
        }

        seen.add(value);
      }

      return value;
    };
  }

  function serializeArgument(value: unknown): string {
    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
      return String(value);
    }

    if (typeof value === "undefined") {
      return "undefined";
    }

    if (typeof value === "function") {
      return value.name ? `[Function ${value.name}]` : "[Function anonymous]";
    }

    if (value instanceof Error) {
      return value.stack ?? value.message;
    }

    if (value === null) {
      return "null";
    }

    try {
      return JSON.stringify(value, createCircularReplacer()) ?? String(value);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }

  function formatConsoleArguments(args: unknown[]): string {
    if (args.length === 0) {
      return "";
    }

    const [first, ...rest] = args;
    if (typeof first !== "string") {
      return args.map((arg) => serializeArgument(arg)).join(" ");
    }

    let restIndex = 0;
    const formatted = first.replace(/%%|%[sdifoOc]/g, (token) => {
      if (token === "%%") {
        return "%";
      }

      if (token === "%c") {
        restIndex += 1;
        return "";
      }

      const nextValue = rest[restIndex];
      restIndex += 1;
      return nextValue === undefined ? token : serializeArgument(nextValue);
    });

    const tail = rest.slice(restIndex).map((arg) => serializeArgument(arg));
    return [formatted, ...tail].filter((part) => part.length > 0).join(" ");
  }

  function cloneRule(rule: RuntimeFilterRule): RuntimeFilterRule {
    return {
      id: rule.id,
      pattern: rule.pattern,
      flags: rule.flags,
      methods: [...rule.methods],
      action: rule.action,
      ...(rule.tags ? { tags: [...rule.tags] } : {})
    };
  }

  function buildMarker(rule: RuntimeFilterRule): string {
    if (rule.tags && rule.tags.length > 0) {
      return `[${rule.tags.join(":")}]`;
    }

    if (rule.id.length > 0) {
      return `[${rule.id}]`;
    }

    return `[console-silencer:${rule.action}]`;
  }

  function installRuntimeFilter(): RuntimeFilterController {
    const originals = CONSOLE_METHODS.reduce((map, method) => {
      map[method] = console[method].bind(console) as ConsoleMethodImplementation;
      return map;
    }, {} as ConsoleMethodMap);

    let currentState: RuntimeFilterState = {
      activeProfileId: null,
      enabled: true,
      rules: []
    };
    let compiledRules: CompiledRuntimeFilterRule[] = [];

    function reportRuleCompileFailure(rule: RuntimeFilterRule, error: unknown): void {
      const reason = error instanceof Error ? error.message : String(error);
      originals.error(
        "Failed to compile console silencer runtime rule.",
        rule.id,
        `/${rule.pattern}/${rule.flags}`,
        reason
      );
    }

    function compileRules(rules: RuntimeFilterRule[]): CompiledRuntimeFilterRule[] {
      const nextRules: CompiledRuntimeFilterRule[] = [];

      for (const rule of rules) {
        try {
          nextRules.push({
            ...cloneRule(rule),
            regex: new RegExp(rule.pattern, rule.flags)
          });
        } catch (error) {
          reportRuleCompileFailure(rule, error);
        }
      }

      return nextRules;
    }

    function applyState(state: RuntimeFilterState | null): void {
      currentState = state
        ? {
            activeProfileId: state.activeProfileId,
            enabled: state.enabled,
            rules: state.rules.map((rule) => cloneRule(rule))
          }
        : {
            activeProfileId: null,
            enabled: true,
            rules: []
          };

      compiledRules =
        currentState.enabled && currentState.activeProfileId && currentState.rules.length > 0
          ? compileRules(currentState.rules)
          : [];
    }

    function getMatchingRule(method: ConsoleMethod, message: string): CompiledRuntimeFilterRule | null {
      if (!currentState.enabled || !currentState.activeProfileId || compiledRules.length === 0) {
        return null;
      }

      for (const rule of compiledRules) {
        if (!rule.methods.includes(method)) {
          continue;
        }

        rule.regex.lastIndex = 0;
        if (!rule.regex.test(message)) {
          continue;
        }

        return rule;
      }

      return null;
    }

    for (const method of CONSOLE_METHODS) {
      console[method] = ((...args: unknown[]) => {
        const rule = getMatchingRule(method, formatConsoleArguments(args));
        if (!rule) {
          originals[method](...args);
          return;
        }

        if (rule.action === "drop") {
          return;
        }

        const marker = buildMarker(rule);
        if (rule.action === "dim") {
          originals[method](`%c${marker}%c`, DIM_MARKER_STYLE, RESET_STYLE, ...args);
          return;
        }

        originals[method](marker, ...args);
      }) as ConsoleMethodImplementation;
    }

    applyState(readEmbeddedState());
    return { applyState };
  }

  const runtime = globalThis as typeof globalThis & {
    [GLOBAL_STATE_KEY]?: RuntimeFilterController;
  };

  const existingController = runtime[GLOBAL_STATE_KEY];
  if (existingController) {
    existingController.applyState(readEmbeddedState());
    return;
  }

  const controller = installRuntimeFilter();
  runtime[GLOBAL_STATE_KEY] = controller;

  window.addEventListener(RUNTIME_FILTER_EVENT_NAME, (event) => {
    const customEvent = event as CustomEvent<unknown>;
    controller.applyState(isRuntimeFilterState(customEvent.detail) ? customEvent.detail : null);
  });
})();
