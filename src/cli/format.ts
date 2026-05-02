import { CspError } from "../core";
import { listPresetNames } from "../presets";

export type CliCommandName = "generate" | "import-devtools" | "export-devtools";
export type CliUsageTarget = CliCommandName | "main";

export interface ParsedCliInvocation {
  command?: CliCommandName;
  flags: Record<string, string>;
  helpTarget?: CliUsageTarget;
}

const commandSummaries: Record<CliCommandName, string> = {
  generate: "Generate a profile from raw log lines.",
  "import-devtools": "Convert DevTools filter expressions into profile JSON.",
  "export-devtools": "Convert profile JSON into DevTools filter expressions."
};

function isCliCommandName(value: string): value is CliCommandName {
  return value === "generate" || value === "import-devtools" || value === "export-devtools";
}

function parseLongFlagToken(token: string): { name: string; inlineValue?: string } {
  if (!token.startsWith("--") || token.length <= 2) {
    throw new CspError("INVALID_ARG", `Expected a flag like --name, received "${token}"`);
  }

  const body = token.slice(2);
  const separatorIndex = body.indexOf("=");
  if (separatorIndex === -1) {
    return { name: body };
  }

  return {
    name: body.slice(0, separatorIndex),
    inlineValue: body.slice(separatorIndex + 1)
  };
}

function parseCommandFlags(command: CliCommandName, argv: string[]): ParsedCliInvocation {
  const flags: Record<string, string> = {};
  let helpRequested = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "--help" || token === "-h") {
      helpRequested = true;
      continue;
    }

    if (!token.startsWith("--")) {
      throw new CspError("INVALID_ARG", `Unexpected positional argument for ${command}: "${token}"`);
    }

    const { name, inlineValue } = parseLongFlagToken(token);
    if (name.length === 0) {
      throw new CspError("INVALID_ARG", `Invalid empty flag for ${command}`);
    }
    if (Object.prototype.hasOwnProperty.call(flags, name)) {
      throw new CspError("INVALID_ARG", `Duplicate flag for ${command}: --${name}`);
    }

    if (inlineValue !== undefined) {
      flags[name] = inlineValue;
      continue;
    }

    const nextToken = argv[index + 1];
    if (!nextToken || nextToken.startsWith("--")) {
      throw new CspError("INVALID_ARG", `Missing value for --${name}`);
    }

    flags[name] = nextToken;
    index += 1;
  }

  return {
    command,
    flags,
    ...(helpRequested ? { helpTarget: command } : {})
  };
}

function formatMainUsage(): string {
  const commandLines = (Object.keys(commandSummaries) as CliCommandName[])
    .map((command) => `  ${command.padEnd(16)} ${commandSummaries[command]}`)
    .join("\n");

  return [
    "Usage: csp <command> [options]",
    "",
    "Commands:",
    commandLines,
    "",
    'Run "csp help <command>" or "csp <command> --help" for command details.'
  ].join("\n");
}

function formatGenerateUsage(): string {
  return [
    "Usage: csp generate --input <log-file> --output <profile.json> [--preset react|next|vite] [--min-count N]",
    "",
    "Options:",
    "  --input <log-file>    Read raw log lines from this file.",
    "  --output <profile>    Write the generated profile JSON here.",
    `  --preset <name>       Optional preset to prepend (${listPresetNames().join(", ")}).`,
    "  --min-count <N>       Only keep patterns observed at least N times. Default: 1."
  ].join("\n");
}

function formatImportUsage(): string {
  return [
    "Usage: csp import-devtools --input <txt-file> --name <profile-name> --out <profile.json>",
    "",
    "Options:",
    "  --input <txt-file>    Read newline-delimited DevTools filter expressions from this file.",
    "  --name <profile>      Name to store in the generated profile metadata.",
    "  --out <profile>       Write the converted profile JSON here."
  ].join("\n");
}

function formatExportUsage(): string {
  return [
    "Usage: csp export-devtools --profile <profile.json> --out <txt-file>",
    "",
    "Options:",
    "  --profile <profile>   Read a profile JSON file.",
    "  --out <txt-file>      Write newline-delimited DevTools filter expressions here."
  ].join("\n");
}

export function formatCliUsage(target: CliUsageTarget): string {
  switch (target) {
    case "generate":
      return formatGenerateUsage();
    case "import-devtools":
      return formatImportUsage();
    case "export-devtools":
      return formatExportUsage();
    case "main":
    default:
      return formatMainUsage();
  }
}

export function parseCliArgv(argv: string[]): ParsedCliInvocation {
  if (argv.length === 0) {
    return { flags: {}, helpTarget: "main" };
  }

  const [first, ...rest] = argv;

  if (first === "--help" || first === "-h") {
    return { flags: {}, helpTarget: "main" };
  }

  if (first === "help") {
    if (rest.length === 0) {
      return { flags: {}, helpTarget: "main" };
    }
    if (rest.length > 1) {
      throw new CspError("INVALID_ARG", `Unexpected extra arguments after help: ${rest.slice(1).join(" ")}`);
    }
    if (!isCliCommandName(rest[0])) {
      throw new CspError("INVALID_COMMAND", `Unknown command "${rest[0]}"`);
    }
    return { flags: {}, helpTarget: rest[0] };
  }

  if (!isCliCommandName(first)) {
    throw new CspError("INVALID_COMMAND", `Unknown command "${first}"`);
  }

  return parseCommandFlags(first, rest);
}

export function formatCliError(error: unknown, command?: CliCommandName): string {
  if (error instanceof CspError) {
    if (error.code === "INVALID_COMMAND") {
      return `${error.message}\n\n${formatCliUsage("main")}`;
    }

    if (error.code === "INVALID_ARG") {
      return `${error.message}\n\n${formatCliUsage(command ?? "main")}`;
    }

    if (error.code === "UNKNOWN_PRESET") {
      return `${error.message}\n\n${formatCliUsage("generate")}`;
    }

    return error.message;
  }

  if (error instanceof Error) {
    return error.stack ?? error.message;
  }

  return String(error);
}
