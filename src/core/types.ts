export type ProfileVersion = "1";

export type RuleAction = "suppress";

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
  pattern: string;
  flags: string;
  action: RuleAction;
}

export interface FilterProfileMetadata {
  source: "generated" | "imported";
  preset: string | null;
  minCount: number | null;
}

export interface FilterProfile {
  version: ProfileVersion;
  name: string;
  metadata: FilterProfileMetadata;
  rules: FilterRule[];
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

export class CspError extends Error {
  code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "CspError";
    this.code = code;
  }
}
