import * as fs from "node:fs";
import * as path from "node:path";
import { CspError } from "./types";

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
