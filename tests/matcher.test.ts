import { describe, expect, it } from "vitest";
import { compileProfile, evaluateLogEvent } from "../src/core/matcher.ts";
import type { FilterProfile } from "../src/core/types.ts";

function buildMatcherProfile(): FilterProfile {
  return {
    version: "1",
    metadata: {
      name: "matcher"
    },
    rules: [
      {
        id: "broken.regex",
        pattern: "(",
        flags: "",
        methods: ["log"],
        action: "drop"
      },
      {
        id: "first.dim",
        pattern: "^build completed$",
        flags: "",
        methods: ["log"],
        action: "dim"
      },
      {
        id: "second.drop",
        pattern: "^build completed$",
        flags: "",
        methods: ["log"],
        action: "drop"
      },
      {
        id: "warn.tag",
        pattern: "^build completed$",
        flags: "",
        methods: ["warn"],
        action: "tag",
        tags: ["build"]
      }
    ]
  };
}

describe("compileProfile and evaluateLogEvent", () => {
  it("reports invalid regexes while still compiling the remaining rules", () => {
    const compiled = compileProfile(buildMatcherProfile());

    expect(compiled.errors).toEqual([
      expect.objectContaining({
        code: "REGEX_COMPILE_FAILED",
        path: "/rules/0",
        ruleIndex: 0,
        ruleId: "broken.regex",
        pattern: "(",
        flags: ""
      })
    ]);
    expect(compiled.rules.map((rule) => rule.id)).toEqual(["first.dim", "second.drop", "warn.tag"]);
  });

  it("uses method gating and returns the first matching rule action", () => {
    const compiled = compileProfile(buildMatcherProfile());

    expect(
      evaluateLogEvent(compiled, {
        method: "log",
        message: "build completed"
      })
    ).toEqual({
      matched: true,
      action: "dim",
      ruleId: "first.dim"
    });

    expect(
      evaluateLogEvent(compiled, {
        method: "warn",
        message: "build completed"
      })
    ).toEqual({
      matched: true,
      action: "tag",
      ruleId: "warn.tag",
      tags: ["build"]
    });
  });

  it("falls back to allow when no rule matches", () => {
    const compiled = compileProfile(buildMatcherProfile());

    expect(
      evaluateLogEvent(compiled, {
        method: "info",
        message: "something else"
      })
    ).toEqual({
      matched: false,
      action: "allow"
    });
  });
});
