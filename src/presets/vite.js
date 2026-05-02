"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.vitePreset = void 0;
exports.vitePreset = {
    version: "1",
    metadata: {
        name: "vite",
        description: "Drops non-actionable Vite dev-server console noise: startup banners, HMR updates, reconnect chatter, and similar messages."
    },
    rules: [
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
