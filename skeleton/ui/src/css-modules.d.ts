/**
 * Side-effect CSS imports (Fontsource weight files, etc.) have no TypeScript types.
 * This declaration silences TS2882 for them.
 * See: https://fontsource.org/docs/getting-started/install#typescript
 */
declare module "*.css" {}
