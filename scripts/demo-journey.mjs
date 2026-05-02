import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { mkdirSync, readFileSync, rmSync, statSync } from "node:fs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const inputLogPath = resolve(repoRoot, "fixtures/logs/demo-input.log");
const outputDir = resolve(repoRoot, "examples/demo-output");
const artifacts = {
  generatedProfile: resolve(outputDir, "generated.profile.json"),
  generatedDevtools: resolve(outputDir, "generated-devtools.txt"),
  importedProfile: resolve(outputDir, "imported.profile.json")
};

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8"
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    const details = [result.stdout?.trim(), result.stderr?.trim()].filter(Boolean).join("\n");
    const suffix = details.length > 0 ? `\n${details}` : "";
    throw new Error(`Command failed: ${command} ${args.join(" ")}${suffix}`);
  }
}

function ensureOutputDirectory() {
  mkdirSync(outputDir, { recursive: true });
}

function cleanArtifacts() {
  ensureOutputDirectory();

  for (const artifact of Object.values(artifacts)) {
    rmSync(artifact, { force: true });
  }
}

function assertNonEmptyFile(filePath, label) {
  let stats;

  try {
    stats = statSync(filePath);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Missing ${label}: ${filePath} (${reason})`);
  }

  if (!stats.isFile()) {
    throw new Error(`Expected ${label} to be a file: ${filePath}`);
  }

  if (stats.size < 1) {
    throw new Error(`Expected ${label} to be non-empty: ${filePath}`);
  }
}

function readJson(filePath, label) {
  assertNonEmptyFile(filePath, label);

  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse ${label}: ${reason}`);
  }
}

function readProfile(filePath, label) {
  const profile = readJson(filePath, label);

  if (!Array.isArray(profile.rules) || profile.rules.length === 0) {
    throw new Error(`Expected ${label} to contain at least one rule`);
  }

  return profile;
}

function readLogLines(filePath) {
  assertNonEmptyFile(filePath, "demo input log");

  return readFileSync(filePath, "utf8")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function compileRules(profile, label) {
  return profile.rules.map((rule, index) => {
    if (typeof rule.pattern !== "string" || typeof rule.flags !== "string") {
      throw new Error(`Expected ${label} rule ${index + 1} to include string pattern and flags`);
    }

    try {
      return new RegExp(rule.pattern, rule.flags);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to compile ${label} rule ${index + 1}: ${reason}`);
    }
  });
}

function countMatchedLines(lines, regexes) {
  return lines.filter((line) =>
    regexes.some((regex) => {
      regex.lastIndex = 0;
      return regex.test(line);
    })
  ).length;
}

function sha256(filePath) {
  const hash = createHash("sha256");
  hash.update(readFileSync(filePath));
  return hash.digest("hex");
}

function snapshotHashes() {
  return Object.fromEntries(Object.entries(artifacts).map(([name, filePath]) => [name, sha256(filePath)]));
}

function assertHashesEqual(first, second) {
  for (const name of Object.keys(artifacts)) {
    if (first[name] !== second[name]) {
      throw new Error(`Determinism check failed for ${name}`);
    }
  }
}

function runFlow() {
  cleanArtifacts();

  run("node", [
    "dist/cli/index.js",
    "generate",
    "--input",
    inputLogPath,
    "--output",
    artifacts.generatedProfile,
    "--min-count",
    "2"
  ]);
  const generatedProfile = readProfile(artifacts.generatedProfile, "generated profile");

  run("node", [
    "dist/cli/index.js",
    "export-devtools",
    "--profile",
    artifacts.generatedProfile,
    "--out",
    artifacts.generatedDevtools
  ]);
  assertNonEmptyFile(artifacts.generatedDevtools, "generated DevTools filter list");

  run("node", [
    "dist/cli/index.js",
    "import-devtools",
    "--input",
    artifacts.generatedDevtools,
    "--name",
    "demo-roundtrip",
    "--out",
    artifacts.importedProfile
  ]);
  const importedProfile = readProfile(artifacts.importedProfile, "imported profile");

  const estimatedNoiseLinesMatched = countMatchedLines(readLogLines(inputLogPath), compileRules(importedProfile, "imported profile"));

  return {
    generatedProfile,
    estimatedNoiseLinesMatched,
    hashes: snapshotHashes()
  };
}

function main() {
  ensureOutputDirectory();
  run("npm", ["run", "--silent", "build:cli"]);

  const firstRun = runFlow();
  const secondRun = runFlow();

  assertHashesEqual(firstRun.hashes, secondRun.hashes);

  console.log(
    `rules_generated=${secondRun.generatedProfile.rules.length} estimated_noise_lines_matched=${secondRun.estimatedNoiseLinesMatched}`
  );
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
