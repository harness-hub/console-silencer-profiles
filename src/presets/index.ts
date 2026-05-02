import { CspError } from "../core/types";
import type { FilterProfile, FilterRule } from "../core/types";
import { nextPreset } from "./next";
import { reactPreset } from "./react";
import { vitePreset } from "./vite";

const registry = {
  react: reactPreset,
  next: nextPreset,
  vite: vitePreset
} satisfies Record<string, FilterProfile>;

export const presetRegistry: Readonly<typeof registry> = registry;

export type PresetName = keyof typeof presetRegistry;

function hasPresetName(name: string): name is PresetName {
  return Object.prototype.hasOwnProperty.call(presetRegistry, name);
}

function cloneRule(rule: FilterRule): FilterRule {
  return {
    id: rule.id,
    pattern: rule.pattern,
    flags: rule.flags,
    methods: [...rule.methods],
    action: rule.action,
    ...(rule.tags !== undefined && { tags: [...rule.tags] }),
    ...(rule.framework !== undefined && { framework: rule.framework }),
    ...(rule.note !== undefined && { note: rule.note }),
  };
}

function cloneProfile(profile: FilterProfile): FilterProfile {
  return {
    version: profile.version,
    metadata: { ...profile.metadata },
    rules: profile.rules.map(cloneRule),
  };
}

export function listPresetNames(): PresetName[] {
  return Object.keys(presetRegistry).sort() as PresetName[];
}

export function getPreset(name: string): FilterProfile | undefined {
  return hasPresetName(name) ? cloneProfile(presetRegistry[name]) : undefined;
}

export function getPresetOrThrow(name: string): FilterProfile {
  if (!hasPresetName(name)) {
    const supported = listPresetNames().join(", ");
    throw new CspError("UNKNOWN_PRESET", `Unknown preset "${name}". Supported presets: ${supported}`);
  }

  return cloneProfile(presetRegistry[name]);
}

export function clonePresetRules(name: string): FilterRule[] {
  return getPresetOrThrow(name).rules;
}
