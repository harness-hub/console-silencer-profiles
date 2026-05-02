"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateProfileObject = validateProfileObject;
exports.normalizeProfile = normalizeProfile;
exports.loadProfileObject = loadProfileObject;
exports.parseProfileJson = parseProfileJson;
const matcher_1 = require("./matcher");
const schema_1 = require("./schema");
const types_1 = require("./types");
const types_2 = require("./types");
const VALID_FLAG_CHARS = ["d", "g", "i", "m", "s", "u", "v", "y"];
const VALID_FLAG_SET = new Set(VALID_FLAG_CHARS);
const VALID_METHOD_SET = new Set(types_2.CONSOLE_METHODS);
function toTrimmedString(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function sortedUnique(values) {
    return [...new Set(values)];
}
function normalizeFlags(flags) {
    const normalized = sortedUnique(flags
        .trim()
        .split("")
        .filter((flag) => VALID_FLAG_SET.has(flag)));
    normalized.sort((a, b) => VALID_FLAG_CHARS.indexOf(a) -
        VALID_FLAG_CHARS.indexOf(b));
    return normalized.join("");
}
function normalizeMethods(methods) {
    const normalized = sortedUnique(methods.filter((method) => VALID_METHOD_SET.has(method)));
    normalized.sort((a, b) => types_2.CONSOLE_METHODS.indexOf(a) - types_2.CONSOLE_METHODS.indexOf(b));
    return normalized;
}
function normalizeTags(tags) {
    if (!tags) {
        return undefined;
    }
    const normalized = sortedUnique(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0));
    normalized.sort((a, b) => a.localeCompare(b));
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeMetadata(metadata) {
    const name = toTrimmedString(metadata.name);
    const description = toTrimmedString(metadata.description);
    return {
        ...(name ? { name } : {}),
        ...(description ? { description } : {})
    };
}
function normalizeRule(rule) {
    const normalized = {
        id: rule.id.trim(),
        pattern: rule.pattern.trim(),
        flags: normalizeFlags(rule.flags),
        methods: normalizeMethods(rule.methods),
        action: rule.action
    };
    const tags = normalizeTags(rule.tags);
    if (tags) {
        normalized.tags = tags;
    }
    const framework = toTrimmedString(rule.framework);
    if (framework) {
        normalized.framework = framework;
    }
    const note = toTrimmedString(rule.note);
    if (note) {
        normalized.note = note;
    }
    return normalized;
}
function ruleKey(rule) {
    return [
        rule.id,
        rule.pattern,
        rule.flags,
        rule.action,
        rule.methods.join(","),
        (rule.tags ?? []).join(","),
        rule.framework ?? "",
        rule.note ?? ""
    ].join("\t");
}
function sortAndDedupeRules(rules) {
    const map = new Map();
    for (const rule of rules) {
        const key = ruleKey(rule);
        if (!map.has(key)) {
            map.set(key, rule);
        }
    }
    return [...map.values()].sort((a, b) => {
        if (a.id !== b.id)
            return a.id.localeCompare(b.id);
        if (a.pattern !== b.pattern)
            return a.pattern.localeCompare(b.pattern);
        if (a.flags !== b.flags)
            return a.flags.localeCompare(b.flags);
        if (a.action !== b.action)
            return a.action.localeCompare(b.action);
        const methodCmp = a.methods.join(",").localeCompare(b.methods.join(","));
        if (methodCmp !== 0)
            return methodCmp;
        const tagCmp = (a.tags ?? []).join(",").localeCompare((b.tags ?? []).join(","));
        if (tagCmp !== 0)
            return tagCmp;
        const frameworkCmp = (a.framework ?? "").localeCompare(b.framework ?? "");
        if (frameworkCmp !== 0)
            return frameworkCmp;
        return (a.note ?? "").localeCompare(b.note ?? "");
    });
}
function collectRegexIssues(profile) {
    const issues = [];
    for (const [index, rule] of profile.rules.entries()) {
        const ruleId = rule.id.trim();
        try {
            (0, matcher_1.compileRuleRegex)(rule.pattern, rule.flags, `Rule ${index + 1}`);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            issues.push({
                code: "REGEX_COMPILE_FAILED",
                path: `/rules/${index}`,
                ruleIndex: index,
                ...(ruleId.length > 0 ? { ruleId } : {}),
                message
            });
        }
    }
    return issues;
}
function validateProfileObject(obj) {
    const schemaResult = (0, schema_1.validateProfileSchemaObject)(obj);
    if (!schemaResult.valid) {
        return schemaResult;
    }
    const profile = obj;
    const regexIssues = collectRegexIssues(profile);
    if (regexIssues.length > 0) {
        return {
            valid: false,
            issues: regexIssues,
            errors: regexIssues.map((issue) => `${issue.path}: ${issue.message}`)
        };
    }
    return { valid: true, errors: [], issues: [] };
}
function normalizeProfile(input) {
    return {
        version: types_2.PROFILE_VERSION,
        metadata: normalizeMetadata(input.metadata),
        rules: sortAndDedupeRules(input.rules.map((rule) => normalizeRule(rule)))
    };
}
function loadProfileObject(obj) {
    const validation = validateProfileObject(obj);
    if (!validation.valid) {
        const hasRegexIssue = validation.issues.some((issue) => issue.code === "REGEX_COMPILE_FAILED");
        const code = hasRegexIssue ? "REGEX_COMPILE_FAILED" : "SCHEMA_VALIDATION_FAILED";
        throw new types_1.CspError(code, `Profile validation failed:\n${validation.errors.map((error) => `- ${error}`).join("\n")}`);
    }
    return normalizeProfile(obj);
}
function parseProfileJson(raw) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new types_1.CspError("PROFILE_PARSE_FAILED", `Failed to parse profile JSON: ${reason}`);
    }
    return loadProfileObject(parsed);
}
