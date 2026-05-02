import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateProfile } from "../src/core/generator.ts";
import { clonePresetRules } from "../src/presets/index.ts";

const observedLog = readFileSync(new URL("../fixtures/logs/test-observed.log", import.meta.url), "utf8");

const EXPECTED_CACHE_PATTERN =
  "^cache\\s+hit\\s+request\\s+[+-]?\\d+(?:\\.\\d+)?\\s+build\\s+(?:0x)?[A-Fa-f0-9]{6,}\\s+session\\s+[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$";
const EXPECTED_WORKER_PATTERN =
  "^worker\\s+[+-]?\\d+(?:\\.\\d+)?\\s+processed\\s+[+-]?\\d+(?:\\.\\d+)?ms$";

describe("generateProfile", () => {
  it("builds stable regex rules from repeated number, hex, and UUID log lines", () => {
    const profile = generateProfile({
      name: "fixture-generated",
      logContent: observedLog,
      minCount: 2
    });

    expect(profile.rules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "zz.generated.0001",
          pattern: EXPECTED_CACHE_PATTERN,
          methods: ["log"],
          action: "drop",
          note: "Generated from 3 observed log lines."
        }),
        expect.objectContaining({
          id: "zz.generated.0002",
          pattern: EXPECTED_WORKER_PATTERN,
          methods: ["log"],
          action: "drop",
          note: "Generated from 2 observed log lines."
        })
      ])
    );
  });

  it("filters generated clusters by minCount", () => {
    const profile = generateProfile({
      name: "fixture-generated",
      logContent: observedLog,
      minCount: 3
    });

    expect(profile.rules).toHaveLength(1);
    expect(profile.rules[0]).toMatchObject({
      id: "zz.generated.0001",
      pattern: EXPECTED_CACHE_PATTERN,
      note: "Generated from 3 observed log lines."
    });
  });

  it("merges preset rules with generated rules", () => {
    const presetRules = clonePresetRules("vite");
    const profile = generateProfile({
      name: "vite-generated",
      logContent: observedLog,
      minCount: 3,
      presetName: "vite",
      presetRules
    });

    expect(profile.metadata.description).toContain('preset "vite"');
    expect(profile.rules.some((rule) => rule.id === "vite.hmr-update")).toBe(true);
    expect(profile.rules.some((rule) => rule.id === "zz.generated.0001")).toBe(true);
    expect(profile.rules).toHaveLength(presetRules.length + 1);
  });

  it("fails when no repeated pattern reaches the requested threshold", () => {
    expect(() =>
      generateProfile({
        name: "fixture-generated",
        logContent: observedLog,
        minCount: 4
      })
    ).toThrowError("Unable to generate rules: no repeated log patterns met --min-count 4");
  });
});
