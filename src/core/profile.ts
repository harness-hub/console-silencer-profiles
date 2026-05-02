import { compileRuleRegex } from "./matcher";
import { validateProfileSchemaObject } from "./schema";
import { CspError } from "./types";
import { CONSOLE_METHODS, PROFILE_VERSION } from "./types";
import type {
  FilterProfile,
  FilterRule,
  ProfileValidationIssue,
  ProfileValidationResult
} from "./types";

const VALID_FLAG_CHARS = ["d", "g", "i", "m", "s", "u", "v", "y"] as const;

const VALID_FLAG_SET = new Set<string>(VALID_FLAG_CHARS);
const VALID_METHOD_SET = new Set<string>(CONSOLE_METHODS);

function toTrimmedString(value: string | undefined): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)];
}

function normalizeFlags(flags: string): string {
  const normalized = sortedUnique(
    flags
      .trim()
      .split("")
      .filter((flag) => VALID_FLAG_SET.has(flag))
  );

  normalized.sort(
    (a, b) =>
      VALID_FLAG_CHARS.indexOf(a as (typeof VALID_FLAG_CHARS)[number]) -
      VALID_FLAG_CHARS.indexOf(b as (typeof VALID_FLAG_CHARS)[number])
  );

  return normalized.join("");
}

function normalizeMethods(methods: FilterRule["methods"]): FilterRule["methods"] {
  const normalized = sortedUnique(methods.filter((method) => VALID_METHOD_SET.has(method))) as FilterRule["methods"];
  normalized.sort((a, b) => CONSOLE_METHODS.indexOf(a) - CONSOLE_METHODS.indexOf(b));
  return normalized;
}

function normalizeTags(tags: string[] | undefined): string[] | undefined {
  if (!tags) {
    return undefined;
  }

  const normalized = sortedUnique(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0));
  normalized.sort((a, b) => a.localeCompare(b));

  return normalized.length > 0 ? normalized : undefined;
}

function normalizeMetadata(metadata: FilterProfile["metadata"]): FilterProfile["metadata"] {
  const name = toTrimmedString(metadata.name);
  const description = toTrimmedString(metadata.description);
  const source = toTrimmedString(metadata.source);

  return {
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    ...(source ? { source } : {})
  };
}

function normalizeRule(rule: FilterRule): FilterRule {
  const normalized: FilterRule = {
    id: rule.id.trim(),
    pattern: rule.pattern.trim(),
    flags: normalizeFlags(rule.flags),
    methods: normalizeMethods(rule.methods),
    action: rule.action
  };

  const tags = normalizeTags(rule.tags);
  if (tags) {
    normalized.tags = tags;
  }

  const framework = toTrimmedString(rule.framework);
  if (framework) {
    normalized.framework = framework;
  }

  const note = toTrimmedString(rule.note);
  if (note) {
    normalized.note = note;
  }

  return normalized;
}

function ruleKey(rule: FilterRule): string {
  return [
    rule.id,
    rule.pattern,
    rule.flags,
    rule.action,
    rule.methods.join(","),
    (rule.tags ?? []).join(","),
    rule.framework ?? "",
    rule.note ?? ""
  ].join("\t");
}

function sortAndDedupeRules(rules: FilterRule[]): FilterRule[] {
  const map = new Map<string, FilterRule>();

  for (const rule of rules) {
    const key = ruleKey(rule);
    if (!map.has(key)) {
      map.set(key, rule);
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.id !== b.id) return a.id.localeCompare(b.id);
    if (a.pattern !== b.pattern) return a.pattern.localeCompare(b.pattern);
    if (a.flags !== b.flags) return a.flags.localeCompare(b.flags);
    if (a.action !== b.action) return a.action.localeCompare(b.action);

    const methodCmp = a.methods.join(",").localeCompare(b.methods.join(","));
    if (methodCmp !== 0) return methodCmp;

    const tagCmp = (a.tags ?? []).join(",").localeCompare((b.tags ?? []).join(","));
    if (tagCmp !== 0) return tagCmp;

    const frameworkCmp = (a.framework ?? "").localeCompare(b.framework ?? "");
    if (frameworkCmp !== 0) return frameworkCmp;

    return (a.note ?? "").localeCompare(b.note ?? "");
  });
}

function collectRegexIssues(profile: FilterProfile): ProfileValidationIssue[] {
  const issues: ProfileValidationIssue[] = [];

  for (const [index, rule] of profile.rules.entries()) {
    const ruleId = rule.id.trim();

    try {
      compileRuleRegex(rule.pattern, rule.flags, `Rule ${index + 1}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      issues.push({
        code: "REGEX_COMPILE_FAILED",
        path: `/rules/${index}`,
        ruleIndex: index,
        ...(ruleId.length > 0 ? { ruleId } : {}),
        message
      });
    }
  }

  return issues;
}

export function validateProfileObject(obj: unknown): ProfileValidationResult {
  const schemaResult = validateProfileSchemaObject(obj);
  if (!schemaResult.valid) {
    return schemaResult;
  }

  const profile = obj as FilterProfile;
  const regexIssues = collectRegexIssues(profile);

  if (regexIssues.length > 0) {
    return {
      valid: false,
      issues: regexIssues,
      errors: regexIssues.map((issue) => `${issue.path}: ${issue.message}`)
    };
  }

  return { valid: true, errors: [], issues: [] };
}

export function normalizeProfile(input: FilterProfile): FilterProfile {
  return {
    version: PROFILE_VERSION,
    metadata: normalizeMetadata(input.metadata),
    rules: sortAndDedupeRules(input.rules.map((rule) => normalizeRule(rule)))
  };
}

export function loadProfileObject(obj: unknown): FilterProfile {
  const validation = validateProfileObject(obj);

  if (!validation.valid) {
    const hasRegexIssue = validation.issues.some((issue) => issue.code === "REGEX_COMPILE_FAILED");
    const code = hasRegexIssue ? "REGEX_COMPILE_FAILED" : "SCHEMA_VALIDATION_FAILED";

    throw new CspError(code, `Profile validation failed:\n${validation.errors.map((error) => `- ${error}`).join("\n")}`);
  }

  return normalizeProfile(obj as FilterProfile);
}

export function parseProfileJson(raw: string): FilterProfile {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("PROFILE_PARSE_FAILED", `Failed to parse profile JSON: ${reason}`);
  }

  return loadProfileObject(parsed);
}
