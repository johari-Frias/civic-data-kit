/**
 * A static export (docs/decisions/014): `next build` writes every page to `out/`, with `/report/` as
 * `report/index.html` (`trailingSlash`). The three workspace packages export TypeScript source, so Next.js
 * transpiles them (kit-ui K1, K2, K4).
 *
 * This file is JavaScript, not `next.config.ts`, so loading it does not depend on the TypeScript compiler API.
 * Next.js 15.5.29 needs that API, which TypeScript 7 does not provide, so the app also installs TypeScript 6 as the
 * `typescript` package beside TypeScript 7 as `@typescript/native` (docs/decisions/015). `tsc` stays TypeScript 7.
 *
 * @type {import("next").NextConfig}
 */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  transpilePackages: ["@civic-data-kit/ui", "@civic-data-kit/core", "@civic-data-kit/adapters"],
  // Types are checked once, by `pnpm typecheck` with the workspace's TypeScript 7 compiler. Next.js would check them
  // again with TypeScript 6, which could disagree with the compiler the rest of the workspace uses.
  typescript: { ignoreBuildErrors: true },
  // The workspace has no ESLint, and Next.js's lint step also loads the TypeScript compiler API and fails the same way.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;