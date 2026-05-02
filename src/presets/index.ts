import { CspError } from "../core/types";
import type { FilterRule, PresetDefinition } from "../core/types";
import { nextPreset } from "./next";
import { reactPreset } from "./react";
import { vitePreset } from "./vite";

const presetRegistry: Record<PresetDefinition["name"], PresetDefinition> = {
  next: nextPreset,
  react: reactPreset,
  vite: vitePreset
};

export function listPresetNames(): Array<PresetDefinition["name"]> {
  return Object.keys(presetRegistry).sort() as Array<PresetDefinition["name"]>;
}

export function getPresetOrThrow(name: string): PresetDefinition {
  const preset = presetRegistry[name as PresetDefinition["name"]];
  if (!preset) {
    const supported = listPresetNames().join(", ");
    throw new CspError("UNKNOWN_PRESET", `Unknown preset \"${name}\". Supported presets: ${supported}`);
  }

  return preset;
}

export function clonePresetRules(name: string): FilterRule[] {
  return getPresetOrThrow(name).rules.map((rule) => ({ ...rule }));
}
