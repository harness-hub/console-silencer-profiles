"use strict";
(() => {
    const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
    const PROFILE_UPDATED = "PROFILE_UPDATED";
    const ACTIVE_PROFILE_ATTRIBUTE = "data-console-silencer-profile";
    const PROFILE_EVENT_NAME = "console-silencer-profile-updated";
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
    function applyActiveProfile(activeProfileId) {
        if (activeProfileId) {
            document.documentElement.setAttribute(ACTIVE_PROFILE_ATTRIBUTE, activeProfileId);
        }
        else {
            document.documentElement.removeAttribute(ACTIVE_PROFILE_ATTRIBUTE);
        }
        window.dispatchEvent(new CustomEvent(PROFILE_EVENT_NAME, {
            detail: { activeProfileId }
        }));
    }
    function isProfileUpdatedMessage(message) {
        if (typeof message !== "object" || message === null) {
            return false;
        }
        const candidate = message;
        return (candidate.type === PROFILE_UPDATED &&
            (typeof candidate.activeProfileId === "string" || candidate.activeProfileId === null));
    }
    function reportStartupError(error) {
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
