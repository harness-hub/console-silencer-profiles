"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reactPreset = void 0;
exports.reactPreset = {
    version: "1",
    metadata: {
        name: "react",
        description: "Suppresses common React dev-only noise: DevTools prompts, deprecation notices for legacy APIs, and strict-mode chatter that is non-actionable during day-to-day development."
    },
    rules: [
        {
            id: "react.devtools-prompt",
            pattern: "^Download the React DevTools for a better development experience:",
            flags: "",
            methods: ["log", "info"],
            action: "drop",
            framework: "react",
            tags: ["devtools", "noise"],
            note: "Emitted on every page load in development; safe to silence in all environments."
        },
        {
            id: "react.reactdom-render-deprecated",
            pattern: "^Warning: ReactDOM\\.render is no longer supported in React 18\\.",
            flags: "",
            methods: ["error"],
            action: "drop",
            framework: "react",
            tags: ["deprecation"],
            note: "Informational deprecation notice; does not indicate a runtime failure."
        },
        {
            id: "react.act-not-wrapped",
            pattern: "^Warning: An update to \\S+ inside a test was not wrapped in act\\(",
            flags: "",
            methods: ["error"],
            action: "drop",
            framework: "react",
            tags: ["testing"],
            note: "High-volume advisory during async test migration; not indicative of test failures when tests pass."
        },
        {
            id: "react.legacy-context-api",
            pattern: "^Warning: Legacy context API has been detected within a strict-mode tree\\.",
            flags: "",
            methods: ["error"],
            action: "drop",
            framework: "react",
            tags: ["deprecation", "strict-mode"],
            note: "Fires once per class still using the old context API; informational during incremental migration."
        },
        {
            id: "react.finddomnode-strict-mode",
            pattern: "^Warning: findDOMNode is deprecated in StrictMode\\.",
            flags: "",
            methods: ["error"],
            action: "drop",
            framework: "react",
            tags: ["deprecation", "strict-mode"],
            note: "Emitted for every third-party component using findDOMNode inside a StrictMode tree."
        },
        {
            id: "react.unknown-prop-on-dom",
            pattern: "^Warning: React does not recognize the `[^`]+` prop on a DOM element\\.",
            flags: "",
            methods: ["error"],
            action: "drop",
            framework: "react",
            tags: ["props"],
            note: "Fires when libraries forward non-HTML props to DOM elements; typically a library concern, not an app bug."
        },
        {
            id: "react.unsafe-lifecycle-rename",
            pattern: "^Warning: componentWill(?:Mount|ReceiveProps|Update) has been renamed",
            flags: "",
            methods: ["warn", "error"],
            action: "drop",
            framework: "react",
            tags: ["deprecation", "lifecycle"],
            note: "Lifecycle rename advisory emitted for every legacy class component on mount during migration."
        },
        {
            id: "react.strict-mode-unsafe-lifecycle",
            pattern: "^Warning: Using UNSAFE_componentWill(?:Mount|ReceiveProps|Update) in strict mode is not recommended\\.",
            flags: "",
            methods: ["warn", "error"],
            action: "drop",
            framework: "react",
            tags: ["strict-mode", "lifecycle"],
            note: "Strict mode advisory for UNSAFE_ lifecycle methods in third-party or legacy class components."
        }
    ]
};
