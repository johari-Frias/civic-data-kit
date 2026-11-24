---
inclusion: fileMatch
fileMatchPattern: ["infra/**"]
---

# Infrastructure and operations

Source: docs/build-spec.md section 14 and operating rule 6. Infrastructure is AWS CDK in TypeScript, in `infra/`.

Take every CDK construct, property and service setting from the matching Kiro power (`aws-infrastructure-as-code`, `aws-amplify`, `aws-step-functions`, `aws-observability`, `aws-agentcore`) or official documentation, never from memory.

## Safeguards

- Show the planned change and get approval before creating, changing or deleting cloud resources, and before any action that cannot be undone. Run `cdk diff` and show it before any deploy.
- Never commit secrets, tokens or keys.
- Keep the spending alarm in place. It is a smoke detector, not a budget. Never use it as a reason to reduce quality.
- Do not pick oversized or duplicate resources. Pick what serves users best.

## CDK stacks

| Stack | Contains |
|---|---|
| Data | Aurora PostgreSQL, S3 buckets for raw copies and snapshots |
| Ingest | Step Functions state machine, Python Lambda functions, nightly EventBridge rule |
| Api | API Gateway, Lambda functions, WAF |
| Ai | Bedrock access, guardrail, AgentCore runtime for the ask agent |
| Ops | CloudWatch alarms, dashboards, synthetic checks, spending alarm |

Hosting is two Amplify apps, one per application folder (`apps/lease-check`, `apps/inspection-finder`). **Confirm** the Next.js version Amplify Hosting supports before changing the pinned Next.js 15.

## Environments and deployment profiles

- Two environments: `dev` and `prod`.
- A deployment profile in `deployments/<name>.json` holds: display name, enabled cities, default city, optional neighbourhood bounds, branding, languages and feature switches. It holds no secrets.
- The whole system deploys into any AWS account with one documented command and a profile name. Prove it by deploying into a second, separate account. Document it in `docs/deploy.md`.

## Feature switches

`warehouse`, `ai.explain`, `ai.ask`, `map`, `comparison`, `lang.es`. With every switch off, both apps still work through the live driver.

## Configuration and secrets

- Secrets live in AWS Secrets Manager or Parameter Store.
- The Amazon Location key is restricted to the apps' domains. **Confirm** the key setup from official documentation.
- The Socrata app token is public by nature and is configured per deployment.

## Security

- WAF request limits on all routes, with stricter limits on AI routes.
- Logs never contain user queries joined with location, and never contain blocked-field values.

## Monitoring

- Synthetic checks for each app: home loads, a search returns suggestions, a report renders.
- Alarms on: synthetic failure, API error rate, API response speed, pipeline failure, schema change detected, stale dataset, checker rejection rate, spend.
- A dashboard per environment.
- Document each alarm and what to do in `docs/runbook.md`.

## Requirements

- IF the API does not respond, THEN THE SYSTEM SHALL fall back to the live driver.
- WHILE AI features are switched off, THE SYSTEM SHALL provide every other feature unchanged.
