# Dataverse Setup

Modern Tag Picker Pro always attaches to a **Multiline Text** column as a PCF field control. `useRelationalStorage` determines whether that column stores tag JSON (Text Mode) or acts only as the field-control host while Tag/Assignment tables store the selections (Relational Mode).

## Import a solution package

Use an unmanaged package in development. Prefer managed packages in test/production environments where the component is a governed dependency.

### Maker portal

1. Build or obtain the intended solution `.zip`; do not extract it.
2. In the correct Power Apps environment, open **Solutions** and choose **Import solution**.
3. Upload the archive, review publisher/dependency information, and import it.
4. Inspect import history for warnings/errors.
5. Choose **Publish all customizations** if the import did not publish them.

Confirm the environment selector before importing. Never use an example URL or production environment by assumption.

### Authenticated CLI import

The repository contains no environment URL or credentials. Substitute an authorized development environment and built archive:

```powershell
pac auth create --environment "https://<your-environment>.crm.dynamics.com" --name "ModernTagPickerPro-Dev"
pac auth list
pac auth select --name "ModernTagPickerPro-Dev"
pac solution import --path "<absolute-path-to-solution.zip>" --publish-changes
```

Verify the selected profile/environment before import. See Microsoft's [`pac auth`](https://learn.microsoft.com/power-platform/developer/cli/reference/auth) and [`pac solution`](https://learn.microsoft.com/power-platform/developer/cli/reference/solution) references. Never commit tokens, client secrets, auth profiles, or tenant details.

For a local package, first run the production and solution build in [Development](DEVELOPMENT.md#solution-packaging), then choose the correct archive from the solution project's Release output.

## Add the host column and control

1. In `make.powerapps.com`, select the target environment and open the application solution.
2. Open/add the target table.
3. Create a **Multiline Text** column or choose an existing compatible one. Microsoft's [Dataverse column guidance](https://learn.microsoft.com/power-apps/maker/data-platform/create-edit-field-portal) describes the current maker flow.
4. For Text Mode, a maximum length of **100,000 characters** is recommended for the configured limits and JSON overhead. Use a dedicated column and back up historical text before rollout.
5. Add the column to a main form.
6. Select the column, choose **+ Component**, and add **Modern Tag Picker Pro**. See Microsoft's [form-component instructions](https://learn.microsoft.com/power-apps/maker/model-driven-apps/add-move-configure-or-delete-components-on-form).
7. Bind `value` to the selected Multiline Text column.
8. Choose one mode below, save and publish the form, and publish the model-driven app if its composition changed.

Designer labels can change, but the control remains one field-component instance attached to one Multiline Text host column.

## Configure Text Mode

Set:

```text
useRelationalStorage = false
suggestionsJson = <optional valid JSON array>
```

Configure creation, colours, limits, placeholder, read-only, count, and accessible label as needed. See [Configuration](CONFIGURATION.md).

Text Mode stores JSON in `value`; legacy/malformed preservation rules apply. Test save/reload because the local harness cannot reproduce all model-driven field lifecycle behavior.

## Configure Relational Mode

First follow [Dataverse Relational Setup](DATAVERSE_RELATIONAL_SETUP.md) to create:

- shared `il_tag` catalog columns and normalized-name alternate key;
- a target-specific assignment table such as `il_workitemtagassignment`;
- required Tag/target lookup relationships and a composite assignment alternate key; and
- the security-role privileges for the signed-in users.

Then configure the component:

```text
useRelationalStorage = true
entityId = <bind directly to target primary key, for example new_workitemid>
entityName = <bind to entity logical name or set static new_workitem>
relationalConfigJson = <exact metadata JSON>
```

Microsoft documents the `entityId`/`entityName` PCF input pattern in the [PCF FAQ](https://learn.microsoft.com/en-us/power-apps/developer/component-framework/faq). The primary-key binding is record-specific; never paste one literal record GUID into the reusable form configuration. `record.table` in the JSON must equal `entityName`.

The record must be saved before relational editing. After save and refresh, the control can load/search active catalog tags, create allowed tags, create assignments, and remove assignments through the current user's Web API permissions.

Relational writes are immediate. Selecting or creating a tag immediately creates its assignment; X immediately deletes that assignment only. Cancelling/closing the form does not roll back a completed request, and `value` is not updated.

## Text Mode acceptance

Use a non-production record and verify:

- empty and existing JSON values render correctly;
- configured suggestions work with mouse and keyboard;
- typed creation follows `allowCreate`;
- X persists removal after form save/reload;
- duplicates, name length, and tag count are enforced;
- Unicode names round-trip;
- legacy text remains unchanged until user-edited;
- malformed JSON remains unchanged until deliberate recovery; and
- maker/host read-only states prevent editing.

## Relational Mode acceptance

Use saved non-production records and the checklist in [Dataverse Relational Setup](DATAVERSE_RELATIONAL_SETUP.md#hosted-acceptance-checklist). At minimum verify existing assignments, active catalog search, selection, creation permissions, uniqueness keys, X assignment-only deletion, cross-user visibility, unsaved/read-only/offline/error states, and immediate-write behavior when the form is cancelled.

Also test narrow/typical widths, keyboard-only operation, and a screen reader appropriate to your accessibility standard.

## Troubleshooting

- **Control is missing:** confirm import succeeded, customizations are published, and the host column is Multiline Text.
- **Harness shows legacy warning:** `value` contains plain text (for example `TEST`); use a valid JSON array for canonical Text Mode testing.
- **Harness shows malformed suggestions:** clear `suggestionsJson` or provide a JSON array such as `[{"name":"Urgent"}]`.
- **X/input is missing:** set `readOnly=false` and confirm the host/harness is not disabled.
- **Relational Mode says save first:** save the new form record and verify `entityId` is bound to its primary key.
- **Relational configuration is rejected:** validate JSON and compare logical, entity-set, and case-sensitive navigation names with Dataverse metadata.
- **Catalog results are empty:** confirm Tag rows are Active and the user has Read privilege on `il_tag`.
- **A deactivated name cannot be recreated:** the normalized-name alternate key still reserves it; reactivate or deliberately rename the catalog row under your governance process.
- **Select/create/delete fails:** verify target Append To, Tag Read/Append To (and Create when enabled), plus Assignment Read/Create/Delete/Append privileges.
- **Another user cannot see assignments:** review ownership, team/sharing, relationship cascading, and row/column permissions.
- **Configuration appears stale:** save/publish the form and refresh without stale browser/application metadata.
- **CLI imports to the wrong environment:** stop, inspect `pac auth list`, and explicitly select the intended profile.
