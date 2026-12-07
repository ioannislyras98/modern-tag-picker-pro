# Modern Tag Picker Pro

Modern Tag Picker Pro is an accessible React Power Apps Component Framework (PCF) field control for model-driven Power Apps. It turns a Dataverse multiline text column into a compact tag/chip picker while keeping the MVP self-contained: selected tags are stored as JSON in the bound column and suggestions are supplied through control configuration.

The current implementation is **Text Mode MVP**. Relational Dataverse tables and `context.webAPI` integration are deliberately outside this milestone; see the [roadmap](docs/ROADMAP.md).

## Features

- Displays selected tags as wrapping Fluent UI-style chips with readable foreground colours.
- Filters configured suggestions case-insensitively and excludes selected tags.
- Creates normalized tags when `allowCreate` is enabled.
- Optionally lets the user choose a colour for a **newly created tag**; it does not recolour existing or suggested tags.
- Prevents empty names, case-insensitive duplicates, overlong names, and selections beyond the configured limit.
- Supports mouse and keyboard interaction: Arrow keys, Enter, Escape, Backspace, and normal Tab order.
- Supplies combobox/listbox semantics, focus indicators, accessible remove labels, and live add/remove announcements.
- Respects the Dataverse disabled state and the maker-configured `readOnly` property.
- Safely handles null, empty, JSON, legacy comma-separated, and malformed stored values.
- Preserves an untouched legacy or malformed bound value; no migration or replacement is emitted merely because the control rendered it.

## Storage format

The bound multiline text column contains a JSON array:

```json
[
  {
    "name": "Urgent",
    "color": "#D13438"
  },
  {
    "name": "Finance",
    "color": "#0078D4"
  }
]
```

`name` is required. `id` and `color` are optional. User text is rendered as text, never injected as HTML.

Legacy comma-separated values such as `Urgent, Finance, Review` are displayed for compatibility. The original raw string remains unchanged until the user makes a tag change, at which point the value is deliberately migrated to JSON. Malformed JSON produces a validation state and is likewise preserved until the user explicitly replaces/corrects it. Details are in [Configuration](docs/CONFIGURATION.md#stored-value-compatibility).

## Architecture

The PCF lifecycle adapter translates manifest inputs into an immutable React configuration and exposes changed JSON through `getOutputs`. UI state and keyboard interaction live in React components/hooks; parsing and serialization are isolated behind the Text Mode repository/service boundary; normalization, validation, duplicate detection, colour handling, and suggestion filtering remain framework-independent and unit-testable.

```text
Dataverse multiline column
        ⇅ PCF lifecycle adapter
Text repository / serialization service
        ⇅ immutable tag state
React picker, chips, input, suggestions, validation
```

No Web API request is made in Text Mode. See [Architecture](docs/ARCHITECTURE.md) for lifecycle and preservation details.

## Prerequisites

- Node.js 22 LTS and npm.
- [Microsoft Power Platform CLI](https://learn.microsoft.com/power-platform/developer/cli/introduction) (`pac`) for authentication, solution import, or environment deployment.
- A Power Apps environment with Dataverse and permission to import solutions/customize forms.
- For local solution packaging: a current .NET SDK or MSBuild with the Power Platform solution build targets restored by NuGet.

## Get started

From the repository root:

```powershell
npm ci
npm run build
npm start
```

`npm start` opens the PCF test harness. The harness is useful for interaction testing, but final validation must be performed on a model-driven form because host disabled/read-only behavior is supplied by Power Apps.

### Development commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the exact dependencies from the lockfile. |
| `npm run build` | Build the control in development mode. |
| `npm run build:production` | Create an optimized production PCF build. |
| `npm run lint` | Run the PCF ESLint rules. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run typecheck` | Run strict TypeScript checking without emitting files. |
| `npm start` | Start the PCF test harness. |
| `npm run clean` | Remove PCF build output. |

See [Development](docs/DEVELOPMENT.md) for the full verification and solution-build workflow.

## Dataverse setup

[Download the unmanaged solution 0.2.1.0](ModernTagPickerProSolution_0_2_1_0.zip) for a development environment. In Power Apps, select the target environment, open **Solutions → Import solution**, and choose the ZIP without extracting it. After import, add the control to a multiline text column on a model-driven form. Configure suggestions, save and publish the form, then verify that selected tags persist after reopening a test record.

SHA-256: `022342442f342d5eedaafc7f18efdd3245148234c5ebf626c9acf45b19fcb9aa`


1. Import an unmanaged package for development or a managed package for a downstream/test environment.
2. Create or select a **Multiline Text** column. A maximum length of **100,000 characters** is recommended for this control; it leaves generous room for the bounded MVP data plus JSON overhead without defaulting to the platform maximum.
3. Add the column to a model-driven main form.
4. Add **Modern Tag Picker Pro** as the column component and bind `value` to that column.
5. Configure the input properties, then save and publish the form.
6. Test create/select/remove behavior and test both a disabled/read-only record and `readOnly=true`.

Authenticated CLI import and maker-portal instructions are in [Dataverse setup](docs/DATAVERSE_SETUP.md).

## Configuration

| Property | Type / usage | Default | Description |
| --- | --- | --- | --- |
| `value` | Multiple / bound | — | JSON tag array stored in the multiline text column. |
| `suggestionsJson` | Multiple / input | empty | Optional JSON array of suggestion objects. |
| `allowCreate` | TwoOptions / input | `true` | Allows a valid typed value to become a new tag. |
| `allowCustomColors` | TwoOptions / input | `false` | Shows a colour chooser for newly created tags only. |
| `defaultTagColor` | SingleLine.Text / input | `#0F6CBD` | Fallback chip colour; accepts CSS hex notation. |
| `maximumTags` | Whole.None / input | `20` | Maximum selected tags; normalized to `1`–`100`. |
| `maximumTagLength` | Whole.None / input | `50` | Maximum characters per tag; normalized to `1`–`250`. |
| `placeholder` | SingleLine.Text / input | `Add a tag` | Input placeholder. |
| `readOnly` | TwoOptions / input | `false` | Additional maker-controlled read-only state. |
| `showTagCount` | TwoOptions / input | `true` | Displays the selected count and configured limit. |
| `ariaLabel` | SingleLine.Text / input | `Tags` | Accessible name for the picker. |

See [Configuration](docs/CONFIGURATION.md) for examples, property interactions, and validation behavior.

## Current limitations

- Text Mode uses one bound column; it does not provide normalized relational records, Dataverse-level uniqueness, assignment auditing, or server-side search.
- Suggestions are static configuration JSON and are filtered in the client.
- Custom colours apply only while creating a new tag when enabled; there is no edit-colour action for an existing tag.
- Recent tags, usage ranking, bulk paste, custom delimiters, and richer theming are future work.
- The MVP targets model-driven forms. `context.webAPI` is not used or assumed to be available.
- Text Mode parsing and configured suggestions are synchronous, so the MVP has no observable data-loading interval; asynchronous loading behavior belongs to a future repository.

## Roadmap

- **Phase 1 — Text Mode MVP:** accessible picker, JSON storage, static suggestions, validation, read-only support, and safe legacy/malformed handling.
- **Phase 2 — Advanced Text Mode:** recent/ranked tags, bulk paste, configurable delimiters, and richer validation/theme behavior.
- **Phase 3 — Relational Mode:** Dataverse Tag/Assignment data, server-side search, associations, and security-aware creation through a host-capability-aware repository.

See the detailed [roadmap](docs/ROADMAP.md).

## Contributing and security

Contributions are welcome; start with [CONTRIBUTING.md](CONTRIBUTING.md). Please report suspected vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in a public issue.

## License

Copyright © 2026 Ioannis Lyras. Released under the [MIT License](LICENSE).
