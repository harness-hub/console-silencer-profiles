"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGenerateCommand = runGenerateCommand;
const path = __importStar(require("node:path"));
const core_1 = require("../../core");
const presets_1 = require("../../presets");
function assertNoUnknownFlags(args, allowed) {
    const unknown = Object.keys(args).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
        throw new core_1.CspError("INVALID_ARG", `Unknown flags for generate: ${unknown.map((f) => `--${f}`).join(", ")}`);
    }
}
function parseMinCount(rawValue) {
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
        throw new core_1.CspError("INVALID_ARG", `Expected --min-count to be an integer >= 1, received \"${rawValue}\"`);
    }
    return parsed;
}
function runGenerateCommand(args) {
    assertNoUnknownFlags(args, ["input", "output", "preset", "min-count"]);
    const inputPath = args.input;
    const outputPath = args.output;
    if (!inputPath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --input <log-file>");
    }
    if (!outputPath) {
        throw new core_1.CspError("INVALID_ARG", "Missing required --output <profile.json>");
    }
    const minCount = args["min-count"] ? parseMinCount(args["min-count"]) : 1;
    const presetName = args.preset;
    const presetRules = presetName ? (0, presets_1.clonePresetRules)(presetName) : [];
    const profileName = path.basename(outputPath, path.extname(outputPath));
    const profile = (0, core_1.generateProfile)({
        name: profileName,
        logContent: (0, core_1.readTextFile)(inputPath),
        minCount,
        presetRules,
        presetName
    });
    (0, core_1.writeJsonFile)(outputPath, profile);
}
