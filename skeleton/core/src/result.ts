import type { z } from "zod";

/** One thing that is wrong with a file or value. */
export interface Problem {
  file?: string;
  /** Dot and bracket path to the field, for example `fields.address.join[1]`. Empty for the whole value. */
  path: string;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; problems: Problem[] };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail<T>(problems: Problem[]): Result<T> {
  return { ok: false, problems };
}

/** Formats a path such as `["fields", "address", "join", 1]` as `fields.address.join[1]`. */
export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = "";
  for (const part of path) {
    if (typeof part === "number") out += `[${part}]`;
    else out += out === "" ? String(part) : `.${String(part)}`;
  }
  return out;
}

export function problemsFromZod(error: z.ZodError, file?: string): Problem[] {
  return error.issues.map((issue) => {
    const problem: Problem = { path: formatPath(issue.path), message: issue.message };
    if (file !== undefined) problem.file = file;
    return problem;
  });
}

/** Adds a file path to problems that do not have one. */
export function inFile(problems: Problem[], file: string): Problem[] {
  return problems.map((p) => (p.file === undefined ? { ...p, file } : p));
}
