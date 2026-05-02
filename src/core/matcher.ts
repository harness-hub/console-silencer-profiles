import { CspError } from "./types";
import type { ConsoleMethod, FilterProfile, FilterProfileMetadata, FilterRule, RuleAction } from "./types";

export interface LogEvent {
  method: ConsoleMethod;
  message: string;
}

export interface MatcherCompileError {
  code: "REGEX_COMPILE_FAILED";
  message: string;
  path: string;
  ruleIndex: number;
  ruleId?: string;
  pattern: string;
  flags: string;
}

export interface CompiledRule extends FilterRule {
  ruleIndex: number;
  regex: RegExp;
}

export interface CompiledProfile {
  version: FilterProfile["version"];
  metadata: FilterProfileMetadata;
  rules: CompiledRule[];
  errors: MatcherCompileError[];
}

export type LogEventAction = RuleAction | "allow";

export interface LogEventEvaluationResult {
  matched: boolean;
  action: LogEventAction;
  ruleId?: string;
  tags?: string[];
}

interface RegexCompileFailure {
  message: string;
}

function buildRegexCompileMessage(pattern: string, flags: string, context: string, reason: string): string {
  return `${context}: failed to compile regex /${pattern}/${flags} (${reason})`;
}

function tryCompileRuleRegex(
  pattern: string,
  flags: string,
  context: string
): { regex: RegExp; error?: undefined } | { regex?: undefined; error: RegexCompileFailure } {
  try {
    return {
      regex: new RegExp(pattern, flags)
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      error: {
        message: buildRegexCompileMessage(pattern, flags, context, reason)
      }
    };
  }
}

function toCompileError(rule: FilterRule, ruleIndex: number, message: string): MatcherCompileError {
  const trimmedRuleId = rule.id.trim();

  return {
    code: "REGEX_COMPILE_FAILED",
    message,
    path: `/rules/${ruleIndex}`,
    ruleIndex,
    ...(trimmedRuleId.length > 0 ? { ruleId: trimmedRuleId } : {}),
    pattern: rule.pattern,
    flags: rule.flags
  };
}

export function compileRuleRegex(pattern: string, flags: string, context: string): RegExp {
  const result = tryCompileRuleRegex(pattern, flags, context);
  if (result.error) {
    throw new CspError("REGEX_COMPILE_FAILED", result.error.message);
  }

  return result.regex;
}

export function compileProfile(profile: FilterProfile): CompiledProfile {
  const rules: CompiledRule[] = [];
  const errors: MatcherCompileError[] = [];

  for (const [ruleIndex, rule] of profile.rules.entries()) {
    const context = `Rule ${ruleIndex + 1}`;
    const result = tryCompileRuleRegex(rule.pattern, rule.flags, context);

    if (result.error) {
      errors.push(toCompileError(rule, ruleIndex, result.error.message));
      continue;
    }

    rules.push({
      ...rule,
      tags: rule.tags ? [...rule.tags] : undefined,
      ruleIndex,
      regex: result.regex
    });
  }

  return {
    version: profile.version,
    metadata: { ...profile.metadata },
    rules,
    errors
  };
}

export function evaluateLogEvent(compiledProfile: CompiledProfile, event: LogEvent): LogEventEvaluationResult {
  for (const rule of compiledProfile.rules) {
    if (!rule.methods.includes(event.method)) {
      continue;
    }

    rule.regex.lastIndex = 0;
    if (!rule.regex.test(event.message)) {
      continue;
    }

    return {
      matched: true,
      action: rule.action,
      ...(rule.id.length > 0 ? { ruleId: rule.id } : {}),
      ...(rule.tags && rule.tags.length > 0 ? { tags: [...rule.tags] } : {})
    };
  }

  return {
    matched: false,
    action: "allow"
  };
}
