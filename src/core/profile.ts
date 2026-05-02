import * as fs from "node:fs";
import * as path from "node:path";
import { compileRuleRegex } from "./matcher";
import { CspError } from "./types";
import type { FilterProfile, FilterProfileMetadata, FilterRule } from "./types";

const VALID_FLAG_CHARS = new Set(["d", "g", "i", "m", "s", "u", "v", "y"]);

function schemaPathFromCwd(): string {
  return path.resolve(process.cwd(), "schemas", "filter-profile.schema.json");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new CspError("SCHEMA_VALIDATION_FAILED", message);
  }
}

function assertSchemaReadable(): void {
  const schemaPath = schemaPathFromCwd();

  let rawSchema = "";
  try {
    rawSchema = fs.readFileSync(schemaPath, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("SCHEMA_READ_FAILED", `Unable to read schema at \"${schemaPath}\": ${reason}`);
  }

  try {
    JSON.parse(rawSchema);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("SCHEMA_PARSE_FAILED", `Unable to parse schema at \"${schemaPath}\": ${reason}`);
  }
}

function normalizeFlags(flags: string): string {
  const seen = new Set<string>();
  for (const flag of [...flags.trim()].sort()) {
    if (!VALID_FLAG_CHARS.has(flag)) {
      throw new CspError("INVALID_REGEX_FLAGS", `Invalid regex flag \"${flag}\" in \"${flags}\"`);
    }
    seen.add(flag);
  }
  return [...seen].join("");
}

function normalizeRule(rule: FilterRule, index: number): FilterRule {
  if (rule.action !== "suppress") {
    throw new CspError("SCHEMA_VALIDATION_FAILED", `Rule ${index}: action must be \"suppress\"`);
  }

  const normalized: FilterRule = {
    pattern: rule.pattern.trim(),
    flags: normalizeFlags(rule.flags),
    action: "suppress"
  };

  if (normalized.pattern.length === 0) {
    throw new CspError("SCHEMA_VALIDATION_FAILED", `Rule ${index}: pattern must be non-empty`);
  }

  compileRuleRegex(normalized.pattern, normalized.flags, `Rule ${index}`);

  return normalized;
}

function normalizeMetadata(metadata: FilterProfileMetadata): FilterProfileMetadata {
  const preset = metadata.preset === null ? null : metadata.preset.trim();

  assert(metadata.source === "generated" || metadata.source === "imported", "metadata.source must be generated or imported");
  assert(preset === null || preset.length > 0, "metadata.preset must be null or a non-empty string");
  assert(
    metadata.minCount === null || (Number.isInteger(metadata.minCount) && metadata.minCount >= 1),
    "metadata.minCount must be null or an integer >= 1"
  );

  return {
    source: metadata.source,
    preset,
    minCount: metadata.minCount
  };
}

function sortAndDedupeRules(rules: FilterRule[]): FilterRule[] {
  const map = new Map<string, FilterRule>();
  for (const rule of rules) {
    const key = `${rule.pattern}\t${rule.flags}\t${rule.action}`;
    if (!map.has(key)) {
      map.set(key, rule);
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.pattern !== b.pattern) {
      return a.pattern.localeCompare(b.pattern);
    }
    if (a.flags !== b.flags) {
      return a.flags.localeCompare(b.flags);
    }
    return a.action.localeCompare(b.action);
  });
}

function assertProfileInputShape(input: unknown): asserts input is FilterProfile {
  if (!input || typeof input !== "object") {
    throw new CspError("PROFILE_TYPE_FAILED", "Profile must be an object");
  }

  const profile = input as Record<string, unknown>;
  if (typeof profile.version !== "string") {
    throw new CspError("PROFILE_TYPE_FAILED", "Profile version must be a string");
  }
  if (typeof profile.name !== "string") {
    throw new CspError("PROFILE_TYPE_FAILED", "Profile name must be a string");
  }
  if (!profile.metadata || typeof profile.metadata !== "object") {
    throw new CspError("PROFILE_TYPE_FAILED", "Profile metadata must be an object");
  }
  if (!Array.isArray(profile.rules)) {
    throw new CspError("PROFILE_TYPE_FAILED", "Profile rules must be an array");
  }
}

function validateNormalizedProfile(profile: FilterProfile): void {
  assert(profile.version === "1", "version must be \"1\"");
  assert(profile.name.length >= 1, "name must be non-empty");
  assert(profile.name.length <= 120, "name must not exceed 120 characters");
}

export function normalizeProfile(input: FilterProfile): FilterProfile {
  assertSchemaReadable();
  assertProfileInputShape(input);

  const name = input.name.trim();
  const metadata = normalizeMetadata(input.metadata);
  const rules = sortAndDedupeRules(input.rules.map((rule, index) => normalizeRule(rule, index)));

  const normalized: FilterProfile = {
    version: "1",
    name,
    metadata,
    rules
  };

  validateNormalizedProfile(normalized);

  return normalized;
}

export function parseProfileJson(raw: string): FilterProfile {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("PROFILE_PARSE_FAILED", `Failed to parse profile JSON: ${reason}`);
  }

  return normalizeProfile(parsed as FilterProfile);
}
