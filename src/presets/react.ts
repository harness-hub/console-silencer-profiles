import type { PresetDefinition } from "../core/types";

export const reactPreset: PresetDefinition = {
  name: "react",
  rules: [
    {
      id: "react.list-key-warning",
      pattern: '^Warning:.*Each child in a list should have a unique "key" prop\\.$',
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "react.reactdom-render-18",
      pattern: "^Warning: ReactDOM\\.render is no longer supported in React 18\\..*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "react.devtools-prompt",
      pattern: "^Download the React DevTools for a better development experience:.*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    }
  ]
};
