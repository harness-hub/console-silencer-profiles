"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.compileRuleRegex = compileRuleRegex;
exports.compileProfile = compileProfile;
exports.evaluateLogEvent = evaluateLogEvent;
const types_1 = require("./types");
function buildRegexCompileMessage(pattern, flags, context, reason) {
    return `${context}: failed to compile regex /${pattern}/${flags} (${reason})`;
}
function tryCompileRuleRegex(pattern, flags, context) {
    try {
        return {
            regex: new RegExp(pattern, flags)
        };
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return {
            error: {
                message: buildRegexCompileMessage(pattern, flags, context, reason)
            }
        };
    }
}
function toCompileError(rule, ruleIndex, message) {
    const trimmedRuleId = rule.id.trim();
    return {
        code: "REGEX_COMPILE_FAILED",
        message,
        path: `/rules/${ruleIndex}`,
        ruleIndex,
        ...(trimmedRuleId.length > 0 ? { ruleId: trimmedRuleId } : {}),
        pattern: rule.pattern,
        flags: rule.flags
    };
}
function compileRuleRegex(pattern, flags, context) {
    const result = tryCompileRuleRegex(pattern, flags, context);
    if (result.error) {
        throw new types_1.CspError("REGEX_COMPILE_FAILED", result.error.message);
    }
    return result.regex;
}
function compileProfile(profile) {
    const rules = [];
    const errors = [];
    for (const [ruleIndex, rule] of profile.rules.entries()) {
        const context = `Rule ${ruleIndex + 1}`;
        const result = tryCompileRuleRegex(rule.pattern, rule.flags, context);
        if (result.error) {
            errors.push(toCompileError(rule, ruleIndex, result.error.message));
            continue;
        }
        rules.push({
            ...rule,
            tags: rule.tags ? [...rule.tags] : undefined,
            ruleIndex,
            regex: result.regex
        });
    }
    return {
        version: profile.version,
        metadata: { ...profile.metadata },
        rules,
        errors
    };
}
function evaluateLogEvent(compiledProfile, event) {
    for (const rule of compiledProfile.rules) {
        if (!rule.methods.includes(event.method)) {
            continue;
        }
        rule.regex.lastIndex = 0;
        if (!rule.regex.test(event.message)) {
            continue;
        }
        return {
            matched: true,
            action: rule.action,
            ...(rule.id.length > 0 ? { ruleId: rule.id } : {}),
            ...(rule.tags && rule.tags.length > 0 ? { tags: [...rule.tags] } : {})
        };
    }
    return {
        matched: false,
        action: "allow"
    };
}
