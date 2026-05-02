"use strict";
(() => {
    const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
    const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
    const PROFILE_UPDATED = "PROFILE_UPDATED";
    function getExtensionApi() {
        const runtime = globalThis;
        const extensionApi = runtime.browser ?? runtime.chrome;
        if (!extensionApi) {
            throw new Error("Browser extension APIs are unavailable.");
        }
        return extensionApi;
    }
    function serializeError(error) {
        return error instanceof Error ? error.message : String(error);
    }
    function normalizeProfileId(value) {
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : null;
    }
    function isProfileUpdatedMessage(message) {
        if (typeof message !== "object" || message === null) {
            return false;
        }
        const candidate = message;
        return (candidate.type === PROFILE_UPDATED &&
            (typeof candidate.activeProfileId === "string" || candidate.activeProfileId === null));
    }
    const form = document.querySelector("[data-profile-form]");
    const input = document.querySelector("[data-profile-input]");
    const currentProfile = document.querySelector("[data-current-profile]");
    const saveButton = document.querySelector("[data-save-button]");
    const statusElement = document.querySelector("[data-status]");
    if (!form || !input || !currentProfile || !saveButton || !statusElement) {
        throw new Error("Popup UI is missing required elements.");
    }
    const popupForm = form;
    const profileInput = input;
    const currentProfileElement = currentProfile;
    const saveProfileButton = saveButton;
    const popupStatusElement = statusElement;
    function setStatus(message) {
        popupStatusElement.textContent = message;
    }
    function renderActiveProfile(activeProfileId) {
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
    async function loadActiveProfile() {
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
