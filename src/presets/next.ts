import type { PresetDefinition } from "../core/types";

export const nextPreset: PresetDefinition = {
  name: "next",
  rules: [
    {
      id: "next.ready-started-server",
      pattern: "^ready - started server on .*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "next.fast-refresh-full-reload",
      pattern: "^warn  - Fast Refresh had to perform a full reload\\..*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "next.experimental-feature-warning",
      pattern: "^warn  - You have enabled experimental feature.*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    }
  ]
};
