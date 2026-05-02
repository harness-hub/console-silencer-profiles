import { normalizeProfile } from "./profile";
import type { FilterProfile, FilterRule, GenerateProfileOptions, GenerateRuleSeed } from "./types";

function escapeLiteralToRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseObservedLines(logContent: string): string[] {
  return logContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function countObservedLines(lines: string[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const line of lines) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }

  return counts;
}

function buildRuleSeeds(logContent: string, minCount: number): GenerateRuleSeed[] {
  const counts = countObservedLines(parseObservedLines(logContent));
  const seeds: GenerateRuleSeed[] = [];

  for (const [rawLine, count] of counts.entries()) {
    if (count >= minCount) {
      seeds.push({ rawLine, count });
    }
  }

  seeds.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }

    return a.rawLine.localeCompare(b.rawLine);
  });

  return seeds;
}

function ruleSeedsToRules(seeds: GenerateRuleSeed[]): FilterRule[] {
  return seeds.map((seed, index) => ({
    id: `generated.${index + 1}`,
    pattern: `^${escapeLiteralToRegex(seed.rawLine)}$`,
    flags: "",
    methods: ["log"],
    action: "drop"
  }));
}

export function generateProfile(options: GenerateProfileOptions): FilterProfile {
  const generatedRules = ruleSeedsToRules(buildRuleSeeds(options.logContent, options.minCount));
  const mergedRules = [...(options.presetRules ?? []), ...generatedRules];

  return normalizeProfile({
    version: "1",
    metadata: {
      name: options.name,
      description: options.presetName
        ? `Generated from logs with preset "${options.presetName}" (min-count=${options.minCount})`
        : `Generated from logs (min-count=${options.minCount})`
    },
    rules: mergedRules
  });
}
