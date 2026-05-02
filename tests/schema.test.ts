import { describe, expect, it } from "vitest";
import { getProfileSchemaValidator, validateProfileSchemaObject } from "../src/core/schema";
import type { FilterProfile } from "../src/core/types";

function buildValidProfile(): FilterProfile {
  return {
    version: "1",
    metadata: {
      name: "team-defaults",
      description: "Drops known dev-only noise",
      source: "test"
    },
    rules: [
      {
        id: "team.rule.1",
        pattern: "^render complete$",
        flags: "",
        methods: ["log"],
        action: "drop"
      }
    ]
  };
}

describe("validateProfileSchemaObject", () => {
  it("accepts a valid profile object", () => {
    expect(validateProfileSchemaObject(buildValidProfile())).toEqual({
      valid: true,
      errors: [],
      issues: []
    });
  });

  it("reports meaningful issue paths and messages for invalid shapes", () => {
    const result = validateProfileSchemaObject({
      version: "1",
      metadata: {
        unexpected: "value"
      },
      rules: [
        {
          pattern: "^render complete$",
          flags: "",
          methods: ["log"],
          action: "drop",
          extra: true
        }
      ]
    });

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/metadata/unexpected",
          message: 'unexpected property "unexpected"'
        }),
        expect.objectContaining({
          path: "/rules/0/id",
          message: 'missing required property "id"'
        }),
        expect.objectContaining({
          path: "/rules/0/extra",
          message: 'unexpected property "extra"'
        })
      ])
    );
    expect(result.errors).toEqual(
      expect.arrayContaining([
        '/metadata/unexpected: unexpected property "unexpected"',
        '/rules/0/id: missing required property "id"',
        '/rules/0/extra: unexpected property "extra"'
      ])
    );
  });

  it("reuses the cached validator without leaking prior validation state", () => {
    const firstValidator = getProfileSchemaValidator();
    const secondValidator = getProfileSchemaValidator();

    expect(secondValidator).toBe(firstValidator);

    const invalidResult = validateProfileSchemaObject({
      version: "1",
      metadata: {},
      rules: []
    });
    expect(invalidResult.valid).toBe(false);

    const validResult = validateProfileSchemaObject(buildValidProfile());
    expect(validResult).toEqual({
      valid: true,
      errors: [],
      issues: []
    });
  });
});
