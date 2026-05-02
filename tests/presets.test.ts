import { describe, expect, it } from "vitest";
import { getPresetOrThrow, listPresetNames } from "../src/presets/index.ts";

describe("preset registry", () => {
  it("lists the supported preset names in sorted order", () => {
    expect(listPresetNames()).toEqual(["next", "react", "vite"]);
  });

  it("throws a helpful error for unknown presets", () => {
    let thrown: unknown;

    try {
      getPresetOrThrow("vue");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({
      name: "CspError",
      code: "UNKNOWN_PRESET",
      message: 'Unknown preset "vue". Supported presets: next, react, vite'
    });
  });

  it("returns cloned profiles and rules so callers cannot mutate the registry", () => {
    const first = getPresetOrThrow("react");
    first.metadata.name = "mutated";
    first.rules[0].methods.push("debug");
    first.rules[0].tags?.push("mutated");

    const second = getPresetOrThrow("react");

    expect(second).not.toBe(first);
    expect(second.metadata.name).toBe("react");
    expect(second.rules[0].methods).not.toContain("debug");
    expect(second.rules[0].tags).not.toContain("mutated");
  });
});
