#!/usr/bin/env node

import { runExportDevtoolsCommand } from "./commands/export-devtools";
import { runGenerateCommand } from "./commands/generate";
import { runImportDevtoolsCommand } from "./commands/import-devtools";
import { formatCliError, formatCliUsage, parseCliArgv, type CliCommandName } from "./format";

const commandHandlers = {
  generate: runGenerateCommand,
  "import-devtools": runImportDevtoolsCommand,
  "export-devtools": runExportDevtoolsCommand
} satisfies Record<CliCommandName, (args: Record<string, string>) => void>;

function main(): void {
  let activeCommand: CliCommandName | undefined;

  try {
    const invocation = parseCliArgv(process.argv.slice(2));

    if (invocation.helpTarget) {
      console.log(formatCliUsage(invocation.helpTarget));
      return;
    }

    if (!invocation.command) {
      console.log(formatCliUsage("main"));
      return;
    }

    activeCommand = invocation.command;
    commandHandlers[activeCommand](invocation.flags);
  } catch (error) {
    process.exitCode = 1;
    console.error(formatCliError(error, activeCommand));
  }
}

main();
