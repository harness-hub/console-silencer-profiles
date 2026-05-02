import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const wrapperPath = "dist/cli/index.js";
const wrapper = `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");

const entry = resolve(__dirname, "../../src/cli/index.ts");
const args = ["--experimental-strip-types", entry, ...process.argv.slice(2)];
const result = spawnSync(process.execPath, args, { stdio: "inherit" });
process.exit(result.status === null ? 1 : result.status);
`;

mkdirSync(dirname(wrapperPath), { recursive: true });
writeFileSync(wrapperPath, wrapper, "utf8");
