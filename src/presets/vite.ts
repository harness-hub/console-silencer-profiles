import type { PresetDefinition } from "../core/types";

export const vitePreset: PresetDefinition = {
  name: "vite",
  rules: [
    {
      pattern: "^Local: http://.*$",
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^Network: http://.*$",
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^VITE v.*ready in .*ms$",
      flags: "",
      action: "suppress"
    }
  ]
};
