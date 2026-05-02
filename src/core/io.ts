import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { CspError } from "./types";
import type { FilterProfile, FilterProfileMetadata, FilterRule } from "./types";

const DEVTOOLS_FLAG_ORDER = ["d", "g", "i", "m", "s", "u", "v", "y"] as const;
const DEVTOOLS_FLAG_SET = new Set<string>(DEVTOOLS_FLAG_ORDER);
const DEVTOOLS_IMPORT_METHODS: FilterRule["methods"] = ["log"];
const DEVTOOLS_IMPORT_ACTION: FilterRule["action"] = "drop";
const DEVTOOLS_SOURCE_DEFAULT = "imported";
const DEVTOOLS_DESCRIPTION_DEFAULT = "Imported from DevTools filter list";

export interface DevtoolsFilterListDiagnostic {
  lineNumber: number;
  line: string;
  message: string;
}

export interface ParsedDevtoolsFilterList {
  metadata: FilterProfileMetadata;
  rules: FilterRule[];
  diagnostics: DevtoolsFilterListDiagnostic[];
}

function normalizeDevtoolsFlags(rawFlags: string): string {
  const uniqueFlags = [...new Set(rawFlags.trim().split("").filter((flag) => flag.length > 0))];

  for (const flag of uniqueFlags) {
    if (!DEVTOOLS_FLAG_SET.has(flag)) {
      throw new Error(`Unsupported regex flag "${flag}"`);
    }
  }

  uniqueFlags.sort(
    (left, right) =>
      DEVTOOLS_FLAG_ORDER.indexOf(left as (typeof DEVTOOLS_FLAG_ORDER)[number]) -
      DEVTOOLS_FLAG_ORDER.indexOf(right as (typeof DEVTOOLS_FLAG_ORDER)[number])
  );

  return uniqueFlags.join("");
}

function escapePatternForDevtoolsLiteral(pattern: string): string {
  return pattern.replace(/\//g, "\\/");
}

function formatDevtoolsExpression(pattern: string, flags: string): string {
  const normalizedFlags = normalizeDevtoolsFlags(flags);
  return `/${escapePatternForDevtoolsLiteral(pattern)}/${normalizedFlags}`;
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function parseMetadataHeader(line: string): { key: keyof FilterProfileMetadata; value: string } | undefined {
  const match = /^#\s*(name|description|source)\s*:\s*(.*)$/iu.exec(line);
  if (!match) {
    return undefined;
  }

  return {
    key: match[1].toLowerCase() as keyof FilterProfileMetadata,
    value: match[2].trim()
  };
}

function parseRegexLiteral(expression: string): { pattern: string; flags: string } {
  let closingSlashIndex = -1;
  let isEscaped = false;

  for (let index = 1; index < expression.length; index += 1) {
    const character = expression[index];

    if (isEscaped) {
      isEscaped = false;
      continue;
    }

    if (character === "\\") {
      isEscaped = true;
      continue;
    }

    if (character === "/") {
      closingSlashIndex = index;
      break;
    }
  }

  if (closingSlashIndex === -1) {
    throw new Error('Missing closing "/" for regex literal');
  }

  const rawPattern = expression.slice(1, closingSlashIndex);
  const rawFlags = expression.slice(closingSlashIndex + 1);

  if (rawFlags.includes("/")) {
    throw new Error('Unexpected "/" after regex flags');
  }

  return {
    pattern: rawPattern.replace(/\\\//g, "/"),
    flags: normalizeDevtoolsFlags(rawFlags)
  };
}

function parseExpression(line: string): { pattern: string; flags: string; expression: string } {
  const rawExpression = line.trim();
  const parsed = rawExpression.startsWith("/") ? parseRegexLiteral(rawExpression) : { pattern: rawExpression, flags: "" };
  const pattern = parsed.pattern.trim();

  if (pattern.length === 0) {
    throw new Error("Filter expression has an empty pattern");
  }

  try {
    void new RegExp(pattern, parsed.flags);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(reason);
  }

  return {
    pattern,
    flags: parsed.flags,
    expression: formatDevtoolsExpression(pattern, parsed.flags)
  };
}

export function createDeterministicRuleId(pattern: string, flags: string): string {
  const normalizedExpression = formatDevtoolsExpression(pattern.trim(), flags);
  const hash = createHash("sha256").update(normalizedExpression).digest("hex");
  return `devtools.${hash}`;
}

export function parseDevtoolsFilterList(raw: string): ParsedDevtoolsFilterList {
  const metadata: FilterProfileMetadata = {};
  const rules: FilterRule[] = [];
  const diagnostics: DevtoolsFilterListDiagnostic[] = [];
  const seenExpressions = new Set<string>();

  raw.split(/\r?\n/u).forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      return;
    }

    const header = parseMetadataHeader(trimmed);
    if (header) {
      if (header.value.length > 0) {
        metadata[header.key] = header.value;
      }
      return;
    }

    if (trimmed.startsWith("#")) {
      return;
    }

    try {
      const parsed = parseExpression(trimmed);
      if (seenExpressions.has(parsed.expression)) {
        return;
      }

      seenExpressions.add(parsed.expression);
      rules.push({
        id: createDeterministicRuleId(parsed.pattern, parsed.flags),
        pattern: parsed.pattern,
        flags: parsed.flags,
        methods: [...DEVTOOLS_IMPORT_METHODS],
        action: DEVTOOLS_IMPORT_ACTION
      });
    } catch (error) {
      diagnostics.push({
        lineNumber: index + 1,
        line,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  });

  return { metadata, rules, diagnostics };
}

export function formatDevtoolsFilterListDiagnostics(diagnostics: DevtoolsFilterListDiagnostic[]): string {
  return diagnostics
    .map((diagnostic) =>
      `- Line ${diagnostic.lineNumber}: ${diagnostic.message}${diagnostic.line.trim().length > 0 ? `\n  ${diagnostic.line}` : ""}`
    )
    .join("\n");
}

export function serializeDevtoolsFilterList(profile: FilterProfile): string {
  const headerLines = [
    profile.metadata.name ? `# name: ${profile.metadata.name}` : undefined,
    profile.metadata.description ? `# description: ${profile.metadata.description}` : undefined,
    profile.metadata.source ? `# source: ${profile.metadata.source}` : undefined
  ].filter((line): line is string => typeof line === "string");

  const uniqueExpressions = [...new Set(profile.rules.map((rule) => formatDevtoolsExpression(rule.pattern, rule.flags)))].sort(
    compareText
  );
  const lines = [...headerLines];

  if (headerLines.length > 0 && uniqueExpressions.length > 0) {
    lines.push("");
  }

  lines.push(...uniqueExpressions);
  return `${lines.join("\n")}\n`;
}

export function buildImportedDevtoolsProfile(
  name: string,
  parsedList: ParsedDevtoolsFilterList
): FilterProfile {
  return {
    version: "1",
    metadata: {
      name,
      description: parsedList.metadata.description ?? DEVTOOLS_DESCRIPTION_DEFAULT,
      source: parsedList.metadata.source ?? DEVTOOLS_SOURCE_DEFAULT
    },
    rules: parsedList.rules
  };
}

export function readTextFile(filePath: string): string {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("IO_READ_FAILED", `Failed to read file \"${filePath}\": ${reason}`);
  }
}

export function writeTextFile(filePath: string, content: string): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CspError("IO_WRITE_FAILED", `Failed to write file \"${filePath}\": ${reason}`);
  }
}

export function writeJsonFile(filePath: string, value: unknown): void {
  writeTextFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}
