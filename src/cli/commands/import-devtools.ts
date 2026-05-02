import {
  buildImportedDevtoolsProfile,
  CspError,
  formatDevtoolsFilterListDiagnostics,
  normalizeProfile,
  parseDevtoolsFilterList,
  readTextFile,
  writeJsonFile
} from "../../core";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError(
      "INVALID_ARG",
      `Unknown flags for import-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`
    );
  }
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

  const parsedList = parseDevtoolsFilterList(readTextFile(inputPath));
  if (parsedList.diagnostics.length > 0) {
    throw new CspError(
      "DEVTOOLS_PARSE_FAILED",
      `Failed to parse DevTools filter list:\n${formatDevtoolsFilterListDiagnostics(parsedList.diagnostics)}`
    );
  }
  if (parsedList.rules.length === 0) {
    throw new CspError("DEVTOOLS_PARSE_FAILED", "No valid DevTools filter expressions were found in the input file");
  }

  const profile = normalizeProfile(buildImportedDevtoolsProfile(profileName, parsedList));

  writeJsonFile(outPath, profile);
}
