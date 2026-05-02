"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateProfile = generateProfile;
const profile_1 = require("./profile");
function escapeLiteralToRegex(raw) {
    return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function parseObservedLines(logContent) {
    return logContent
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
}
function countObservedLines(lines) {
    const counts = new Map();
    for (const line of lines) {
        counts.set(line, (counts.get(line) ?? 0) + 1);
    }
    return counts;
}
function buildRuleSeeds(logContent, minCount) {
    const counts = countObservedLines(parseObservedLines(logContent));
    const seeds = [];
    for (const [rawLine, count] of counts.entries()) {
        if (count >= minCount) {
            seeds.push({ rawLine, count });
        }
    }
    seeds.sort((a, b) => {
        if (b.count !== a.count) {
            return b.count - a.count;
        }
        return a.rawLine.localeCompare(b.rawLine);
    });
    return seeds;
}
function ruleSeedsToRules(seeds) {
    return seeds.map((seed, index) => ({
        id: `generated.${index + 1}`,
        pattern: `^${escapeLiteralToRegex(seed.rawLine)}$`,
        flags: "",
        methods: ["log"],
        action: "drop"
    }));
}
function generateProfile(options) {
    const generatedRules = ruleSeedsToRules(buildRuleSeeds(options.logContent, options.minCount));
    const mergedRules = [...(options.presetRules ?? []), ...generatedRules];
    return (0, profile_1.normalizeProfile)({
        version: "1",
        metadata: {
            name: options.name,
            description: options.presetName
                ? `Generated from logs with preset "${options.presetName}" (min-count=${options.minCount})`
                : `Generated from logs (min-count=${options.minCount})`
        },
        rules: mergedRules
    });
}
