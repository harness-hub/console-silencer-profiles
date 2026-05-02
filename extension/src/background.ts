(() => {
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const STORAGE_KEY = "activeProfileId";

  type ExtensionMessage =
    | { type: typeof GET_ACTIVE_PROFILE }
    | { type: typeof SET_ACTIVE_PROFILE; activeProfileId: string | null }
    | { type: typeof PROFILE_UPDATED; activeProfileId: string | null };

  type ExtensionResponse =
    | { ok: true; activeProfileId: string | null }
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
    storage: {
      local: {
        get(key: string): Promise<Record<string, string | null | undefined>>;
        set(items: Record<string, string | null>): Promise<void>;
      };
    };
    tabs: {
      query(queryInfo: { url?: string[] }): Promise<Array<{ id?: number }>>;
      sendMessage(tabId: number, message: ExtensionMessage): Promise<unknown>;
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

  function isProfileValue(value: unknown): value is string | null {
    return typeof value === "string" || value === null;
  }

  function isSetActiveProfileMessage(
    message: Record<string, unknown>
  ): message is Extract<ExtensionMessage, { type: typeof SET_ACTIVE_PROFILE }> {
    return message.type === SET_ACTIVE_PROFILE && isProfileValue(message.activeProfileId);
  }

  function isExtensionMessage(message: unknown): message is ExtensionMessage {
    if (typeof message !== "object" || message === null) {
      return false;
    }

    const candidate = message as Record<string, unknown>;
    return candidate.type === GET_ACTIVE_PROFILE || isSetActiveProfileMessage(candidate);
  }

  function serializeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  async function readActiveProfileId(extensionApi: ExtensionApi): Promise<string | null> {
    const stored = await extensionApi.storage.local.get(STORAGE_KEY);
    const activeProfileId = stored[STORAGE_KEY];
    return typeof activeProfileId === "string" ? activeProfileId : null;
  }

  async function writeActiveProfileId(
    extensionApi: ExtensionApi,
    activeProfileId: string | null
  ): Promise<void> {
    await extensionApi.storage.local.set({ [STORAGE_KEY]: activeProfileId });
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
    activeProfileId: string | null
  ): Promise<void> {
    const tabs = await extensionApi.tabs.query({
      url: ["http://*/*", "https://*/*"]
    });
    const deliveries = tabs.flatMap((tab) =>
      typeof tab.id === "number"
        ? [extensionApi.tabs.sendMessage(tab.id, { type: PROFILE_UPDATED, activeProfileId })]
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
          const activeProfileId = await readActiveProfileId(extensionApi);
          sendResponse({ ok: true, activeProfileId });
        } catch (error) {
          sendResponse({ ok: false, error: serializeError(error) });
        }
      })();
      return true;
    }

    void (async () => {
      try {
        await writeActiveProfileId(extensionApi, message.activeProfileId);
        await broadcastProfileUpdated(extensionApi, message.activeProfileId);
        sendResponse({ ok: true, activeProfileId: message.activeProfileId });
      } catch (error) {
        sendResponse({ ok: false, error: serializeError(error) });
      }
    })();
    return true;
  });
})();
