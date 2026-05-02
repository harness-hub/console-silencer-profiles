import * as fs from "node:fs";
import * as path from "node:path";
import { CspError, generateProfile, readTextFile, writeJsonFile } from "../../core";
import { clonePresetRules } from "../../presets";

function assertNoUnknownFlags(args: Record<string, string>, allowed: string[]): void {
  const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new CspError("INVALID_ARG", `Unknown flags for generate: ${unknown.map((flag) => `--${flag}`).join(", ")}`);
  }
}

function parseMinCount(rawValue: string): number {
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new CspError("INVALID_ARG", `Expected --min-count to be an integer >= 1, received "${rawValue}"`);
  }
  return parsed;
}

function assertReadableInputFile(filePath: string): void {
  try {
    const stats = fs.statSync(filePath);
    if (!stats.isFile()) {
      throw new CspError("IO_READ_FAILED", `Input log file "${filePath}" is not a file`);
    }

    fs.accessSync(filePath, fs.constants.R_OK);
  } catch (error) {
    if (error instanceof CspError) {
      throw error;
    }

    const reason = error instanceof Error ? error.message : String(error);
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;

    if (code === "ENOENT") {
      throw new CspError("IO_READ_FAILED", `Input log file "${filePath}" does not exist`);
    }
    if (code === "EACCES") {
      throw new CspError("IO_READ_FAILED", `Input log file "${filePath}" is not readable`);
    }

    throw new CspError("IO_READ_FAILED", `Failed to access input log file "${filePath}": ${reason}`);
  }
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

  assertReadableInputFile(inputPath);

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
