# Roadmap

The roadmap separates the current Text Mode implementation from planned work. Items may change based on accessibility feedback, Dataverse constraints, and maintainer capacity.

## Phase 1 — Text Mode MVP

Current scope:

- React field PCF bound to a Dataverse multiline text column;
- JSON tag parsing and stable serialization;
- safe empty, legacy comma-separated, and malformed-value handling;
- configured client-side suggestions;
- select, create, and remove interactions;
- case-insensitive duplicate prevention and configurable limits;
- optional custom colour for newly created tags when explicitly enabled;
- read-only/disabled presentation;
- keyboard navigation and baseline ARIA/live-announcement support;
- pure business-logic tests, production build, CI, and solution project; and
- setup, configuration, architecture, and contribution documentation.

Release acceptance still requires validation in an authenticated model-driven app because the local harness cannot fully reproduce host lifecycle and form behavior.

## Phase 2 — Advanced Text Mode (future)

Candidate work:

- recent tags and usage ranking;
- bulk paste and multiple-tag parsing;
- configurable delimiters;
- larger-list filtering and richer empty/loading states;
- expanded component-level accessibility tests;
- stronger platform theme integration; and
- additional maker-facing validation and localization.

These features must retain the raw-value preservation contract and backward-compatible canonical JSON.

## Phase 3 — Relational Mode (future; not implemented)

Candidate design:

- a Dataverse Tag table plus Tag Assignment table or supported relationship;
- server-side search through a repository backed by the supported PCF Web API;
- create, associate, and disassociate operations;
- Dataverse-level normalized duplicate protection;
- maker-configurable table/column logical names;
- pagination, cancellation, retries, and observable error states;
- security-role-aware creation; and
- graceful behavior where the host does not expose the required API.

Relational Mode will not be added as direct Web API calls inside React. It will implement the repository contract and explicitly model asynchronous/loading/error behavior.

## Distribution (future release work)

- validate both unmanaged development and managed release packages;
- publish signed/checksummed GitHub Release assets;
- prepare PCF Gallery metadata after the component has hosted-environment evidence; and
- consider inclusion in a broader Dataverse UX Toolkit without coupling the standalone control to that toolkit.

No automated environment deployment or release publication is enabled in the MVP CI workflow.
