import type { PresetDefinition } from "../core/types";

export const nextPreset: PresetDefinition = {
  name: "next",
  rules: [
    {
      pattern: "^ready - started server on .*$",
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^warn  - Fast Refresh had to perform a full reload\\..*$",
      flags: "",
      action: "suppress"
    },
    {
      pattern: "^warn  - You have enabled experimental feature.*$",
      flags: "",
      action: "suppress"
    }
  ]
};
