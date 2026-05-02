(() => {
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";
  const ACTIVE_PROFILE_ATTRIBUTE = "data-console-silencer-profile";
  const PROFILE_EVENT_NAME = "console-silencer-profile-updated";

  type ExtensionMessage =
    | { type: typeof GET_ACTIVE_PROFILE }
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

  function applyActiveProfile(activeProfileId: string | null): void {
    if (activeProfileId) {
      document.documentElement.setAttribute(ACTIVE_PROFILE_ATTRIBUTE, activeProfileId);
    } else {
      document.documentElement.removeAttribute(ACTIVE_PROFILE_ATTRIBUTE);
    }

    window.dispatchEvent(
      new CustomEvent(PROFILE_EVENT_NAME, {
        detail: { activeProfileId }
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
    return (
      candidate.type === PROFILE_UPDATED &&
      (typeof candidate.activeProfileId === "string" || candidate.activeProfileId === null)
    );
  }

  function reportStartupError(error: unknown): void {
    console.error("Failed to initialize console silencer profile state.", serializeError(error));
  }

  const extensionApi = getExtensionApi();

  extensionApi.runtime.onMessage.addListener((message) => {
    if (!isProfileUpdatedMessage(message)) {
      return false;
    }

    applyActiveProfile(message.activeProfileId);
    return false;
  });

  void extensionApi.runtime
    .sendMessage({ type: GET_ACTIVE_PROFILE })
    .then((response) => {
      if (!response.ok) {
        throw new Error(response.error);
      }

      applyActiveProfile(response.activeProfileId);
    })
    .catch(reportStartupError);
})();
