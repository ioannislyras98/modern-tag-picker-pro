# Architecture

## Scope and mode boundary

Modern Tag Picker Pro has one React interaction surface and two storage repositories:

```text
ControlManifest.Input.xml
        |
        v
PCF lifecycle adapter (index.ts)
        |
        +--> Text repository ------> bound Multiline Text value
        |
        +--> Relational repository -> Dataverse Web API
                                         |-- il_tag catalog
                                         `-- target-specific assignment table
        |
        v
React picker: chips, combobox, dropdown, create/remove, validation
```

`useRelationalStorage` is the explicit switch. `false` selects Text Mode and preserves the original bound-value contract. `true` selects Relational Mode; the control does not silently fall back to or mutate `value` when configuration, record context, connectivity, permissions, or a Web API operation fails. This prevents split-brain storage.

Relational Mode is implemented in source. Hosted Dataverse acceptance remains manual because the local harness cannot reproduce Web API capabilities, relationship metadata, security roles, or model-driven form lifecycle behavior.

## Layers

- **Models** define tags, configuration, validation results, parse outcomes, relational schema, and storage state.
- **Utilities** normalize names, detect duplicates, validate limits/colours, and filter suggestions without React or Dataverse dependencies.
- **Text repository/services** parse and serialize the bound value while preserving raw legacy/malformed input until a deliberate user edit.
- **Relational repository/services** validate maker-supplied metadata and perform catalog/assignment Web API operations.
- **Hooks/components** own input state, suggestion focus, user actions, loading/error feedback, announcements, and presentation.
- **PCF adapter** owns `init`, `updateView`, `getOutputs`, and `destroy`, selects the repository, and supplies host disabled/record context.

React receives immutable `Tag` values and action callbacks; it does not construct OData queries or call `context.webAPI` directly.

## Domain contract

```ts
interface Tag {
  id?: string;
  name: string;
  color?: string;
}
```

Tag names are trimmed, repeated internal whitespace is collapsed, and duplicates are compared case-insensitively while preserving Unicode display text. Relational comparison values additionally apply Unicode NFKC normalization and uppercase before storage/query. A comparison key longer than the exact 250-character `il_normalizedname` limit is rejected before a Web API write, because normalization/case conversion can expand Unicode text independently of the display-name limit. Colours are validated as opaque CSS hex values before use. Repository results and UI changes create new values rather than mutating caller-owned arrays.

## Text Mode data flow

### External value update

1. `updateView` reads the current bound raw value and manifest inputs.
2. The Text repository parses the bound value once for that update.
3. The adapter passes the parse result, configured suggestions, effective configuration, and host disabled state to React.
4. React reconciles external state without calling `notifyOutputChanged`.

An external update is not a user edit. This avoids update loops and prevents an untouched legacy or malformed value from being rewritten.

### User edit

1. The picker validates an add/remove operation.
2. It creates a new immutable tag array.
3. The Text repository serializes it to stable JSON.
4. The adapter records the pending output and calls `notifyOutputChanged` once.
5. `getOutputs` returns the pending `value` to the framework.

Parsing produces an explicit status:

| Status | Interpretation | Output policy before a user edit |
| --- | --- | --- |
| `empty` | `null`, empty, or whitespace-only value | Notify no output change. |
| `json` | Supported JSON tag array | Retain the current input and notify no output change. |
| `legacy` | Plain/comma-separated tags | Display compatible tags and retain the exact raw string. |
| `malformed` | JSON-looking value that cannot be safely interpreted | Display validation/recovery state and retain the exact raw string. |

Legacy migration happens only after a user mutation. A malformed value is not automatically replaced. Suggestions are input only and are never persisted merely because they were loaded.

## Relational configuration contract

Relational metadata is deliberately data-driven so one control can target different business tables without hard-coded OData names. The canonical Work Item example is:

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

All fields are required and unknown keys are rejected. Logical table/column names, entity-set names, and navigation-property names are distinct metadata values. Each identifier must match `[A-Za-z][A-Za-z0-9_]*` and be at most 128 characters. `entityName` must equal `record.table`, and `entityId` must be a valid saved record GUID. GUIDs may arrive with or without braces and are sent lowercase without braces. Assignment queries use Dataverse lookup-value fields derived from the configured logical lookup names: `_il_tag_value` and `_il_workitem_value` in this example.

See [Dataverse Relational Setup](DATAVERSE_RELATIONAL_SETUP.md) for the exact tables and maker steps.

## Relational Mode data flow

### Load and search

1. The adapter validates `relationalConfigJson`, `entityId`, `entityName`, host Web API availability, online state, and effective read-only state.
2. The relational repository retrieves assignments for the current record and resolves their related Tag rows.
3. The repository searches active Tag rows only (`statecode eq 0`), retrieves at most 50 rows per search, and maps configured ID/name/colour columns into domain `Tag` values.
4. The picker excludes already assigned tags, renders the dropdown, and exposes loading/empty/error state without altering `value`.

The local `suggestionsJson` list is not the catalog in Relational Mode.

Selected-assignment loading does not filter the related Tag by state. An inactive catalog tag stays visible/removable when it is already assigned, but active-only search prevents it from being newly selected. Catalog deactivation/cleanup is an administrator policy.

### Select an existing tag

The repository creates an assignment with `sortOrder` and two bind values:

```text
<tagNavigation>@odata.bind    = /<tag.entitySet>(<tagGuid>)
<recordNavigation>@odata.bind = /<record.entitySet>(<recordGuid>)
```

For the example, the JSON property names are `il_Tag@odata.bind` and `il_WorkItem@odata.bind`. Navigation-property case must match Dataverse metadata.

### Create a tag

When creation is allowed and no exact match exists:

1. The repository creates an `il_tag` row using the configured name, normalized-name, and colour columns.
2. It creates the target-specific assignment referencing the returned tag ID and current record ID.
3. The normalized-name alternate key and the assignment's composite alternate key provide server-side duplicate protection.

Tag creation and assignment creation are separate Web API requests, not one database transaction. If the tag succeeds and assignment fails, the new catalog row can remain unassigned and should be surfaced/reconciled rather than silently deleted.

### Remove a selected tag

The picker keeps the assignment ID associated with each selected tag. Selecting X calls `deleteRecord` for that assignment ID. It never deletes the `il_tag` catalog row, so the tag remains available to other records.

## Form transaction and saved-record boundary

Relational writes happen immediately under the current user's Web API context. They are independent of dirty form fields and the form Save/Cancel transaction:

- a new form must first be saved so that a stable `entityId` exists;
- successful tag/assignment writes are not rolled back when the user later cancels or closes the form; and
- `getOutputs` does not mirror relational selections into `value`.

The UI must communicate save-first, pending, success, and failure states. Read-only/disabled state prevents new mutation requests but does not hide already loaded tags.

## Security and trust boundaries

OData identifiers are maker-supplied configuration, not user search text. The parser validates the complete schema before any query. User tag text remains data: it is normalized, encoded by the API/query builder, and rendered as text, never injected as HTML or treated as an identifier.

Dataverse enforces the signed-in user's privileges. The repository does not bypass row/column security. Users need Read/Append To for Tag and target records, and Read/Create/Delete/Append on assignment rows; Tag Create is additionally needed when `allowCreate=true`. The UI must treat authorization errors as operation failures, not as empty results.

## Interaction and accessibility

The text input follows the ARIA combobox pattern and connects to a listbox with option semantics. `aria-activedescendant` identifies the active result and `aria-expanded` communicates dropdown state. Add/remove feedback is sent to a live region. Remove buttons have tag-specific accessible names, and normal Tab order is preserved.

| Key | State change |
| --- | --- |
| Arrow Down | Open results or advance the active option. |
| Arrow Up | Move to the previous option. |
| Enter | Select the active result or create a valid typed tag. |
| Escape | Close the list without changing data. |
| Backspace | Remove the last tag only when input is empty and editing is allowed. |
| Tab | Follow normal document focus order. |

## Performance and consistency boundaries

Text Mode suggestion filtering is synchronous and in memory. Relational Mode is asynchronous and must keep loading, empty, and error distinct; stale responses must not replace state for a newer record/query. Dataverse queries should select only configured fields, filter by record/active status, escape data values, and respect platform paging.

The database alternate keys remain authoritative for concurrency. Client duplicate checks improve feedback but cannot replace server uniqueness.

## Migration boundary

Changing `useRelationalStorage` changes the repository; it does not automatically move data and never enables dual write. When a saved editable record's initial successful relational load has valid bound tags and zero assignments, the UI offers an explicit per-record migration action. The complete source is validated before writes, Text Mode IDs are stripped, and each tag is resolved by normalized name; catalog creation occurs only when `allowCreate=true`. The original `value` remains untouched. Alternate keys support idempotent retries, but the requests are not atomic. After a partial failure the same mounted session re-reads assignments and offers only remaining tags; that migration marker is in-memory, so navigating/reloading suppresses the action once assignments exist. Records that initially had assignments and malformed values are never offered for migration.

Large rollouts still need a reviewed bulk process that handles malformed values manually, verifies results, and keeps the original column through a rollback window. The full procedure is in [Dataverse Relational Setup](DATAVERSE_RELATIONAL_SETUP.md#migrate-from-text-mode-explicitly).
