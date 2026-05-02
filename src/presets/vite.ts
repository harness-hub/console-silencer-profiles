import type { PresetDefinition } from "../core/types";

export const vitePreset: PresetDefinition = {
  name: "vite",
  rules: [
    {
      id: "vite.local-url",
      pattern: "^Local: http://.*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "vite.network-url",
      pattern: "^Network: http://.*$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    },
    {
      id: "vite-startup-ready",
      pattern: "^VITE v.*ready in .*ms$",
      flags: "",
      methods: ["warn"],
      action: "drop"
    }
  ]
};
