import * as fs from "node:fs";
import * as path from "node:path";
import Ajv, { type AnySchema, type ErrorObject, type ValidateFunction } from "ajv";
import type { FilterProfile, ProfileValidationIssue, ProfileValidationResult } from "./types";
import { CspError } from "./types";

const ajv = new Ajv({
  allErrors: true,
  strict: true
});

let validatorCache: ValidateFunction<FilterProfile> | null = null;
const PROFILE_SCHEMA_FILENAME = "filter-profile.schema.json";

function schemaPathFromModule(): string {
  return path.resolve(__dirname, "..", "..", "schemas", PROFILE_SCHEMA_FILENAME);
}

function readSchemaObject(): AnySchema {
  const schemaPath = schemaPathFromModule();
  let rawSchema = "";

  try {
    rawSchema = fs.readFileSync(schemaPath, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("SCHEMA_READ_FAILED", `Unable to read schema at "${schemaPath}": ${reason}`);
  }

  try {
    const parsed = JSON.parse(rawSchema);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new CspError("SCHEMA_PARSE_FAILED", `Schema at "${schemaPath}" must be a JSON object`);
    }

    return parsed as AnySchema;
  } catch (error) {
    if (error instanceof CspError) {
      throw error;
    }

    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("SCHEMA_PARSE_FAILED", `Unable to parse schema at "${schemaPath}": ${reason}`);
  }
}

function formatInstancePath(instancePath: string, childProperty?: string): string {
  if (childProperty) {
    return instancePath.length > 0 ? `${instancePath}/${childProperty}` : `/${childProperty}`;
  }

  return instancePath.length > 0 ? instancePath : "/";
}

export function formatSchemaErrors(errors: ErrorObject[] | null | undefined): ProfileValidationIssue[] {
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
    } satisfies ProfileValidationIssue;
  });
}

export function getProfileSchemaValidator(): ValidateFunction<FilterProfile> {
  if (!validatorCache) {
    validatorCache = ajv.compile<FilterProfile>(readSchemaObject());
  }

  return validatorCache;
}

export function validateProfileSchemaObject(obj: unknown): ProfileValidationResult {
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
