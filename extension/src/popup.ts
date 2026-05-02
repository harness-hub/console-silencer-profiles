(() => {
  const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
  const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
  const PROFILE_UPDATED = "PROFILE_UPDATED";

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

  function normalizeProfileId(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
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

  const form = document.querySelector<HTMLFormElement>("[data-profile-form]");
  const input = document.querySelector<HTMLInputElement>("[data-profile-input]");
  const currentProfile = document.querySelector<HTMLElement>("[data-current-profile]");
  const saveButton = document.querySelector<HTMLButtonElement>("[data-save-button]");
  const statusElement = document.querySelector<HTMLElement>("[data-status]");

  if (!form || !input || !currentProfile || !saveButton || !statusElement) {
    throw new Error("Popup UI is missing required elements.");
  }

  const popupForm = form;
  const profileInput = input;
  const currentProfileElement = currentProfile;
  const saveProfileButton = saveButton;
  const popupStatusElement = statusElement;

  function setStatus(message: string): void {
    popupStatusElement.textContent = message;
  }

  function renderActiveProfile(activeProfileId: string | null): void {
    currentProfileElement.textContent = activeProfileId ?? "None";
    profileInput.value = activeProfileId ?? "";
  }

  const extensionApi = getExtensionApi();

  extensionApi.runtime.onMessage.addListener((message) => {
    if (!isProfileUpdatedMessage(message)) {
      return false;
    }

    renderActiveProfile(message.activeProfileId);
    setStatus("Updated from background");
    return false;
  });

  async function loadActiveProfile(): Promise<void> {
    setStatus("Loading profile...");
    const response = await extensionApi.runtime.sendMessage({ type: GET_ACTIVE_PROFILE });

    if (!response.ok) {
      throw new Error(response.error);
    }

    renderActiveProfile(response.activeProfileId);
    setStatus("Ready");
  }

  popupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    saveProfileButton.disabled = true;
    setStatus("Saving profile...");

    void extensionApi.runtime
      .sendMessage({
        type: SET_ACTIVE_PROFILE,
        activeProfileId: normalizeProfileId(profileInput.value)
      })
      .then((response) => {
        if (!response.ok) {
          throw new Error(response.error);
        }

        renderActiveProfile(response.activeProfileId);
        setStatus("Saved");
      })
      .catch((error) => {
        setStatus(`Error: ${serializeError(error)}`);
      })
      .finally(() => {
        saveProfileButton.disabled = false;
      });
  });

  void loadActiveProfile().catch((error) => {
    setStatus(`Error: ${serializeError(error)}`);
  });
})();
