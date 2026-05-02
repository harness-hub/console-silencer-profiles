import { CspError, normalizeProfile, readTextFile, writeJsonFile } from "../../core";
import type { FilterRule } from "../../core";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError(
      "INVALID_ARG",
      `Unknown flags for import-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`
    );
  }
}

function parseDevtoolsText(raw: string): FilterRule[] {
  const rules: FilterRule[] = [];

  const lines = raw.split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const parts = line.split("\t");
    if (parts.length !== 3) {
      throw new CspError(
        "DEVTOOLS_PARSE_FAILED",
        `Line ${index + 1} must be \"pattern<TAB>flags<TAB>action\"`
      );
    }

    const [patternRaw, flagsRaw, actionRaw] = parts;
    const pattern = patternRaw.trim();
    const flags = flagsRaw.trim();
    const action = actionRaw.trim();

    if (!pattern) {
      throw new CspError("DEVTOOLS_PARSE_FAILED", `Line ${index + 1} has empty pattern`);
    }

    if (action !== "suppress" && action !== "drop" && action !== "dim" && action !== "tag") {
      throw new CspError("DEVTOOLS_PARSE_FAILED", `Line ${index + 1} has invalid action \"${action}\"`);
    }

    const mappedAction: FilterRule["action"] = action === "suppress" ? "drop" : action;
    rules.push({ id: `imported.${index + 1}`, pattern, flags, methods: ["log"], action: mappedAction });
  });

  return rules;
}

export function runImportDevtoolsCommand(args: Record<string, string>): void {
  assertNoUnknownFlags(args, ["input", "name", "out"]);

  const inputPath = args.input;
  const profileName = args.name;
  const outPath = args.out;

  if (!inputPath) {
    throw new CspError("INVALID_ARG", "Missing required --input <txt-file>");
  }
  if (!profileName) {
    throw new CspError("INVALID_ARG", "Missing required --name <profile-name>");
  }
  if (!outPath) {
    throw new CspError("INVALID_ARG", "Missing required --out <profile.json>");
  }

  const profile = normalizeProfile({
    version: "1",
    metadata: {
      name: profileName,
      description: "Imported from DevTools text format"
    },
    rules: parseDevtoolsText(readTextFile(inputPath))
  });

  writeJsonFile(outPath, profile);
}
