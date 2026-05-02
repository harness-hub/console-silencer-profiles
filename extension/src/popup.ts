(() => {
  const GET_STATE = "getState";
  const SET_STATE = "setState";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const PROFILE_VERSION = "1";
  const PRESET_PROFILE_IDS = ["react", "next", "vite"] as const;
  const CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"] as const;
  const RULE_ACTIONS = ["drop", "dim", "tag"] as const;
  const VALID_FLAG_CHARS = ["d", "g", "i", "m", "s", "u", "v", "y"] as const;

  type PresetProfileId = (typeof PRESET_PROFILE_IDS)[number];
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

  interface FilterProfileMetadata {
    name?: string;
    description?: string;
  }

  interface FilterProfile {
    version: typeof PROFILE_VERSION;
    metadata: FilterProfileMetadata;
    rules: RuntimeFilterRule[];
  }

  interface PopupState {
    activeProfileId: string | null;
    enabled: boolean;
    rules: RuntimeFilterRule[];
    currentProfile: FilterProfile | null;
    storageArea: StorageAreaName;
  }

  interface SetStatePatch {
    enabled?: boolean;
    activeProfileId?: string | null;
    importedProfile?: FilterProfile;
  }

  type ExtensionMessage =
    | { type: typeof GET_STATE }
    | { type: typeof SET_STATE; state?: SetStatePatch }
    | ({ type: typeof PROFILE_UPDATED } & PopupState);

  type ExtensionResponse =
    | ({ ok: true } & PopupState)
    | { ok: false; error: string };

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

  function isStringRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  function isRuntimeFilterRule(value: unknown): value is RuntimeFilterRule {
    if (!isStringRecord(value)) {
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

  function isPresetProfileId(value: string | null): value is PresetProfileId {
    return typeof value === "string" && PRESET_PROFILE_IDS.includes(value as PresetProfileId);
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
      assert(allowedKeys.includes(key), `${path}/${key}`, 'unexpected property');
    }
  }

  function requireRecord(value: unknown, path: string): Record<string, unknown> {
    assert(isStringRecord(value), path, "must be an object");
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

    const metadata: FilterProfileMetadata = {
      ...(name ? { name } : {}),
      ...(description ? { description } : {})
    };

    assert(Array.isArray(record.rules), "/rules", "must be an array");
    assert(record.rules.length > 0, "/rules", "must contain at least one rule");

    const rules = record.rules.map((rule, index) => validateAndNormalizeRule(rule, index));
    const uniqueRules = [...new Map(rules.map((rule) => [ruleKey(rule), rule])).values()];
    uniqueRules.sort((left, right) => ruleKey(left).localeCompare(ruleKey(right)));

    return {
      version: PROFILE_VERSION,
      metadata,
      rules: uniqueRules
    };
  }

  function isFilterProfileMetadata(value: unknown): value is FilterProfileMetadata {
    if (!isStringRecord(value)) {
      return false;
    }

    return (
      (value.name === undefined || typeof value.name === "string") &&
      (value.description === undefined || typeof value.description === "string")
    );
  }

  function isFilterProfile(value: unknown): value is FilterProfile {
    if (!isStringRecord(value)) {
      return false;
    }

    return (
      value.version === PROFILE_VERSION &&
      isFilterProfileMetadata(value.metadata) &&
      Array.isArray(value.rules) &&
      value.rules.every((rule) => isRuntimeFilterRule(rule))
    );
  }

  function isStorageAreaName(value: unknown): value is StorageAreaName {
    return value === "sync" || value === "local";
  }

  function isPopupState(value: unknown): value is PopupState {
    if (!isStringRecord(value)) {
      return false;
    }

    return (
      (typeof value.activeProfileId === "string" || value.activeProfileId === null) &&
      typeof value.enabled === "boolean" &&
      Array.isArray(value.rules) &&
      value.rules.every((rule) => isRuntimeFilterRule(rule)) &&
      (value.currentProfile === null || isFilterProfile(value.currentProfile)) &&
      isStorageAreaName(value.storageArea)
    );
  }

  function isProfileUpdatedMessage(
    message: unknown
  ): message is Extract<ExtensionMessage, { type: typeof PROFILE_UPDATED }> {
    if (typeof message !== "object" || message === null) {
      return false;
    }

    const candidate = message as Record<string, unknown>;
    return candidate.type === PROFILE_UPDATED && isPopupState(candidate);
  }

  const enabledInput = document.querySelector<HTMLInputElement>("[data-enabled-input]");
  const presetSelect = document.querySelector<HTMLSelectElement>("[data-preset-select]");
  const importInput = document.querySelector<HTMLTextAreaElement>("[data-import-input]");
  const importButton = document.querySelector<HTMLButtonElement>("[data-import-button]");
  const exportOutput = document.querySelector<HTMLTextAreaElement>("[data-export-output]");
  const exportButton = document.querySelector<HTMLButtonElement>("[data-export-button]");
  const currentProfile = document.querySelector<HTMLElement>("[data-current-profile]");
  const storageArea = document.querySelector<HTMLElement>("[data-storage-area]");
  const statusElement = document.querySelector<HTMLElement>("[data-status]");

  if (
    !enabledInput ||
    !presetSelect ||
    !importInput ||
    !importButton ||
    !exportOutput ||
    !exportButton ||
    !currentProfile ||
    !storageArea ||
    !statusElement
  ) {
    throw new Error("Popup UI is missing required elements.");
  }

  const filterToggle = enabledInput;
  const presetPicker = presetSelect;
  const importProfileInput = importInput;
  const applyImportButton = importButton;
  const exportProfileOutput = exportOutput;
  const refreshExportButton = exportButton;
  const currentProfileElement = currentProfile;
  const storageAreaElement = storageArea;
  const popupStatusElement = statusElement;
  const actionButtons = [applyImportButton, refreshExportButton];
  let latestState: PopupState | null = null;

  function setStatus(message: string, isError = false): void {
    popupStatusElement.textContent = message;
    popupStatusElement.classList.toggle("popup__status--error", isError);
  }

  function setBusy(isBusy: boolean): void {
    filterToggle.disabled = isBusy;
    presetPicker.disabled = isBusy;

    for (const button of actionButtons) {
      button.disabled = isBusy;
    }
  }

  function renderExport(profile: FilterProfile | null | undefined): void {
    exportProfileOutput.value = profile ? JSON.stringify(profile, null, 2) : "";
  }

  function renderState(state: PopupState): void {
    latestState = state;
    filterToggle.checked = state.enabled;
    presetPicker.value = isPresetProfileId(state.activeProfileId) ? state.activeProfileId : "";
    currentProfileElement.textContent =
      state.currentProfile?.metadata.name ?? state.activeProfileId ?? "None";
    storageAreaElement.textContent = state.storageArea;
    renderExport(state.currentProfile);
  }

  async function sendMessage(message: ExtensionMessage): Promise<PopupState> {
    const response = await extensionApi.runtime.sendMessage(message);

    if (!response.ok) {
      throw new Error(response.error);
    }

    if (!isPopupState(response)) {
      throw new Error("Popup received an invalid runtime state payload.");
    }

    return response;
  }

  async function refreshState(statusMessage = "Ready"): Promise<void> {
    const state = await sendMessage({ type: GET_STATE });
    renderState(state);
    setStatus(statusMessage);
  }

  const extensionApi = getExtensionApi();

  extensionApi.runtime.onMessage.addListener((message) => {
    if (!isProfileUpdatedMessage(message)) {
      return false;
    }

    renderState(message);
    setStatus("Updated from background");
    return false;
  });

  filterToggle.addEventListener("change", () => {
    setBusy(true);
    setStatus("Saving filter state...");

    void sendMessage({
      type: SET_STATE,
      state: { enabled: filterToggle.checked }
    })
      .then((state) => {
        renderState(state);
        setStatus("Filter state saved");
      })
      .catch((error) => {
        if (latestState) {
          filterToggle.checked = latestState.enabled;
        }
        setStatus(serializeError(error), true);
      })
      .finally(() => {
        setBusy(false);
      });
  });

  presetPicker.addEventListener("change", () => {
    if (!presetPicker.value) {
      return;
    }

    setBusy(true);
    setStatus("Switching preset...");

    void sendMessage({
      type: SET_STATE,
      state: { activeProfileId: presetPicker.value }
    })
      .then((state) => {
        renderState(state);
        setStatus("Preset updated");
      })
      .catch((error) => {
        if (latestState) {
          presetPicker.value = isPresetProfileId(latestState.activeProfileId)
            ? latestState.activeProfileId
            : "";
        }
        setStatus(serializeError(error), true);
      })
      .finally(() => {
        setBusy(false);
      });
  });

  applyImportButton.addEventListener("click", () => {
    setBusy(true);
    setStatus("Validating import...");

    let normalizedProfile: FilterProfile;
    try {
      const parsed = JSON.parse(importProfileInput.value) as unknown;
      normalizedProfile = validateAndNormalizeProfile(parsed);
    } catch (error) {
      setBusy(false);
      setStatus(serializeError(error), true);
      return;
    }

    void sendMessage({
      type: SET_STATE,
      state: { importedProfile: normalizedProfile }
    })
      .then((state) => {
        renderState(state);
        setStatus("Imported profile applied");
      })
      .catch((error) => {
        setStatus(serializeError(error), true);
      })
      .finally(() => {
        setBusy(false);
      });
  });

  refreshExportButton.addEventListener("click", () => {
    setBusy(true);
    setStatus("Refreshing export...");

    void refreshState("Export refreshed")
      .catch((error) => {
        setStatus(serializeError(error), true);
      })
      .finally(() => {
        setBusy(false);
      });
  });

  setBusy(true);
  void refreshState()
    .catch((error) => {
      setStatus(serializeError(error), true);
    })
    .finally(() => {
      setBusy(false);
    });
})();
