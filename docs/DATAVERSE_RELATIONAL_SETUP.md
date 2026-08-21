# Dataverse Relational Setup

Relational Mode stores a shared tag catalog in `il_tag` and stores each record-to-tag selection in a target-specific assignment table. It uses the current user's Dataverse permissions through the PCF Web API. It does not write selected tags to the bound `value` column.

This guide uses a target table with logical name `new_workitem`. Replace every `new_workitem` example with the logical name of your real target table. The assignment table is intentionally target-specific because its record lookup must be a real Dataverse lookup, not a text ID or polymorphic string.

## Create the shared Tag table

Create the following custom table in the same solution as the target table. The publisher prefix in this example is `il`.

| Setting | Required value |
| --- | --- |
| Display name | Tag |
| Plural display name | Tags |
| Logical name | `il_tag` |
| Entity set name | `il_tags` |
| Ownership | Organization-owned is recommended for a shared catalog |

Create or configure these columns:

| Display name | Logical name | Type | Requirement | Purpose |
| --- | --- | --- | --- | --- |
| Tag | `il_name` | Single line of text, 250 characters | Required; primary name | Display text shown in the picker. |
| Normalized Name | `il_normalizedname` | Single line of text, exactly 250 characters maximum | Required | Trimmed/collapsed, Unicode NFKC-normalized, uppercase comparison value. |
| Color | `il_color` | Single line of text, 7 characters | Optional | Opaque CSS hex colour such as `#0F6CBD`. |
| Tag ID | `il_tagid` | Unique identifier | System-created primary key | Referenced by assignments. |

The table also has the standard `statecode`/`statuscode` columns. Relational search and exact-match creation recovery query active tags only (`statecode eq 0`). Deactivating a catalog tag hides it from new results, while an existing assignment stays visible/removable so users are not left with an invisible relationship. Because the normalized-name alternate key still covers inactive rows, attempting to recreate the same normalized name fails until an administrator reactivates or deliberately renames the catalog row. Define a cleanup/reactivation policy. Normal users do not need Delete permission on `il_tag`.

Create an alternate key named, for example, **Tag Normalized Name**, containing only `il_normalizedname`. Wait until the key status becomes **Active** before enabling tag creation. This key is the server-side duplicate guard: `Urgent`, ` urgent `, and other names that normalize to the same stored value must not create separate catalog rows. If a concurrent create hits the key, the repository re-queries by normalized name and uses the existing tag. Because NFKC/uppercase can expand Unicode text, the control separately rejects creation when the comparison key exceeds 250 Unicode characters, even if the display name passed `maximumTagLength`.

## Create the Work Item Tag Assignment table

For the example target `new_workitem`, create:

| Setting | Required value |
| --- | --- |
| Display name | Work Item Tag Assignment |
| Plural display name | Work Item Tag Assignments |
| Logical name | `il_workitemtagassignment` |
| Ownership | User or team-owned is recommended when assignment visibility must follow your record access model |

The entity-set name is not part of `relationalConfigJson`; PCF `createRecord` and `deleteRecord` use the assignment table's logical name.

Create or configure these columns:

| Display name | Logical name | Type | Requirement | Purpose |
| --- | --- | --- | --- | --- |
| Assignment | `il_name` | Autonumber, for example `WITA-{SEQNUM:8}`, or optional text | Server-generated/optional | Primary name. The control does not send this column. |
| Assignment ID | `il_workitemtagassignmentid` | Unique identifier | System-created primary key | Deleted when the user selects the tag's X button. |
| Tag | `il_tag` | Lookup to `il_tag` | Required | References the shared tag catalog row. |
| Work Item | `il_workitem` | Lookup to `new_workitem` | Required | References the record being edited. |
| Sort Order | `il_sortorder` | Whole number, minimum `0` | Required; default `0` | Preserves selection order. |

Treat assignment rows as link records: create them to select and delete them to remove. The repository does not use assignment activation/deactivation as selection state.

Create the two many-to-one relationships and record their exact navigation-property names from Dataverse metadata:

| Lookup | Referenced table | Navigation property used by the example config | Recommended delete behavior |
| --- | --- | --- | --- |
| `il_tag` | `il_tag` | `il_Tag` | Restrict deletion; deactivate catalog tags instead. |
| `il_workitem` | `new_workitem` | `il_WorkItem` | Cascade assignment deletion when the target record is deleted. |

Navigation-property names are metadata identifiers and are case-sensitive in `@odata.bind`. Do not infer them from display labels. Confirm them in the relationship metadata and place those exact values in the JSON.

Create a composite alternate key named, for example, **One Tag Per Work Item**, containing `il_tag` and `il_workitem`. This prevents duplicate assignments even when two browser sessions add the same tag concurrently. Wait for the key to become **Active**. The repository checks before creation and re-queries after a conflict, but the server key is authoritative.

For a different target table, create a different assignment table and lookup. For example, an Incident implementation could use `il_incidenttagassignment`, an `il_incident` lookup to `incident`, and its actual generated navigation property. Do not reuse the Work Item relationship names unless the metadata really matches.

## Grant the minimum security privileges

Relational Mode runs as the signed-in user. Configure a security role at the scope appropriate to your ownership and sharing model:

| Table | Required for selection/removal | Additional requirement when `allowCreate=true` |
| --- | --- | --- |
| Target table (`new_workitem`) | Read and Append To on the current record | None |
| Tag (`il_tag`) | Read and Append To | Create; Read is also needed to recover from alternate-key duplicate conflicts |
| Assignment (`il_workitemtagassignment`) | Read, Create, Delete, and Append | None |

The current implementation does not require Delete on `il_tag`; the X button deletes only the assignment row. It does not require Write on `il_tag` because the picker does not rename or recolour existing catalog tags. Grant Write only if another approved process needs it.

If the assignment table is user/team-owned, ensure collaborators who can open the same target record can also read and delete the relevant assignment rows. Use owning teams, access teams, or an approved sharing model as appropriate. Do not solve a row-visibility problem by granting organization-wide access without a security review. If column security is enabled on any configured column, the same users need the corresponding field permissions.

## Configure the control

Use this exact JSON shape for the example schema:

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

Every string is required and unknown keys are rejected. Identifiers must start with an ASCII letter, then contain only ASCII letters, digits, or `_`, with a maximum length of 128 characters. Use logical table/column names, the real plural entity-set names, and exact navigation-property names. The control rejects malformed JSON and unsafe or incomplete identifiers instead of constructing a Web API query from them. `record.table` must match `entityName`.

Configure the manifest inputs as follows:

| Property | Configuration |
| --- | --- |
| `value` | Keep bound to a Multiline Text column for PCF field placement and Text Mode compatibility. It is not changed in Relational Mode. |
| `useRelationalStorage` | `true` |
| `entityId` | Bind directly to the target table's primary key column (for example `new_workitemid`). Do not hard-code the ID of one record into a reusable form. |
| `entityName` | Bind to `entitylogicalname` where the designer exposes it, or set the static target logical name (`new_workitem` in this example). |
| `relationalConfigJson` | Paste the validated JSON above, adjusted to the target's real metadata. |
| `suggestionsJson` | Ignored as the suggestion source in Relational Mode; suggestions come from active `il_tag` rows. |

The exact property-binding labels vary between form designer versions. This direct primary-key/entity-name pattern is described in Microsoft's [PCF FAQ](https://learn.microsoft.com/en-us/power-apps/developer/component-framework/faq). Verify the resolved `entityId` and `entityName` on more than one record after publishing; there is no hidden `Xrm` or page-context fallback.

## Save the record before editing tags

A new, unsaved Dataverse row does not yet have a stable record GUID. Relational Mode therefore shows a save-first state and disables add/remove operations until the record has been saved and `entityId` is available. Save the form, allow it to refresh, and then use the picker.

Relational changes are immediate Web API operations:

- selecting or creating a tag immediately creates an assignment row;
- selecting X immediately deletes that assignment row only; and
- these operations are not part of the model-driven form's pending field transaction.

Consequently, closing or cancelling the form does **not** roll back tag additions/removals that already succeeded. Make this behavior clear to users and include it in acceptance testing.

## Expected picker behavior

- Focusing or opening the input displays an accessible dropdown of active catalog tags not already assigned; a query returns at most 50 catalog rows.
- Typing filters/searches the catalog; Arrow Up/Down moves through results and Enter selects the active result.
- When `allowCreate=true` and there is no exact match, the create action adds a new `il_tag` row and then creates its assignment. The normalized-name alternate key protects against concurrent duplicates.
- When `allowCreate=false`, users can only choose existing catalog tags.
- Selected tags appear as chips. X removes only the target-specific assignment; the shared `il_tag` catalog row remains available to other records.
- `readOnly=true` or a host-disabled state hides add/remove actions but still displays assignments.

## Migrate from Text Mode explicitly

There is no automatic migration and no dual write between the bound JSON column and relational tables. Choose a controlled per-record migration or a reviewed bulk migration.

### Guarded per-record action

After Relational Mode loads a saved record, the control offers **Migrate N tags** only when:

- the bound Text Mode value parsed successfully (canonical JSON or compatible legacy text);
- at least one source tag exists;
- the initial successful relational load found no assignments; and
- the picker is editable.

The user must select the action explicitly. Before the first write, the control validates the complete source against `maximumTags`, `maximumTagLength`, and the 250-character display/comparison-column limits. It ignores every Text Mode `id` as a Dataverse identity, resolves each candidate by normalized name, and creates each assignment sequentially with `il_sortorder`. When `allowCreate=false`, every source tag must already exist and be active in the catalog; migration never bypasses that setting. Alternate keys make retries idempotent, but the requests are not one transaction: a failure can leave a partial assignment set. After the control re-reads assignments, the same mounted form session offers only the remaining source tags for retry. That retry state is not persisted: navigating away or reloading the form suppresses the action because assignments now exist, so complete/reconcile the migration through a reviewed process if the session is lost. The original bound `value` is preserved exactly for rollback and is never cleared by migration. Malformed source text is not migrated, and a record that already had relational assignments before migration does not offer the action.

### Reviewed bulk migration

1. Back up/export the bound text column.
2. Create the catalog, assignment table, relationships, alternate keys, and security role in a development solution.
3. Parse each record's valid JSON/legacy value with a reviewed migration process. Populate `il_normalizedname` by trimming, collapsing internal whitespace, applying Unicode NFKC normalization, and uppercasing, exactly like the control; route comparison keys longer than 250 Unicode characters for manual correction.
4. Create or match one `il_tag` row per normalized name, then create one target-specific assignment per record/tag and populate `il_sortorder`.
5. Compare source counts, assignments, Unicode names, and colours; resolve malformed source values manually rather than discarding them.
6. Enable Relational Mode on a test form and perform the hosted acceptance checks below. If rows were preloaded, the per-record migration action correctly remains unavailable.
7. Keep the original text column unchanged through the rollback window. Switch `useRelationalStorage=false` to return deliberately to Text Mode.
8. Retire or hide the legacy column only after acceptance and according to your retention policy.

Merely enabling `useRelationalStorage=true` does not import `value`; only the explicit button or an external reviewed migration creates rows. Disabling it does not export assignments back to JSON.

## Hosted acceptance checklist

Use saved, non-production records and verify:

- existing assignments load in `il_sortorder` order;
- active tags appear in search, inactive tags do not appear as new suggestions, and existing inactive assignments remain visible/removable;
- keyboard and mouse selection each create one assignment;
- concurrent duplicate tag/assignment attempts remain unique;
- a forced partial migration can retry remaining tags in the same mounted session, while a full form reload does not imply persisted migration progress;
- X deletes the assignment and never the catalog tag;
- creation is denied cleanly when the user lacks Tag Create privilege;
- records shared with another user show the expected assignment rows;
- `readOnly`, host-disabled, unsaved-record, offline, and API-error states are understandable;
- GUIDs with or without braces are handled correctly; and
- cancelling/closing the form does not imply rollback of completed Web API operations.

The local PCF harness cannot provide real Dataverse Web API, record-security, relationship, or transaction behavior. Hosted model-driven validation is required before production use.
