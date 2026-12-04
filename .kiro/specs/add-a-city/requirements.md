# Requirements: add-a-city

> **Approval.** Approved under the owner's standing approval for specs 3 to 7 when they match the build specification (`docs/decisions/013-deadline-run-scope.md`, scope item 3: "spec 7 `add-a-city`, shown by adding Austin"). This spec covers docs/build-spec.md sections 17.5, 17.7 and 19 and PLAN.md row 7, with nothing cut and nothing added.

## Introduction

`add-a-city` is the repeatable process that adds a city to the Civic Data Kit with Kiro. It covers docs/build-spec.md section 17.5 (the `add-a-city` skill), section 17.7 (the "add a city" workflow) and section 19 (the ten steps of adding a city), and PLAN.md row 7.

The skill `.kiro/skills/add-a-city/SKILL.md` and the workflow `.kiro/workflows/add-a-city.workflow.json` were written during setup (`docs/kiro-log.md`, "Setup: Kiro configuration"). This spec checks them against the build specification and fixes the gaps it finds. It does not rewrite them. The gap review is in design.md, "Skill and workflow against the build specification".

The process is shown by adding Austin, the city build-spec section 7.2 lists after New York City and Chicago: "Austin Code Complaint Cases" (`6wtj-zbtb` on `data.austintexas.gov`) for Lease Check and "Food Establishment Inspection Scores" (`ecmv-9xxi` on `datahub.austintexas.gov`) for Inspection Finder. Section 7.3 says the Austin cases are complaint cases, not violations, and must be labelled as complaints.

Adding a city changes only files under `cities/<city>/`, the city's deployment profiles under `deployments/`, its log `docs/deployments/<city>.md`, `docs/kiro-log.md` and `PLAN.md`. A city that needs a change anywhere else has found a gap in the skeleton. The gap is fixed through its own spec, never inside this process.

This spec makes no change to docs/build-spec.md. It adds no code to `skeleton/`, `apps/`, `services/` or `scripts/`, and no new test suite: the checks it relies on already run over every folder under `cities/` (`pnpm test:conformance`, `pnpm test:glossary`, `pnpm check:privacy`, and `pnpm verify`).

## Glossary

- **Purpose:** what a dataset is for: housing records for Lease Check, or restaurant inspections for Inspection Finder.
- **Requested column:** a column the mapping names in `fields`, `place`, the severity rule or `recordUrlTemplate`. Only requested columns are ever asked of a portal (`.kiro/steering/city-mapping.md`).
- **Blocked field:** a source column that can hold a person's name or contact details, listed under `blockedFields`. It is never requested, saved or shown.
- **Evidence:** the record of a fact: the tool or URL that gave it, the UTC time of the read, and whether the read went through the socrata MCP server or straight to the portal.
- **Skeleton gap:** a change outside the allowed paths that a city needs before it can be added.
- **Allowed paths:** `cities/<city>/`, `deployments/` profiles, `docs/deployments/<city>.md`, `docs/kiro-log.md` and `PLAN.md`.

## Requirements

### Requirement 1: The skill

**User Story:** As a developer who forks the kit, I want Kiro to know how to add a city when I ask it to, so that the steps are always the same.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the skill at `.kiro/skills/add-a-city/SKILL.md`, with the front matter `name: add-a-city` and the description of build-spec section 17.5: "Adds a new city to the Civic Data Kit. Use when asked to add, onboard or map a city or dataset."
2. THE skill SHALL tell the agent to follow build-spec section 19 step by step, to use the `data-detective` agent for discovery and mapping, and not to finish until the conformance suite passes and the glossary is drafted.
3. THE skill SHALL list the ten steps of build-spec section 19 in order, each with what section 19 asks of it, including the `pnpm snapshot:save` command and the rule that a dataset whose full snapshot would be larger than 10 MB uses scope `places` (step 8).
4. THE skill SHALL keep the rules of section 19 and `.kiro/steering/add-a-city.md`: no code outside `cities/`, no fact from memory, blocked fields never saved, glossary entries never marked reviewed by the agent, and done only when `pnpm test:conformance`, `pnpm test:glossary` and `pnpm check:privacy` pass.
5. WHERE Kiro's documentation describes the skill file format, THE skill SHALL follow that format (build-spec section 17.5, "**Confirm** the skill file format").

### Requirement 2: The workflow

**User Story:** As a maintainer, I want "add a city" as a workflow, so that discovery, mapping and the checks repeat until they all pass.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the workflow at `.kiro/workflows/add-a-city.workflow.json`, taking the city as its input.
2. THE workflow SHALL run, in order: discover datasets, draft mappings, run conformance, review privacy, draft the glossary (build-spec section 17.7).
3. WHILE any of conformance, the privacy review or the glossary check fails, THE workflow SHALL repeat the conformance, privacy and glossary steps.
4. WHEN conformance, the privacy review and the glossary check all pass, THE workflow SHALL stop repeating.
5. IF the checks still fail after the workflow's largest number of rounds, THEN THE workflow SHALL pause for a person and SHALL NOT report success.
6. THE workflow SHALL give the discovery, mapping, conformance and glossary steps to the `data-detective` agent and the privacy review to the `privacy-reviewer` agent, and SHALL allow edits only under `cities/<city>/`.
7. WHERE Kiro's documentation describes the workflow file format, THE workflow SHALL follow that format (build-spec section 17.7, "**Confirm** the workflow file format").

### Requirement 3: City configuration (step 1)

**User Story:** As a renter or diner, I want to see the city's own terms and disclaimer, so that I know the rules the city set for its data.

#### Acceptance Criteria

1. WHEN a city is added, THE SYSTEM SHALL create `cities/<city>/city.json` with `key`, `name`, `region`, `timezone`, `mapCentre`, `apps` and `terms`, valid against core's city schema.
2. THE `terms.url` SHALL be the terms of use link the portal publishes, and `terms.disclaimer` SHALL be the disclaimer text copied from the portal word for word, never paraphrased.
3. THE `apps` list SHALL name each app for which the city has at least one dataset of that app's purpose.
4. THE `mapCentre` SHALL be computed from the coordinates of the city's datasets, with the query recorded as evidence.

### Requirement 4: Datasets and facts (step 2)

**User Story:** As a maintainer, I want every dataset ID, column and value checked against the live portal, so that no mapping rests on a guess.

#### Acceptance Criteria

1. WHEN a city is added, THE SYSTEM SHALL find the dataset for each purpose with the socrata MCP server or the portal's catalogue, using the `data-detective` agent.
2. THE SYSTEM SHALL write no dataset ID, domain, column name, value or terms link that was not read from the live portal, an MCP tool or the saved fixtures.
3. WHEN a fact is read, THE SYSTEM SHALL record its evidence in `docs/deployments/<city>.md`: the tool or URL, the UTC time and whether the read went through the MCP server or straight to the portal.
4. IF the MCP server does not answer, THEN THE SYSTEM SHALL read the portal directly and record that it did so.
5. IF a fact cannot be verified, THEN THE SYSTEM SHALL stop that part, say so and ask, and SHALL NOT write the fact.
6. WHEN a Socrata dataset is added, THE SYSTEM SHALL confirm that it answers on the `/resource/{id}.json` path (build-spec section 22).
7. WHEN a city is added, THE SYSTEM SHALL record whether each dataset publishes unit counts and official building identifiers (build-spec section 22).

### Requirement 5: Fixtures (step 3)

**User Story:** As a maintainer, I want the column list and a sample saved, so that the mapping can be checked offline.

#### Acceptance Criteria

1. THE SYSTEM SHALL save `cities/<city>/fixtures/<datasetKey>.columns.json`, holding `fieldName`, `name` and `dataTypeName` of every column the portal's column list returns, and nothing else from that list.
2. THE SYSTEM SHALL save `cities/<city>/fixtures/<datasetKey>.sample.json`, read with an explicit `$select` that names no blocked field.
3. THE sample SHALL hold every row of a small set of chosen places, so that it shows the dataset's status values, categories and rejects where they exist.
4. THE SYSTEM SHALL save the dataset's metadata in `<datasetKey>.meta.json` and the value counts used for the mapping in `<datasetKey>.profile.json`, with no value of a blocked field.
5. THE SYSTEM SHALL never save a column's top values (`cachedContents`) from the column list.

### Requirement 6: Mapping (step 4)

**User Story:** As a maintainer, I want each dataset translated into the shared model with its choices explained, so that a reviewer can check every field.

#### Acceptance Criteria

1. THE SYSTEM SHALL write `cities/<city>/<datasetKey>.mapping.json` for each dataset, valid against core's mapping schema.
2. FOR every field the mapping names, THE SYSTEM SHALL quote, in `docs/deployments/<city>.md`, the column found in the saved column list and why it was chosen.
3. THE mapping SHALL list under `blockedFields` every column that can hold a person's name or contact details: owner, respondent, licensee, operator, inspector, complainant, phone, email, apartment or unit number, and any free-text column that can embed them.
4. THE mapping SHALL take severity only from a mapping rule, and SHALL use `{ "rule": "none" }` when the city publishes no severity.
5. THE mapping SHALL set `kind` to the kind of record the city publishes, so complaint cases are `complaint` and are never labelled as violations.
6. WHEN the identifier column uses placeholder values that mean "no identifier", THE mapping SHALL list them under `place.emptyIdValues`, with the counts recorded in `docs/deployments/<city>.md`.
7. WHERE the dataset publishes its own caveat, THE mapping SHALL copy it word for word as `notice`.

### Requirement 7: Conformance (step 5)

**User Story:** As a maintainer, I want the mappings checked automatically, so that a bad mapping never reaches users.

#### Acceptance Criteria

1. WHEN a mapping file is written or changed, THE SYSTEM SHALL run `pnpm test:conformance` and fix the city's files until it passes.
2. WHEN a mapping file names a column that is absent from the dataset's column list, THE SYSTEM SHALL reject the mapping and name the missing column.
3. WHEN a raw row cannot be normalised, THE SYSTEM SHALL add it to the rejects list with a reason and SHALL NOT drop it.
4. IF conformance can only pass with a change outside the allowed paths, THEN THE SYSTEM SHALL stop and treat it as a skeleton gap (requirement 12).

### Requirement 8: Privacy review (step 6)

**User Story:** As a person named in a city's records, I want my name kept out of the apps, so that a lookup app never exposes me.

#### Acceptance Criteria

1. WHEN a city's files are drafted, THE SYSTEM SHALL run the `privacy-reviewer` agent on `cities/<city>/` and fix every finding.
2. IF the `privacy-reviewer` agent cannot be started, THEN THE SYSTEM SHALL carry out its checks as `.kiro/agents/privacy-reviewer.md` defines them and record that it did so.
3. WHEN a raw row is read, THE SYSTEM SHALL remove every blocked field before any other step.
4. THE SYSTEM SHALL list a free-text column in `privacyReview` only with the evidence of a scan of its values, and SHALL mark it for a person's confirmation in `docs/deployments/<city>.md`.
5. WHEN the city's files are final, THE SYSTEM SHALL run `pnpm check:privacy` and it SHALL pass.

### Requirement 9: Glossary drafts (step 7)

**User Story:** As a renter or diner, I want each type of record explained in plain words, and as a maintainer, I want a person to approve every explanation first.

#### Acceptance Criteria

1. THE SYSTEM SHALL draft one entry in `cities/<city>/glossary.json` for every category in the saved samples, in English and Spanish, with the official wording as the only source in `sourceText`.
2. THE SYSTEM SHALL mark every drafted entry `"reviewed": false` with an empty `reviewedBy`, and SHALL never set `"reviewed": true`.
3. WHEN the glossary is written, THE SYSTEM SHALL run `pnpm test:glossary` and it SHALL pass.
4. THE plain wording SHALL follow `.kiro/steering/plain-language.md` and SHALL never judge an owner, a landlord or a business.

### Requirement 10: Snapshot (step 8)

**User Story:** As a user, I want the app to show saved data, labelled with its date, when the city's portal does not answer.

#### Acceptance Criteria

1. WHEN the city's mappings pass conformance, THE SYSTEM SHALL run `pnpm test:live` and then save a snapshot of each dataset with `pnpm snapshot:save`, in the format of build-spec section 6.5.
2. WHERE a dataset's full snapshot would be larger than 10 MB, THE SYSTEM SHALL use scope `places`.
3. THE snapshot SHALL hold only the mapping's requested columns.
4. WHEN a snapshot is saved, THE SYSTEM SHALL run `pnpm check:privacy` and record the command, scope, place IDs, row counts and file sizes in `docs/deployments/<city>.md`.

### Requirement 11: Deployment profiles (step 9)

**User Story:** As an organisation running its own deployment, I want the new city in my deployment's profile.

#### Acceptance Criteria

1. WHERE `deployments/` holds deployment profiles, THE SYSTEM SHALL add the city to each profile whose apps the city serves.
2. WHILE no `deployments/` folder exists, THE SYSTEM SHALL record in `docs/deployments/<city>.md` that step 9 was not done and why.

### Requirement 12: Boundary and skeleton gaps

**User Story:** As a maintainer, I want adding a city to touch only city files, so that the kit's claim "add a folder, get a city" stays true.

#### Acceptance Criteria

1. WHEN a city is added, THE SYSTEM SHALL change only files under the allowed paths.
2. IF the city needs a change outside the allowed paths, THEN THE SYSTEM SHALL stop that part, record the gap under "Needs you" in PLAN.md and in `docs/deployments/<city>.md`, and SHALL NOT change the skeleton.
3. WHEN a skeleton gap is approved for a fix, THE SYSTEM SHALL fix it through its own spec before the city continues.

### Requirement 13: The apps offer the city

**User Story:** As a renter or diner, I want to pick the new city in the app.

#### Acceptance Criteria

1. WHEN a city's files are added and an app is rebuilt, THE SYSTEM SHALL offer the city in each app its `city.json` lists, with no change in `apps/` or `skeleton/` (lease-check requirement 3.3, inspection-finder requirement 3.3).
2. WHEN a city is added, THE SYSTEM SHALL confirm with a scripted headless browser check against each app's built `out/` folder, served locally, that the city picker lists the city, that a search in the city returns a place, and that the place's report opens with its source link and the city's disclaimer.
3. THE check SHALL save its log and screenshots to files and report their paths.

### Requirement 14: Logs

**User Story:** As a maintainer, I want a record of what each city's data looked like and what went wrong, so that the next city is easier.

#### Acceptance Criteria

1. WHEN a city is added, THE SYSTEM SHALL write `docs/deployments/<city>.md`: what the data looked like, what was unusual, what failed and how it was resolved, the evidence of every read, and the open questions for a person.
2. WHEN a task of this spec is closed, THE SYSTEM SHALL append an entry to `docs/kiro-log.md` (build-spec section 17.9).
3. WHEN a city is added, THE SYSTEM SHALL update the city's line in PLAN.md section 3.

### Requirement 15: Austin

**User Story:** As a renter or diner in Austin, I want Austin's complaint cases and food inspection scores in the apps.

#### Acceptance Criteria

1. THE SYSTEM SHALL add Austin with the two datasets of build-spec section 7.2, after verifying each ID, domain, column list and terms live: `6wtj-zbtb` on `data.austintexas.gov` for Lease Check and `ecmv-9xxi` on `datahub.austintexas.gov` for Inspection Finder.
2. THE Austin code complaint mapping SHALL have `kind` `complaint`, so the apps label its records as complaints (build-spec section 7.3).
3. THE SYSTEM SHALL block every Austin column that can hold a person's name or contact details, including the inspector's name and phone number and any free text typed by staff or the person who complained.
4. THE SYSTEM SHALL offer Austin in Lease Check and in Inspection Finder once both mappings pass conformance, the privacy review and the glossary check.

## Correctness properties

The build specification gives spec 7 no new property from section 16.2. The process is correct when these properties hold for every city it adds. Each is checked by a suite that already runs over every folder under `cities/`, so the new city's files are checked by the same code as New York and Chicago. Design.md, "Correctness properties", names the suite for each.

- **AC1 Every named column exists.** For every mapping of the city, every column in `fields`, `place`, the severity rule, `recordUrlTemplate`, `blockedFields` and `privacyReview` is in the saved column list (requirements 6.1, 7.2).
- **AC2 No row is lost.** For each saved sample, rows in equal records out plus rejects, with at least one record (property 1; requirement 7.3).
- **AC3 Status is total and single.** Every status value in each sample is in exactly one of the `open`, `closed` and `other` lists (property 3; requirement 6.1).
- **AC4 Dates are real.** No record's event or closed date is in the future in the city's time zone or before `firstYear` (property 4; requirement 6.1).
- **AC5 No blocked field survives.** No blocked column is requested, and no blocked column or email address appears in a fixture, sample, snapshot or glossary of the city (property 11; requirements 5.2, 8.3, 10.3).
- **AC6 Every category has wording.** Every category in each sample has a glossary entry, and every entry the agent drafted is `"reviewed": false` (requirements 9.1, 9.2).
- **AC7 Only allowed paths change.** The working tree's changes for the city are all under the allowed paths (requirement 12.1).
- **AC8 The apps offer the city.** Each app built from the repository lists the city exactly when its `city.json` names the app and it has a mapping for that app (kit-ui property KU7; requirement 13.1).
