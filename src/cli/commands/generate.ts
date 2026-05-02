import * as path from "node:path";
import { CspError, generateProfile, readTextFile, writeJsonFile } from "../../core";
import { clonePresetRules } from "../../presets";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError("INVALID_ARG", `Unknown flags for generate: ${unknown.map((f) => `--${f}`).join(", ")}`);
  }
}

function parseMinCount(rawValue: string): number {
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new CspError("INVALID_ARG", `Expected --min-count to be an integer >= 1, received \"${rawValue}\"`);
  }
  return parsed;
}

export function runGenerateCommand(args: Record<string, string>): void {
  assertNoUnknownFlags(args, ["input", "output", "preset", "min-count"]);

  const inputPath = args.input;
  const outputPath = args.output;

  if (!inputPath) {
    throw new CspError("INVALID_ARG", "Missing required --input <log-file>");
  }
  if (!outputPath) {
    throw new CspError("INVALID_ARG", "Missing required --output <profile.json>");
  }

  const minCount = args["min-count"] ? parseMinCount(args["min-count"]) : 1;
  const presetName = args.preset;
  const presetRules = presetName ? clonePresetRules(presetName) : [];
  const profileName = path.basename(outputPath, path.extname(outputPath));

  const profile = generateProfile({
    name: profileName,
    logContent: readTextFile(inputPath),
    minCount,
    presetRules,
    presetName
  });

  writeJsonFile(outputPath, profile);
}
