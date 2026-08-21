# Configuration

Modern Tag Picker Pro is attached to a Dataverse Multiline Text column on a model-driven form. Manifest inputs are normalized on every PCF update. `useRelationalStorage` selects one repository; the control never silently mixes Text and Relational storage.

## Properties

| Property | Manifest type | Usage | Runtime default | Rules |
| --- | --- | --- | --- | --- |
| `value` | `Multiple` | bound | empty | Text Mode tag JSON. Required for field-control placement; unchanged in Relational Mode. |
| `suggestionsJson` | `Multiple` | input | empty list | Text Mode suggestion objects. Invalid input does not change `value`. |
| `allowCreate` | `TwoOptions` | input | `true` | Enables creation for a valid typed name. Existing results remain selectable when false. |
| `allowCustomColors` | `TwoOptions` | input | `false` | Enables the colour chooser for a newly created tag only. |
| `defaultTagColor` | `SingleLine.Text` | input | `#0F6CBD` | Opaque CSS hex colour; invalid values use the default. |
| `maximumTags` | `Whole.None` | input | `20` | Normalized to inclusive range `1`-`100`. |
| `maximumTagLength` | `Whole.None` | input | `50` | Unicode-aware limit, normalized to `1`-`250`. |
| `placeholder` | `SingleLine.Text` | input | `Add a tag` | Visual hint; not the accessible name. |
| `readOnly` | `TwoOptions` | input | `false` | Prevents editing in addition to a host-disabled state. |
| `showTagCount` | `TwoOptions` | input | `true` | Shows selected count and effective maximum. |
| `ariaLabel` | `SingleLine.Text` | input | `Tags` | Accessible combobox/picker name. |
| `useRelationalStorage` | `TwoOptions` | input | `false` | `false` selects Text Mode; `true` selects Web API-backed Relational Mode. |
| `entityId` | `SingleLine.Text` | input | empty | Current saved record GUID; required in Relational Mode. |
| `entityName` | `SingleLine.Text` | input | empty | Current table logical name; must match `record.table`. |
| `relationalConfigJson` | `Multiple` | input | empty | Strict relational table/column/relationship metadata contract. |

An omitted optional property uses its runtime default. Designer labels and empty-value presentation can differ between Power Apps designer versions, so verify effective behavior after publishing.

## Choose one storage mode

### Text Mode (default)

```text
useRelationalStorage = false
value = <bound Multiline Text column>
suggestionsJson = <optional JSON array>
```

The picker parses `value`, filters the configured suggestions locally, and emits new JSON through `getOutputs` only after a user edit.

### Relational Mode

```text
useRelationalStorage = true
entityId = <current saved record primary key>
entityName = <target logical table name>
relationalConfigJson = <complete metadata JSON>
```

Bind `entityId` directly to the target table's primary key column in the model-driven form component properties. Bind `entityName` to the host's entity logical-name value when available, or configure the exact static logical name for that form. This is the supported PCF pattern described in Microsoft's [PCF FAQ](https://learn.microsoft.com/en-us/power-apps/developer/component-framework/faq).

Do not hard-code one record GUID into a reusable form. Newly created records must be saved before a GUID exists; the picker shows a save-first state until then.

## Text Mode suggestions

Recommended object form:

```json
[
  { "name": "Urgent", "color": "#D13438" },
  { "name": "Finance", "color": "#0078D4" },
  { "name": "Needs Review", "color": "#8764B8" }
]
```

Tag objects use required `name` plus optional `id` and `color`. Names are normalized and compared case-insensitively. Already selected tags are excluded. Invalid colour input is not applied. Keep this list reasonably small because Text Mode filters it in memory.

`suggestionsJson` is not the catalog in Relational Mode. Relational search uses active Dataverse Tag rows.

## Relational JSON

Every property in this canonical example is required:

```json
{
  "tag": {
    "table": "il_tag",
    "entitySet": "il_tags",
    "id": "il_tagid",
    "name": "il_name",
    "normalizedName": "il_normalizedname",
    "color": "il_color"
  },
  "assignment": {
    "table": "il_workitemtagassignment",
    "id": "il_workitemtagassignmentid",
    "tagLookup": "il_tag",
    "tagNavigation": "il_Tag",
    "recordLookup": "il_workitem",
    "recordNavigation": "il_WorkItem",
    "sortOrder": "il_sortorder"
  },
  "record": {
    "table": "new_workitem",
    "entitySet": "new_workitems"
  }
}
```

| JSON path | Metadata value |
| --- | --- |
| `tag.table` | Tag table logical name used by Web API CRUD, for example `il_tag`. |
| `tag.entitySet` | Tag plural entity-set name used in OData paths, for example `il_tags`. |
| `tag.id` | Tag primary key logical name. |
| `tag.name` | Tag display-name column logical name. |
| `tag.normalizedName` | Unique normalized-name column logical name. |
| `tag.color` | Optional-value colour column logical name; the column name itself is required in config. |
| `assignment.table` | Target-specific assignment table logical name. |
| `assignment.id` | Assignment primary key logical name. |
| `assignment.tagLookup` | Tag lookup column logical name; queries derive `_<name>_value`. |
| `assignment.tagNavigation` | Exact, case-sensitive Tag lookup navigation property for `@odata.bind`. |
| `assignment.recordLookup` | Target-record lookup column logical name; queries derive `_<name>_value`. |
| `assignment.recordNavigation` | Exact, case-sensitive target lookup navigation property for `@odata.bind`. |
| `assignment.sortOrder` | Whole-number order column logical name. |
| `record.table` | Target table logical name; must equal `entityName`. |
| `record.entitySet` | Target plural entity-set name used in the bind path. |

The parser rejects malformed JSON, missing/unknown keys, and unsafe identifiers before a query is built. Each identifier must match `[A-Za-z][A-Za-z0-9_]*` and be no longer than 128 characters. Get entity-set and navigation names from Dataverse metadata; do not guess them from display labels. Full schema instructions are in [Dataverse Relational Setup](DATAVERSE_RELATIONAL_SETUP.md).

## Name validation

For typed creation, the control:

1. trims leading/trailing whitespace;
2. collapses repeated internal whitespace;
3. preserves Unicode display text, including Greek and non-Latin scripts;
4. rejects an empty result;
5. counts Unicode code points against `maximumTagLength`;
6. rejects a case-insensitive duplicate; and
7. rejects creation when `maximumTags` is reached.

User-provided text is rendered as text and is never treated as HTML. In Relational Mode the stored comparison value applies trim/collapse-whitespace, Unicode NFKC normalization, and uppercase. Because compatibility normalization/case conversion can expand text, Relational Mode also rejects a comparison key longer than 250 Unicode characters before any Web API write. The `il_normalizedname` column must have a 250-character maximum, and its alternate key remains the authoritative duplicate guard for concurrent clients.

## Dropdown, search, create, and remove

- Focus/open shows available results not already selected; Relational Mode retrieves at most 50 active catalog rows per search.
- Typing filters/searches by normalized text. Arrow Up/Down changes the active result; Enter selects it; Escape closes the list.
- If there is no exact match and `allowCreate=true`, Enter/the create action adds the typed name. Relational Mode first creates or resolves the catalog tag, then creates its assignment.
- If `allowCreate=false`, typed values cannot create rows; users choose existing results only.
- X removes the selected value. Text Mode emits updated JSON; Relational Mode immediately deletes only the assignment row.
- Empty-input Backspace removes the last tag when editing is allowed.

Relational creates/deletes are immediate and are not rolled back by model-driven form Cancel. There is no automatic dual write to `value`.

When the saved record's initial successful relational load has no assignments and the bound Text Mode value contains valid tags, an editable Relational Mode picker offers **Migrate N tags**. This is an explicit, sequential, idempotent action: it prevalidates the complete source, discards source IDs, resolves catalog rows by normalized name, respects `allowCreate`, preserves `value`, and does not migrate malformed text. A partial Web API failure leaves completed rows in place; the same mounted form session re-reads assignments and offers only remaining source tags. Retry state is not persisted, so navigating/reloading suppresses the action once assignments exist and requires reviewed reconciliation. A record that initially had assignments does not offer migration, even if the user later removes all of them.

## Colour behavior

Supported values use opaque CSS hex syntax (`#RGB` or `#RRGGBB`). Alpha hex values are rejected because effective contrast depends on the host theme. Invalid values resolve to `#0F6CBD` when no valid configured fallback exists. Chips choose a readable light/dark foreground rather than relying on colour alone.

`allowCustomColors=true` exposes a colour chooser only for creation. It does not recolour existing stored/catalog tags and does not add a colour-editing mode.

## Text Mode stored-value compatibility

### Empty

`null`, `""`, and whitespace-only values render an empty picker. Rendering emits no output.

### JSON

```json
[
  { "name": "Urgent", "color": "#D13438" },
  { "id": "finance", "name": "Finance", "color": "#0078D4" }
]
```

After a valid user edit, serialization produces JSON from a new tag array and does not mutate parsed input.

### Legacy

Plain text such as `Urgent, Finance, Review` displays as compatible tags. The exact raw string remains bound until the user adds/removes a tag, which deliberately serializes the result to canonical JSON.

### Malformed

A JSON-looking value that cannot be parsed or has an unsupported shape produces a clear validation/recovery state. The raw value remains exact and `notifyOutputChanged` is not called merely because the error rendered. Replacement requires an explicit user action. Back up important columns before bulk enabling any custom control.

## Read-only and failure behavior

Editing is disabled when either the host marks the control disabled or `readOnly=true`. Tags remain visible, while input, colour, create/select, and remove actions are unavailable.

With `useRelationalStorage=true`, invalid/missing configuration, missing saved `entityId`, `entityName` mismatch, unavailable Web API, offline state, permission denial, or request failure produces a clear non-editable/error state. It does not fall back to Text Mode or change `value`. To return deliberately to Text Mode, set `useRelationalStorage=false`.

## Local harness diagnostics

The PCF harness is not Dataverse. Use it for Text Mode and visual/keyboard checks:

- **Legacy comma-separated tags are displayed** means `value` contains plain text such as `TEST`. Replace it with `[{"name":"TEST"}]` to exercise canonical JSON.
- **Suggestions JSON is malformed** means `suggestionsJson` is not a JSON array. Use `[{"name":"Urgent"}]` or clear it.
- Missing X/input usually means `readOnly=true` or the harness disabled switch is on.
- Relational Mode will show a capability/record/configuration state because the harness does not provide a real saved record, Dataverse relationships, security role, or production Web API behavior.

Always complete relational acceptance on a saved record in a model-driven app.
