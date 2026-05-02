"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runExportDevtoolsCommand = runExportDevtoolsCommand;
const core_1 = require("../../core");
function assertNoUnknownFlags(args, allowed) {
    const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
        throw new core_1.CspError("INVALID_ARG", `Unknown flags for export-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`);
    }
}
function profileToDevtoolsText(rawProfileJson) {
    const profile = (0, core_1.parseProfileJson)(rawProfileJson);
    const profileName = profile.metadata.name ?? "unnamed-profile";
    const lines = ["# csp-devtools v1", `# profile: ${profileName}`];
    for (const rule of profile.rules) {
        lines.push(`${rule.pattern}\t${rule.flags}\t${rule.action}`);
    }
    return `${lines.join("\n")}\n`;
}
function runExportDevtoolsCommand(args) {
    assertNoUnknownFlags(args, ["profile", "out"]);
    const profilePath = args.profile;
    const outPath = args.out;
    if (!profilePath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --profile <profile.json>");
    }
    if (!outPath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --out <txt-file>");
    }
    const devtoolsText = profileToDevtoolsText((0, core_1.readTextFile)(profilePath));
    (0, core_1.writeTextFile)(outPath, devtoolsText);
}
