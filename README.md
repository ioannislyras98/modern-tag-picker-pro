# Modern Tag Picker Pro

Modern Tag Picker Pro is an accessible React Power Apps Component Framework (PCF) field control for model-driven Power Apps. It provides the Azure DevOps-style tag interaction people expect: selected chips with an X remove action, a searchable dropdown of existing tags, and optional creation from typed text.

The control supports two explicit storage modes:

- **Text Mode** stores a JSON tag array in the bound Dataverse Multiline Text column and can use configuration-supplied suggestions.
- **Relational Mode** reads a shared Dataverse Tag table and creates/deletes rows in a target-specific Assignment table through `context.webAPI`.

Text Mode remains the default and backward-compatible mode. Relational Mode is implemented in source, but hosted Dataverse acceptance is still a required manual release gate.

## Features

- Displays selected tags as wrapping chips with readable foreground colours.
- Opens an accessible dropdown, filters suggestions/search results case-insensitively, and excludes selected tags.
- Selects existing tags with the mouse or Arrow keys plus Enter.
- Creates normalized tags from typed text when `allowCreate=true`.
- Removes a selected tag with its X button; in Relational Mode this deletes only the assignment, never the shared catalog tag.
- Optionally lets the user choose a colour for a newly created tag.
- Prevents empty names, case-insensitive duplicates, overlong names, and selections beyond the configured limit.
- Supports Escape, empty-input Backspace, normal Tab order, combobox/listbox semantics, focus indicators, tag-specific remove labels, and live announcements.
- Respects the Dataverse disabled state and the maker-configured `readOnly` property.
- Preserves untouched legacy or malformed Text Mode values instead of rewriting them during render.

## Storage modes

### Text Mode

The bound multiline text column contains a JSON array:

```json
[
  { "name": "Urgent", "color": "#D13438" },
  { "id": "finance", "name": "Finance", "color": "#0078D4" }
]
```

`name` is required. `id` and `color` are optional. Legacy comma-separated values such as `Urgent, Finance, Review` remain compatible: the exact raw value is retained until the user makes a tag change, when it is deliberately migrated to JSON. A malformed JSON-looking value produces an error and remains unchanged until explicit recovery.

### Relational Mode

Relational Mode uses:

```text
Target record (for example new_workitem)
        |
        | 1:N
        v
Target-specific assignment (for example il_workitemtagassignment)
        |
        | N:1
        v
Shared tag catalog (il_tag)
```

The canonical example schema, relationships, alternate keys, security privileges, JSON configuration, and migration procedure are in [Dataverse Relational Setup](docs/DATAVERSE_RELATIONAL_SETUP.md).

Relational add/remove operations are immediate Web API writes. They are not rolled back when a user later cancels or closes the form. A saved record ID is required before tags can be changed.

Migration is never automatic. When a saved record has valid Text Mode tags and no relational assignments, the control offers an explicit **Migrate N tags** action. It creates catalog/assignment rows sequentially and preserves the original `value` for rollback. Bulk/environment migration still requires a reviewed process.

## Prerequisites

- Node.js 22 LTS and npm.
- [Microsoft Power Platform CLI](https://learn.microsoft.com/power-platform/developer/cli/introduction) (`pac`) for authentication, solution import, or environment deployment.
- A Power Apps environment with Dataverse and permission to import solutions and customize forms.
- For local solution packaging, a current .NET SDK or MSBuild with the Power Platform solution build targets restored by NuGet.

## Get started

From the repository root:

```powershell
npm ci
npm run build
npm start
```

`npm start` opens the PCF test harness at `http://localhost:8181`. It is useful for Text Mode rendering and interaction tests. It cannot reproduce a saved Dataverse record, `context.webAPI`, table security, or relationship behavior, so Relational Mode and final host lifecycle behavior must be tested on a model-driven form.

If the harness shows **Legacy comma-separated tags**, its `value` input contains plain text such as `TEST`; use a valid JSON array to remove the warning. If it shows **Suggestions JSON is malformed**, set `suggestionsJson` to a valid JSON array such as `[{"name":"Urgent","color":"#D13438"}]` or to an empty value. If no X/input is visible, set `readOnly=false` and ensure the harness disabled state is off.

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

For Text Mode:

1. Import the solution package.
2. Create or select a Multiline Text column; 100,000 characters is the recommended maximum for the configured limits.
3. Add it to a model-driven main form and attach **Modern Tag Picker Pro**.
4. Bind `value` to that column, leave `useRelationalStorage=false`, configure optional inputs, save, and publish.

For Relational Mode:

1. Create `il_tag` and a target-specific assignment table with the documented relationships and active alternate keys.
2. Grant the minimum security-role privileges.
3. Bind `entityId` directly to the target table's primary key, set/bind `entityName` to its logical name, and supply `relationalConfigJson`.
4. Set `useRelationalStorage=true`, save, and publish.
5. Test only on saved records and verify the immediate-write/cancel behavior.

See [Dataverse Setup](docs/DATAVERSE_SETUP.md) and [Dataverse Relational Setup](docs/DATAVERSE_RELATIONAL_SETUP.md).

## Configuration

| Property | Type / usage | Default | Description |
| --- | --- | --- | --- |
| `value` | Multiple / bound | empty | Text Mode JSON in a Multiline Text column; unchanged in Relational Mode. |
| `suggestionsJson` | Multiple / input | empty | Text Mode suggestion objects. |
| `allowCreate` | TwoOptions / input | `true` | Allows creation when there is no exact existing match. |
| `allowCustomColors` | TwoOptions / input | `false` | Shows a colour chooser for newly created tags only. |
| `defaultTagColor` | SingleLine.Text / input | `#0F6CBD` | Fallback chip colour; accepts opaque CSS hex notation. |
| `maximumTags` | Whole.None / input | `20` | Maximum selected tags; normalized to `1`-`100`. |
| `maximumTagLength` | Whole.None / input | `50` | Maximum characters per name; normalized to `1`-`250`. |
| `placeholder` | SingleLine.Text / input | `Add a tag` | Input placeholder. |
| `readOnly` | TwoOptions / input | `false` | Additional maker-controlled read-only state. |
| `showTagCount` | TwoOptions / input | `true` | Displays the selected count and configured limit. |
| `ariaLabel` | SingleLine.Text / input | `Tags` | Accessible name for the picker. |
| `useRelationalStorage` | TwoOptions / input | `false` | Selects the Web API-backed relational repository. |
| `entityId` | SingleLine.Text / input | empty | Current saved record GUID for Relational Mode. |
| `entityName` | SingleLine.Text / input | empty | Current target table logical name. |
| `relationalConfigJson` | Multiple / input | empty | Required table, entity-set, column, lookup, and navigation names. |

See [Configuration](docs/CONFIGURATION.md) for the exact relational JSON contract and property interactions.

## Important boundaries

- Storage mode is explicit. A Relational Mode configuration, API, offline, permission, or unsaved-record error does not silently write to the Text Mode column.
- `suggestionsJson` is a Text Mode source; Relational Mode searches active catalog rows.
- There is no automatic JSON-to-relational migration or dual write; the guarded per-record migration action requires an explicit click and preserves `value`.
- Relational operations complete independently of the form's Save/Cancel transaction.
- Tag renaming, recolouring existing catalog entries, bulk paste, and automated environment deployment are not included.
- Relational Mode requires hosted model-driven acceptance before production deployment.

See the detailed [Architecture](docs/ARCHITECTURE.md) and [Roadmap](docs/ROADMAP.md).

## Contributing and security

Contributions are welcome; start with [CONTRIBUTING.md](CONTRIBUTING.md). Report suspected vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in a public issue.

## License

Copyright © 2026 Ioannis Lyras. Released under the [MIT License](LICENSE).
