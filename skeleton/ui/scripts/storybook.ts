/**
 * Runs the Storybook CLI with telemetry switched off. Storybook sends a boot event before it reads main.ts, so only the
 * environment variable stops it (V14).
 * Usage: tsx scripts/storybook.ts dev [--port 6006]   |   tsx scripts/storybook.ts build [--output-dir storybook-static]
 */
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const command = args[0];
if (command !== "dev" && command !== "build") {
  console.error('storybook.ts: the first argument must be "dev" or "build".');
  process.exit(2);
}

const child = spawn("pnpm", ["exec", "storybook", ...args, "--config-dir", ".storybook", "--disable-telemetry"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, STORYBOOK_DISABLE_TELEMETRY: "1" },
});
child.on("exit", (code) => process.exit(code ?? 1));
