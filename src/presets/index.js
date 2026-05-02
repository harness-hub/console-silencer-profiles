"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.presetRegistry = void 0;
exports.listPresetNames = listPresetNames;
exports.getPreset = getPreset;
exports.getPresetOrThrow = getPresetOrThrow;
exports.clonePresetRules = clonePresetRules;
const types_1 = require("../core/types");
const next_1 = require("./next");
const react_1 = require("./react");
const vite_1 = require("./vite");
const registry = {
    react: react_1.reactPreset,
    next: next_1.nextPreset,
    vite: vite_1.vitePreset
};
exports.presetRegistry = registry;
function hasPresetName(name) {
    return Object.prototype.hasOwnProperty.call(exports.presetRegistry, name);
}
function cloneRule(rule) {
    return {
        id: rule.id,
        pattern: rule.pattern,
        flags: rule.flags,
        methods: [...rule.methods],
        action: rule.action,
        ...(rule.tags !== undefined && { tags: [...rule.tags] }),
        ...(rule.framework !== undefined && { framework: rule.framework }),
        ...(rule.note !== undefined && { note: rule.note }),
    };
}
function cloneProfile(profile) {
    return {
        version: profile.version,
        metadata: { ...profile.metadata },
        rules: profile.rules.map(cloneRule),
    };
}
function listPresetNames() {
    return Object.keys(exports.presetRegistry).sort();
}
function getPreset(name) {
    return hasPresetName(name) ? cloneProfile(exports.presetRegistry[name]) : undefined;
}
function getPresetOrThrow(name) {
    if (!hasPresetName(name)) {
        const supported = listPresetNames().join(", ");
        throw new types_1.CspError("UNKNOWN_PRESET", `Unknown preset "${name}". Supported presets: ${supported}`);
    }
    return cloneProfile(exports.presetRegistry[name]);
}
function clonePresetRules(name) {
    return getPresetOrThrow(name).rules;
}
