# Roadmap

The roadmap separates implemented source behavior from release evidence. An item can be code-complete while still requiring hosted Dataverse validation before it is considered production-ready.

## Phase 1 - Text Mode MVP (implemented)

- React field PCF bound to a Dataverse Multiline Text column;
- JSON parsing and stable serialization;
- safe empty, legacy comma-separated, and malformed-value handling;
- configured client-side suggestions;
- select, create, remove, duplicate prevention, limits, and optional creation colour;
- host/maker read-only behavior;
- keyboard navigation and baseline ARIA/live announcements;
- business-logic/component tests, production build, CI, solution project, and documentation.

Text Mode release acceptance still includes an authenticated model-driven form pass because the local harness cannot fully reproduce host lifecycle and save/reload behavior.

## Phase 2 - Relational Mode (implemented in source; hosted acceptance pending)

Implemented scope:

- optional `useRelationalStorage` repository selection while preserving Text Mode compatibility;
- strict maker-supplied metadata configuration;
- shared `il_tag` catalog search through the supported PCF Web API;
- target-specific assignment loading, creation, and deletion;
- typed catalog creation with normalized-name uniqueness expectations;
- guarded, explicit per-record migration that preserves the bound Text value;
- saved-record, read-only, unavailable capability/offline, loading, and request-error states;
- X removal of the assignment only, never the shared Tag row; and
- documentation for exact tables, relationships, alternate keys, security roles, migration, and form-transaction semantics.

Required release evidence:

- deploy the schema/control to an authenticated development Dataverse environment;
- validate entity-set/navigation metadata against a real target table;
- verify alternate-key concurrency and permission-denied paths;
- verify assignment visibility for the environment's ownership/sharing model;
- verify immediate Web API writes remain after form Cancel/close;
- complete responsive, keyboard, and screen-reader acceptance; and
- validate managed/unmanaged solution packages after the manifest change.

No automated environment deployment is enabled; these checks remain manual and environment-specific.

## Phase 3 - Advanced picker capabilities (future)

Candidate work:

- recent tags and usage ranking;
- bulk paste and multiple-tag parsing;
- configurable delimiters;
- larger-list paging/caching and richer empty/loading states;
- tag administration, rename/recolour governance, and inactive-tag presentation policy;
- compensating/reconciliation tooling for partial create-plus-assignment failures;
- expanded component accessibility/integration tests;
- stronger platform theme integration and localization; and
- optional migration tooling with dry-run, audit, and rollback reports.

New work must preserve the explicit storage boundary: no implicit fallback, automatic destructive migration, or hidden dual write.

## Distribution (future release work)

- validate both unmanaged development and managed release packages;
- publish signed/checksummed GitHub Release assets;
- prepare PCF Gallery metadata after hosted-environment evidence exists; and
- consider inclusion in a broader Dataverse UX Toolkit without coupling the standalone control to that toolkit.

CI currently verifies source install, lint, tests, and production build. It does not publish a release or mutate a Dataverse environment.
