import { describe, expect, it } from "vitest";
import {
  buildImportedDevtoolsProfile,
  createDeterministicRuleId,
  formatDevtoolsFilterListDiagnostics,
  parseDevtoolsFilterList,
  serializeDevtoolsFilterList
} from "../src/core/io.ts";
import { normalizeProfile } from "../src/core/profile.ts";
import type { FilterProfile } from "../src/core/types.ts";

function collectExpressionLines(text: string): string[] {
  return text
    .trim()
    .split("\n")
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function buildSourceProfile(): FilterProfile {
  return normalizeProfile({
    version: "1",
    metadata: {
      name: "generated-source",
      description: "Imported by the team",
      source: "generated"
    },
    rules: [
      {
        id: "rule.vite.ready",
        pattern: "^vite ready$",
        flags: "",
        methods: ["log", "info"],
        action: "tag",
        tags: ["startup"]
      },
      {
        id: "rule.cache.hit",
        pattern: "^cache hit$",
        flags: "i",
        methods: ["log"],
        action: "drop"
      },
      {
        id: "rule.cache.hit.duplicate-expression",
        pattern: "^cache hit$",
        flags: "i",
        methods: ["warn"],
        action: "dim"
      }
    ]
  });
}

describe("DevTools import/export", () => {
  it("keeps expressions stable across export-import-export and preserves deterministic IDs", () => {
    const firstExport = serializeDevtoolsFilterList(buildSourceProfile());
    const parsed = parseDevtoolsFilterList(firstExport);

    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.metadata).toEqual({
      name: "generated-source",
      description: "Imported by the team",
      source: "generated"
    });
    expect(parsed.rules.map((rule) => rule.id)).toEqual([
      createDeterministicRuleId("^cache hit$", "i"),
      createDeterministicRuleId("^vite ready$", "")
    ]);

    const importedProfile = normalizeProfile(buildImportedDevtoolsProfile("team-roundtrip", parsed));
    const secondExport = serializeDevtoolsFilterList(importedProfile);

    expect(importedProfile.metadata).toEqual({
      name: "team-roundtrip",
      description: "Imported by the team",
      source: "generated"
    });
    expect(collectExpressionLines(secondExport)).toEqual(collectExpressionLines(firstExport));
    expect(parseDevtoolsFilterList(secondExport).rules.map((rule) => rule.id)).toEqual(parsed.rules.map((rule) => rule.id));
  });

  it("surfaces diagnostics for malformed DevTools input", () => {
    const parsed = parseDevtoolsFilterList("# name: broken\n/unterminated\n/ok/z\n/valid/i\n");

    expect(parsed.rules).toEqual([
      expect.objectContaining({
        id: createDeterministicRuleId("valid", "i"),
        pattern: "valid",
        flags: "i"
      })
    ]);
    expect(parsed.diagnostics).toEqual([
      expect.objectContaining({
        lineNumber: 2,
        message: 'Missing closing "/" for regex literal'
      }),
      expect.objectContaining({
        lineNumber: 3,
        message: 'Unsupported regex flag "z"'
      })
    ]);

    const formatted = formatDevtoolsFilterListDiagnostics(parsed.diagnostics);
    expect(formatted).toContain("Line 2");
    expect(formatted).toContain('Missing closing "/" for regex literal');
    expect(formatted).toContain('Unsupported regex flag "z"');
  });
});
