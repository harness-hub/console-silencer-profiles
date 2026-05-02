"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runImportDevtoolsCommand = runImportDevtoolsCommand;
const core_1 = require("../../core");
function assertNoUnknownFlags(args, allowed) {
    const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
        throw new core_1.CspError("INVALID_ARG", `Unknown flags for import-devtools: ${unknown.map((f) => `--${f}`).join(", ")}`);
    }
}
function parseDevtoolsText(raw) {
    const rules = [];
    const lines = raw.split(/\r?\n/);
    lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) {
            return;
        }
        const parts = line.split("\t");
        if (parts.length !== 3) {
            throw new core_1.CspError("DEVTOOLS_PARSE_FAILED", `Line ${index + 1} must be \"pattern<TAB>flags<TAB>action\"`);
        }
        const [patternRaw, flagsRaw, actionRaw] = parts;
        const pattern = patternRaw.trim();
        const flags = flagsRaw.trim();
        const action = actionRaw.trim();
        if (!pattern) {
            throw new core_1.CspError("DEVTOOLS_PARSE_FAILED", `Line ${index + 1} has empty pattern`);
        }
        if (action !== "suppress" && action !== "drop" && action !== "dim" && action !== "tag") {
            throw new core_1.CspError("DEVTOOLS_PARSE_FAILED", `Line ${index + 1} has invalid action \"${action}\"`);
        }
        const mappedAction = action === "suppress" ? "drop" : action;
        rules.push({ id: `imported.${index + 1}`, pattern, flags, methods: ["log"], action: mappedAction });
    });
    return rules;
}
function runImportDevtoolsCommand(args) {
    assertNoUnknownFlags(args, ["input", "name", "out"]);
    const inputPath = args.input;
    const profileName = args.name;
    const outPath = args.out;
    if (!inputPath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --input <txt-file>");
    }
    if (!profileName) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --name <profile-name>");
    }
    if (!outPath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --out <profile.json>");
    }
    const profile = (0, core_1.normalizeProfile)({
        version: "1",
        metadata: {
            name: profileName,
            description: "Imported from DevTools text format"
        },
        rules: parseDevtoolsText((0, core_1.readTextFile)(inputPath))
    });
    (0, core_1.writeJsonFile)(outPath, profile);
}
