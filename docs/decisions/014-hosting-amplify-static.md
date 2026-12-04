# 014 — Hosting: two static AWS Amplify apps, deployed from this machine

**Status:** Decided on 3 December 2026, under the owner's approval to create the hosting for the two apps (decision 013). No other cloud resource is created in this run.

## Context

Build-spec section 4 chooses AWS Amplify Hosting, one Amplify app per application folder. The repository is not yet connected to Amplify, and the deadline run (decision 013) needs both apps public, free and without login. The pre-flight test showed that the deploying user may create Amplify apps, branches and deployments.

## Decision

- Two Amplify apps on the static platform (`WEB`), one per application folder, each with a `main` production branch:
  - Lease Check: <https://main.d1fslx9m5womam.amplifyapp.com>
  - Inspection Finder: <https://main.d2hc4syzeeboag.amplifyapp.com>
- Each app is built locally with Next.js 15 (`15.5.29`) as a static export (`output: "export"`, which writes the `out` folder; Next.js 15 static exports guide). Server components run at build time and read the city files from disk; the page then reads the city portals from the browser through the live driver, which is the free path of build-spec section 9.1.
- A deployment is a manual deployment with the AWS CLI: `aws amplify create-deployment` returns a `jobId` and a `zipUploadUrl`; the zip of `out` is uploaded to that URL; `aws amplify start-deployment --job-id` publishes it (AWS CLI reference for both commands, read on 3 December 2026). The script is `scripts/deploy-app.ts`.
- No account identifier is written into the repository. The app IDs above are part of the public URLs and are not secret.

## Options considered

- **Amplify connected to the GitHub repository**, with server rendering (`WEB_COMPUTE`). This is the build spec's target. It needs the GitHub connection, which does not exist yet. Kept for the `infrastructure` spec.
- **GitHub Pages.** The owner's fallback, used only if Amplify failed the pre-flight test. It did not.
- **Static Amplify apps deployed from this machine.** Chosen: it works now, it is the build spec's hosting service, and it moves to a Git-connected app later without changing the app code.

## Consequences

- Report pages have stable addresses with the place in the query string (`/report/?city=…&place=…`), because a static export cannot generate a page for every place. Build-spec section 12.7 also asks for server-rendered report pages with a preview image and description for sharing. Those need server rendering, so they stay planned for the Git-connected Amplify app.
- Each deployment is a manual step run after the checks pass; the `infrastructure` spec replaces it with Amplify's own pipeline.
