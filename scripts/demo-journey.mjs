import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";

const ARTIFACTS = [
  "profiles/generated.json",
  "profiles/generated-devtools.txt",
  "profiles/imported.json"
];

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(" ")}`);
  }
}

function ensureParent(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
}

function cleanArtifacts() {
  for (const artifact of ARTIFACTS) {
    ensureParent(artifact);
    if (existsSync(artifact)) {
      rmSync(artifact);
    }
  }
}

function runFlow() {
  run("node", [
    "dist/cli/index.js",
    "generate",
    "--input",
    "fixtures/logs/sample-observed.log",
    "--output",
    "profiles/generated.json",
    "--preset",
    "react",
    "--min-count",
    "2"
  ]);

  run("node", [
    "dist/cli/index.js",
    "export-devtools",
    "--profile",
    "profiles/generated.json",
    "--out",
    "profiles/generated-devtools.txt"
  ]);

  run("node", [
    "dist/cli/index.js",
    "import-devtools",
    "--input",
    "profiles/generated-devtools.txt",
    "--name",
    "imported-react",
    "--out",
    "profiles/imported.json"
  ]);

  for (const artifact of ARTIFACTS) {
    if (!existsSync(artifact)) {
      throw new Error(`Expected artifact missing: ${artifact}`);
    }
  }
}

function sha256(filePath) {
  const hash = createHash("sha256");
  hash.update(readFileSync(filePath));
  return hash.digest("hex");
}

function snapshotHashes() {
  const hashes = {};
  for (const artifact of ARTIFACTS) {
    hashes[artifact] = sha256(artifact);
  }
  return hashes;
}

function assertHashesEqual(first, second) {
  for (const artifact of ARTIFACTS) {
    if (first[artifact] !== second[artifact]) {
      throw new Error(`Determinism check failed for ${artifact}`);
    }
  }
}

function main() {
  run("npm", ["run", "build"]);

  cleanArtifacts();
  runFlow();
  const first = snapshotHashes();

  runFlow();
  const second = snapshotHashes();

  assertHashesEqual(first, second);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
