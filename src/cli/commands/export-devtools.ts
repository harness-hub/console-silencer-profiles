import { CspError, parseProfileJson, readTextFile, serializeDevtoolsFilterList, writeTextFile } from "../../core";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError(
      "INVALID_ARG",
      `Unknown flags for export-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`
    );
  }
}

export function runExportDevtoolsCommand(args: Record<string, string>): void {
  assertNoUnknownFlags(args, ["profile", "out"]);

  const profilePath = args.profile;
  const outPath = args.out;

  if (!profilePath) {
    throw new CspError("INVALID_ARG", "Missing required --profile <profile.json>");
  }
  if (!outPath) {
    throw new CspError("INVALID_ARG", "Missing required --out <txt-file>");
  }

  const devtoolsText = serializeDevtoolsFilterList(parseProfileJson(readTextFile(profilePath)));
  writeTextFile(outPath, devtoolsText);
}
