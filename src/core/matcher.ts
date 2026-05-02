import { CspError } from "./types";

export function compileRuleRegex(pattern: string, flags: string, context: string): RegExp {
  try {
    return new RegExp(pattern, flags);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError(
      "REGEX_COMPILE_FAILED",
      `${context}: failed to compile regex /${pattern}/${flags} (${reason})`
    );
  }
}
