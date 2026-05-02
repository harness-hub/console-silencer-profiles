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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatSchemaErrors = formatSchemaErrors;
exports.getProfileSchemaValidator = getProfileSchemaValidator;
exports.validateProfileSchemaObject = validateProfileSchemaObject;
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const ajv_1 = __importDefault(require("ajv"));
const types_1 = require("./types");
const ajv = new ajv_1.default({
    allErrors: true,
    strict: true
});
let validatorCache = null;
const PROFILE_SCHEMA_FILENAME = "filter-profile.schema.json";
function schemaPathFromModule() {
    return path.resolve(__dirname, "..", "..", "schemas", PROFILE_SCHEMA_FILENAME);
}
function readSchemaObject() {
    const schemaPath = schemaPathFromModule();
    let rawSchema = "";
    try {
        rawSchema = fs.readFileSync(schemaPath, "utf8");
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new types_1.CspError("SCHEMA_READ_FAILED", `Unable to read schema at "${schemaPath}": ${reason}`);
    }
    try {
        const parsed = JSON.parse(rawSchema);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new types_1.CspError("SCHEMA_PARSE_FAILED", `Schema at "${schemaPath}" must be a JSON object`);
        }
        return parsed;
    }
    catch (error) {
        if (error instanceof types_1.CspError) {
            throw error;
        }
        const reason = error instanceof Error ? error.message : String(error);
        throw new types_1.CspError("SCHEMA_PARSE_FAILED", `Unable to parse schema at "${schemaPath}": ${reason}`);
    }
}
function formatInstancePath(instancePath, childProperty) {
    if (childProperty) {
        return instancePath.length > 0 ? `${instancePath}/${childProperty}` : `/${childProperty}`;
    }
    return instancePath.length > 0 ? instancePath : "/";
}
function formatSchemaErrors(errors) {
    if (!errors || errors.length === 0) {
        return [];
    }
    return errors.map((error) => {
        const missingProperty = error.keyword === "required" && typeof error.params.missingProperty === "string"
            ? error.params.missingProperty
            : undefined;
        const additionalProperty = error.keyword === "additionalProperties" && typeof error.params.additionalProperty === "string"
            ? error.params.additionalProperty
            : undefined;
        const childProperty = missingProperty ?? additionalProperty;
        const path = formatInstancePath(error.instancePath, childProperty);
        const message = missingProperty
            ? `missing required property "${missingProperty}"`
            : additionalProperty
                ? `unexpected property "${additionalProperty}"`
                : error.message ?? "schema validation error";
        return {
            code: "SCHEMA_VALIDATION_FAILED",
            path,
            message
        };
    });
}
function getProfileSchemaValidator() {
    if (!validatorCache) {
        validatorCache = ajv.compile(readSchemaObject());
    }
    return validatorCache;
}
function validateProfileSchemaObject(obj) {
    const validator = getProfileSchemaValidator();
    const valid = validator(obj);
    if (valid) {
        return { valid: true, errors: [], issues: [] };
    }
    const issues = formatSchemaErrors(validator.errors);
    return {
        valid: false,
        issues,
        errors: issues.map((issue) => `${issue.path}: ${issue.message}`)
    };
}
