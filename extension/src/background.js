"use strict";
(() => {
    const GET_ACTIVE_PROFILE = "GET_ACTIVE_PROFILE";
    const SET_ACTIVE_PROFILE = "SET_ACTIVE_PROFILE";
    const PROFILE_UPDATED = "PROFILE_UPDATED";
    const STORAGE_KEY = "activeProfileId";
    function getExtensionApi() {
        const runtime = globalThis;
        const extensionApi = runtime.browser ?? runtime.chrome;
        if (!extensionApi) {
            throw new Error("Browser extension APIs are unavailable.");
        }
        return extensionApi;
    }
    function isProfileValue(value) {
        return typeof value === "string" || value === null;
    }
    function isSetActiveProfileMessage(message) {
        return message.type === SET_ACTIVE_PROFILE && isProfileValue(message.activeProfileId);
    }
    function isExtensionMessage(message) {
        if (typeof message !== "object" || message === null) {
            return false;
        }
        const candidate = message;
        return candidate.type === GET_ACTIVE_PROFILE || isSetActiveProfileMessage(candidate);
    }
    function serializeError(error) {
        return error instanceof Error ? error.message : String(error);
    }
    async function readActiveProfileId(extensionApi) {
        const stored = await extensionApi.storage.local.get(STORAGE_KEY);
        const activeProfileId = stored[STORAGE_KEY];
        return typeof activeProfileId === "string" ? activeProfileId : null;
    }
    async function writeActiveProfileId(extensionApi, activeProfileId) {
        await extensionApi.storage.local.set({ [STORAGE_KEY]: activeProfileId });
    }
    function isIgnorableBroadcastError(error) {
        const message = serializeError(error);
        return (message.includes("Could not establish connection") ||
            message.includes("Receiving end does not exist"));
    }
    async function broadcastProfileUpdated(extensionApi, activeProfileId) {
        const tabs = await extensionApi.tabs.query({
            url: ["http://*/*", "https://*/*"]
        });
        const deliveries = tabs.flatMap((tab) => typeof tab.id === "number"
            ? [extensionApi.tabs.sendMessage(tab.id, { type: PROFILE_UPDATED, activeProfileId })]
            : []);
        const results = await Promise.allSettled(deliveries);
        const unexpectedErrors = results
            .filter((result) => result.status === "rejected" && !isIgnorableBroadcastError(result.reason))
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
                }
                catch (error) {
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
            }
            catch (error) {
                sendResponse({ ok: false, error: serializeError(error) });
            }
        })();
        return true;
    });
})();
