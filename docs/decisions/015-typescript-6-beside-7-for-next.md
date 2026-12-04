# 015. TypeScript 6 beside TypeScript 7 in the two apps

Date: 2026-12-03

## Context

The workspace uses TypeScript 7.0.2. `next build` in Next.js 15.5.29 stopped with:

> TypeScript 7.0.2 is not supported by this version of Next.js. The TypeScript 7 native compiler does not provide
> the JavaScript compiler API that Next.js requires. Install TypeScript 6 (e.g. npm install --save-dev
> typescript@^6) or upgrade to a Next.js v16.2.11 or later to get support for TypeScript 7.

The check is in `next/dist/lib/verify-typescript-setup.js` and runs even with `typescript.ignoreBuildErrors`.
Storybook 11 prints the same advice with a side-by-side pattern:
`"@typescript/native": "npm:typescript@^7.0.2"` and `"typescript": "npm:@typescript/typescript6@^6.0.2"`.

## Options

1. Install TypeScript 6 in each app as the `typescript` package, and keep TypeScript 7 as `@typescript/native`.
2. Upgrade to Next.js 16.2.11 or later.
3. Write the routes in JavaScript so Next.js does not look for TypeScript.

## Choice

Option 1. Each app's `devDependencies` has:

```json
"@typescript/native": "npm:typescript@7.0.2",
"typescript": "npm:@typescript/typescript6@6.0.2"
```

Both versions were read from the npm registry on 3 Dec 2026 (`@typescript/typescript6` latest is 6.0.2; its only
binary is `tsc6`). The `tsc` binary in each app therefore stays TypeScript 7, so `pnpm typecheck` checks the apps with
the same compiler as the rest of the workspace. Next.js loads the `typescript` package (version 6) for its setup
step. `typescript.ignoreBuildErrors` stays on so types are checked once, by TypeScript 7.

## Reasons

- Next.js 15 is pinned by the tech steering ("Pin version 15. Confirm hosting support before upgrading."), so
  option 2 needs the owner's approval and a hosting check.
- Option 3 would give up type safety in the app routes.
- Option 1 changes two `package.json` files and is undone by removing two lines when Next.js supports TypeScript 7.
