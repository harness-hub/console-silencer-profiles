"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nextPreset = void 0;
exports.nextPreset = {
    version: "1",
    metadata: {
        name: "next",
        description: "Suppress non-actionable Next.js dev-server startup, HMR, and telemetry console noise."
    },
    rules: [
        {
            id: "next.ready-started-server",
            pattern: "^ready - started server on .+$",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["startup"],
            note: "Dev-server boot banner printed on every start."
        },
        {
            id: "next.event-compiled-client",
            pattern: "^event - compiled client and server successfully",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["startup", "hmr"],
            note: "Initial compilation success message."
        },
        {
            id: "next.event-compiled-successfully",
            pattern: "^event - compiled successfully",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["hmr"],
            note: "HMR re-compilation success message."
        },
        {
            id: "next.wait-compiling",
            pattern: "^wait  - compiling",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["hmr"],
            note: "HMR compile-in-progress indicator."
        },
        {
            id: "next.info-fast-refresh",
            pattern: "^info  - Fast Refresh",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["hmr"],
            note: "Fast Refresh status lines (enabled, updated, etc.)."
        },
        {
            id: "next.fast-refresh-full-reload",
            pattern: "^warn  - Fast Refresh had to perform a full reload\\.",
            flags: "",
            methods: ["warn"],
            action: "drop",
            framework: "next",
            tags: ["hmr"],
            note: "Full-reload notice after large edits; expected behaviour, not an error."
        },
        {
            id: "next.telemetry-notice",
            pattern: "Attention: Next\\.js now collects completely anonymous telemetry",
            flags: "i",
            methods: ["log", "info", "warn"],
            action: "drop",
            framework: "next",
            tags: ["telemetry"],
            note: "One-time telemetry opt-in notice printed on first run."
        },
        {
            id: "next.telemetry-disabled",
            pattern: "Next\\.js telemetry is (completely anonymous|disabled)",
            flags: "i",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["telemetry"]
        },
        {
            id: "next.experimental-feature-warning",
            pattern: "^warn  - You have enabled experimental feature",
            flags: "",
            methods: ["warn"],
            action: "drop",
            framework: "next",
            tags: ["config"],
            note: "Repeated on every startup when experimental flags are set."
        },
        {
            id: "next.image-config-warning",
            pattern: "^warn  - You are using `next/image` with",
            flags: "",
            methods: ["warn"],
            action: "drop",
            framework: "next",
            tags: ["config"],
            note: "Image-component configuration hints that repeat on every hot reload."
        },
        {
            id: "next.duplicate-page-warning",
            pattern: "^warn  - Duplicate page detected",
            flags: "",
            methods: ["warn"],
            action: "drop",
            framework: "next",
            tags: ["routing"],
            note: "Pages-router duplicate-route warning shown during development rebuilds."
        },
        {
            id: "next.webpack-hmr-connected",
            pattern: "\\[HMR\\] connected",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["hmr"],
            note: "Browser-side webpack HMR connection message injected into the console."
        },
        {
            id: "next.webpack-hmr-waiting",
            pattern: "\\[HMR\\] Waiting for update signal from WDS\\.\\.\\.",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "next",
            tags: ["hmr"]
        },
        {
            id: "next.router-prefetch-info",
            pattern: "^\\[next\\] prefetch",
            flags: "i",
            methods: ["log", "debug"],
            action: "drop",
            framework: "next",
            tags: ["router"],
            note: "Router prefetch debug lines visible when NEXT_PUBLIC_* debug flags are set."
        }
    ]
};
