"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CspError = exports.RULE_ACTIONS = exports.CONSOLE_METHODS = exports.PROFILE_VERSION = void 0;
exports.PROFILE_VERSION = "1";
exports.CONSOLE_METHODS = ["log", "warn", "error", "info", "debug"];
exports.RULE_ACTIONS = ["drop", "dim", "tag"];
class CspError extends Error {
    constructor(code, message) {
        super(message);
        this.name = "CspError";
        this.code = code;
    }
}
exports.CspError = CspError;
