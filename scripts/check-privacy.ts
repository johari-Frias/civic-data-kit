import { findRepoRoot } from "@civic-data-kit/core/cities";
import { checkPrivacy } from "./privacy";

const root = findRepoRoot(process.cwd());
const findings = checkPrivacy(root);
if (findings.length === 0) {
  console.log("Privacy check passed: no personal data found under cities/, skeleton/adapters/test/fixtures/ or skeleton/ui/e2e/recordings/.");
} else {
  console.error(`Privacy check failed with ${findings.length} finding(s):`);
  for (const f of findings) console.error(`- ${f.file}${f.dataset === undefined ? "" : ` [${f.dataset}]`}: ${f.message}`);
  process.exitCode = 1;
}
