export type ProfileVersion = "1";
export const PROFILE_VERSION: ProfileVersion = "1";

export const CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"] as const;
export type ConsoleMethod = (typeof CONSOLE_METHODS)[number];

export const RULE_ACTIONS = ["drop", "dim", "tag"] as const;
export type RuleAction = (typeof RULE_ACTIONS)[number];

export type ErrorCode =
  | "INVALID_COMMAND"
  | "INVALID_ARG"
  | "UNKNOWN_PRESET"
  | "IO_READ_FAILED"
  | "IO_WRITE_FAILED"
  | "PROFILE_PARSE_FAILED"
  | "PROFILE_TYPE_FAILED"
  | "SCHEMA_READ_FAILED"
  | "SCHEMA_PARSE_FAILED"
  | "SCHEMA_VALIDATION_FAILED"
  | "INVALID_REGEX_FLAGS"
  | "REGEX_COMPILE_FAILED"
  | "DEVTOOLS_PARSE_FAILED";

export interface FilterRule {
  id: string;
  pattern: string;
  flags: string;
  methods: ConsoleMethod[];
  action: RuleAction;
  tags?: string[];
  framework?: string;
  note?: string;
}

export interface FilterProfileMetadata {
  name?: string;
  description?: string;
  source?: string;
}

export interface FilterProfile {
  version: ProfileVersion;
  metadata: FilterProfileMetadata;
  rules: FilterRule[];
}

export type ProfileValidationIssueCode = "SCHEMA_VALIDATION_FAILED" | "REGEX_COMPILE_FAILED";

export interface ProfileValidationIssue {
  code: ProfileValidationIssueCode;
  message: string;
  path: string;
  ruleIndex?: number;
  ruleId?: string;
}

export interface ProfileValidationResult {
  valid: boolean;
  errors: string[];
  issues: ProfileValidationIssue[];
}

export interface PresetDefinition {
  name: "react" | "next" | "vite";
  rules: FilterRule[];
}

export interface GenerateProfileOptions {
  name: string;
  logContent: string;
  minCount: number;
  presetRules?: FilterRule[];
  presetName?: string;
}

export interface GenerateRuleSeed {
  rawLine: string;
  count: number;
}

export type ValidateProfileObject = (obj: unknown) => ProfileValidationResult;
export type LoadProfileObject = (obj: unknown) => FilterProfile;
export type NormalizeProfile = (profile: FilterProfile) => FilterProfile;

export class CspError extends Error {
  code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "CspError";
    this.code = code;
  }
}
