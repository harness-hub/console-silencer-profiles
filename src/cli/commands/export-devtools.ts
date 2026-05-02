import { CspError, parseProfileJson, readTextFile, writeTextFile } from "../../core";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError(
      "INVALID_ARG",
      `Unknown flags for export-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`
    );
  }
}

function profileToDevtoolsText(rawProfileJson: string): string {
  const profile = parseProfileJson(rawProfileJson);

  const profileName = profile.metadata.name ?? "unnamed-profile";
  const lines: string[] = ["# csp-devtools v1", `# profile: ${profileName}`];
  for (const rule of profile.rules) {
    lines.push(`${rule.pattern}\t${rule.flags}\t${rule.action}`);
  }

  return `${lines.join("\n")}\n`;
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

  const devtoolsText = profileToDevtoolsText(readTextFile(profilePath));
  writeTextFile(outPath, devtoolsText);
}
