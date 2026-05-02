import type { PresetDefinition } from "../core/types";

export const reactPreset: PresetDefinition = {
  name: "react",
  rules: [
    {
      pattern: '^Warning:.*Each child in a list should have a unique "key" prop\\.$',
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^Warning: ReactDOM\\.render is no longer supported in React 18\\..*$",
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^Download the React DevTools for a better development experience:.*$",
      flags: "",
      action: "suppress"
    }
  ]
};
