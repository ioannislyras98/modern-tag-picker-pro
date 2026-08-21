# Development

## Prerequisites

- Node.js 22 LTS with npm.
- Git.
- Microsoft Power Platform CLI for authenticated environment operations.
- A Dataverse development environment for model-driven host validation.
- On Windows, Visual Studio Build Tools/MSBuild when packaging the solution project.

Do not commit authentication profiles, tenant/environment identifiers that are not intended to be public, credentials, exported business data, or generated secret files.

## Install and verify

Run from the repository root:

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build:production
```

`npm ci` requires the committed lockfile and intentionally fails if it disagrees with `package.json`.

## Commands

| Command | Result |
| --- | --- |
| `npm run build` | Development PCF build. |
| `npm run build:production` | Optimized production PCF build. |
| `npm run clean` | Clear PCF build output. |
| `npm run lint` | Run configured ESLint/Power Apps rules. |
| `npm run lint:fix` | Apply supported automatic lint fixes. Review the diff. |
| `npm test` | Run Vitest once. |
| `npm run test:watch` | Run affected tests while editing. |
| `npm run typecheck` | Strict TypeScript check without emission. |
| `npm start` | Launch the PCF test harness. |
| `npm run start:watch` | Run the harness in watch mode. |
| `npm run refreshTypes` | Regenerate manifest types after a manifest change. |

Generated manifest types and build directories must be produced by the official scripts; do not hand-edit them.

## Test harness

Start the harness:

```powershell
npm start
```

Use representative `value` inputs:

```text

Urgent, Finance, Review
[{"name":"Urgent","color":"#D13438"},{"name":"Δοκιμή","color":"#0F6CBD"}]
[{"name":"broken"}
```

Also set `suggestionsJson` to a small JSON array and exercise:

- mouse selection and creation;
- Arrow Up/Down, Enter, Escape, empty-input Backspace, and Tab;
- duplicate, maximum-length, and maximum-count errors;
- custom colour enabled and disabled;
- long and Greek/other Unicode names;
- malformed-value preservation and deliberate recovery;
- legacy display followed by user-triggered JSON migration; and
- maker `readOnly` behavior.

The harness cannot fully reproduce the model-driven host. Validate `context.mode.isControlDisabled`, form save/reload, responsive width, and screen-reader behavior in a Dataverse development environment before release.

## Testing principles

Prefer behavior-focused tests for pure business logic and interaction contracts. Important regression areas are:

- null/empty/JSON/legacy/malformed parsing;
- exact raw-value preservation;
- stable serialization and no input mutation;
- Unicode-safe normalization and character limits;
- case-insensitive duplicate detection;
- invalid colour fallback and readable foreground choice;
- suggestion filtering, exclusion, exact-match priority, and stable source order; and
- create/select/remove/read-only keyboard flows.

Do not add tests that merely duplicate TypeScript or implementation details.

## Solution packaging

The solution project is `solution/ModernTagPickerProSolution/ModernTagPickerProSolution.cdsproj` and references the PCF project. Its publisher identity is Ioannis Lyras with customization prefix `il`; the control namespace is `IoannisLyras.Controls`.

After the production checks pass, restore and build the solution project from a suitable Windows developer shell:

```powershell
dotnet build .\solution\ModernTagPickerProSolution\ModernTagPickerProSolution.cdsproj --configuration Release
```

Or use MSBuild when working from a Visual Studio developer shell:

```powershell
msbuild .\solution\ModernTagPickerProSolution\ModernTagPickerProSolution.cdsproj /restore /t:Build /p:Configuration=Release
```

Inspect the solution project's `bin\Release` output and choose the unmanaged package for development or the managed package for downstream deployment. Package naming can vary with installed solution build tooling; verify the archive contents rather than scripting against an assumed filename.

Import requires an authenticated environment and remains a manual operation. See [Dataverse setup](DATAVERSE_SETUP.md#authenticated-cli-import).

## Change checklist

Before opening a pull request:

1. Run typecheck, lint, tests, and the production build.
2. Run the harness for any interaction change.
3. Validate in a model-driven app for lifecycle/host changes.
4. Update configuration and architecture docs for contract changes.
5. Confirm no credentials, environment data, or generated build output entered the diff.

GitHub Actions repeats install, lint, tests, and the production build on pull requests and pushes to `main`.
