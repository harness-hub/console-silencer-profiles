import { normalizeProfile } from "./profile";
import { CspError } from "./types";
import type { FilterProfile, FilterRule, GenerateProfileOptions } from "./types";

type VolatileTokenKind = "number" | "hex" | "uuid";

type PatternFragment =
  | { kind: "text"; value: string }
  | { kind: "token"; token: VolatileTokenKind };

interface GeneratedRuleCluster {
  pattern: string;
  count: number;
}

const NUMBER_SOURCE = "[+-]?\\d+(?:\\.\\d+)?";
const HEX_SOURCE = "(?:0x)?[A-Fa-f0-9]{6,}";
const UUID_SOURCE = "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const TOKEN_MATCHER_SOURCE = `${UUID_SOURCE}|0x[A-Fa-f0-9]{4,}|(?=[A-Fa-f0-9]{6,})(?=[A-Fa-f0-9]*[A-Fa-f])[A-Fa-f0-9]+|${NUMBER_SOURCE}`;

function escapeLiteralToRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseObservedLines(logContent: string): string[] {
  return logContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function classifyToken(token: string): VolatileTokenKind {
  if (new RegExp(`^${UUID_SOURCE}$`).test(token)) {
    return "uuid";
  }
  if (/^0x[A-Fa-f0-9]{4,}$/.test(token) || (/^[A-Fa-f0-9]{6,}$/.test(token) && /[A-Fa-f]/.test(token))) {
    return "hex";
  }

  return "number";
}

function appendTextFragment(fragments: PatternFragment[], value: string): void {
  if (value.length === 0) {
    return;
  }

  const previous = fragments[fragments.length - 1];
  if (previous?.kind === "text") {
    previous.value += value;
    return;
  }

  fragments.push({ kind: "text", value });
}

function tokenizeLine(rawLine: string): PatternFragment[] {
  const matcher = new RegExp(TOKEN_MATCHER_SOURCE, "g");
  const fragments: PatternFragment[] = [];
  let lastIndex = 0;

  for (let match = matcher.exec(rawLine); match !== null; match = matcher.exec(rawLine)) {
    const matchedToken = match[0];
    const startIndex = match.index;

    appendTextFragment(fragments, rawLine.slice(lastIndex, startIndex));
    fragments.push({ kind: "token", token: classifyToken(matchedToken) });
    lastIndex = startIndex + matchedToken.length;
  }

  appendTextFragment(fragments, rawLine.slice(lastIndex));
  return fragments;
}

function textFragmentToRegex(value: string): string {
  return value
    .split(/(\s+)/)
    .filter((part) => part.length > 0)
    .map((part) => (/^\s+$/.test(part) ? "\\s+" : escapeLiteralToRegex(part)))
    .join("");
}

function tokenToRegex(token: VolatileTokenKind): string {
  switch (token) {
    case "uuid":
      return UUID_SOURCE;
    case "hex":
      return HEX_SOURCE;
    case "number":
    default:
      return NUMBER_SOURCE;
  }
}

function fragmentsToPattern(fragments: PatternFragment[]): string {
  return `^${fragments
    .map((fragment) => (fragment.kind === "text" ? textFragmentToRegex(fragment.value) : tokenToRegex(fragment.token)))
    .join("")}$`;
}

function buildGeneratedClusters(logContent: string, minCount: number): GeneratedRuleCluster[] {
  const lines = parseObservedLines(logContent);
  if (lines.length === 0) {
    throw new CspError("INVALID_ARG", "Input log file did not contain any non-empty log lines");
  }

  const counts = new Map<string, number>();

  for (const line of lines) {
    const pattern = fragmentsToPattern(tokenizeLine(line));
    counts.set(pattern, (counts.get(pattern) ?? 0) + 1);
  }

  const clusters = [...counts.entries()]
    .map(([pattern, count]) => ({ pattern, count }))
    .filter((cluster) => cluster.count >= minCount);

  clusters.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }

    return a.pattern.localeCompare(b.pattern);
  });

  return clusters;
}

function clustersToRules(clusters: GeneratedRuleCluster[]): FilterRule[] {
  return clusters.map((cluster, index) => ({
    id: `zz.generated.${String(index + 1).padStart(4, "0")}`,
    pattern: cluster.pattern,
    flags: "",
    methods: ["log"],
    action: "drop",
    note: `Generated from ${cluster.count} observed log lines.`
  }));
}

export function generateProfile(options: GenerateProfileOptions): FilterProfile {
  const generatedRules = clustersToRules(buildGeneratedClusters(options.logContent, options.minCount));

  if (generatedRules.length === 0) {
    throw new CspError(
      "INVALID_ARG",
      `Unable to generate rules: no repeated log patterns met --min-count ${options.minCount}`
    );
  }

  const mergedRules = [...(options.presetRules ?? []), ...generatedRules];

  return normalizeProfile({
    version: "1",
    metadata: {
      name: options.name,
      source: "generated",
      description: options.presetName
        ? `Generated ${generatedRules.length} rules from logs with preset "${options.presetName}" (min-count=${options.minCount})`
        : `Generated ${generatedRules.length} rules from logs (min-count=${options.minCount})`
    },
    rules: mergedRules
  });
}
