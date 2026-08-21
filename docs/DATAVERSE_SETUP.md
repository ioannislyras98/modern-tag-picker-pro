# Dataverse Setup

## Choose the target column

Modern Tag Picker Pro Text Mode binds to a **Multiline Text** Dataverse column.

1. In `make.powerapps.com`, choose the target environment and open **Solutions**.
2. Open your application solution, then open or add the target table.
3. Create a column with data type **Multiline Text**, or select an existing compatible column. See Microsoft's [Dataverse column guidance](https://learn.microsoft.com/power-apps/maker/data-platform/create-edit-field-portal).
4. Set its maximum length to **100,000 characters** unless your governance requirements call for a lower value.
5. Save the table changes.

Dataverse permits a higher platform maximum for Multiline Text, but 100,000 is a practical recommendation for this bounded control: even the configured upper limits of 100 tags and 250 characters per name leave substantial room for JSON keys, IDs, colours, escaping, and future Text Mode metadata. Choose a smaller value only after measuring your real serialized data, and remember that lowering a populated column's limit can fail or truncate through other integrations.

Use a dedicated column when evaluating the control. Back up existing values before a bulk rollout, especially if the column contains historical free text.

## Import a solution package

Use the unmanaged package in a development environment. Prefer the managed package for test/production environments where the component should be governed as a released dependency.

### Maker portal

1. Build or obtain the intended solution `.zip`; do not extract it.
2. In the correct Power Apps environment, open **Solutions** and choose **Import solution**.
3. Upload the archive, review publisher/dependency information, and import it.
4. Wait for completion and inspect the import history for warnings/errors.
5. Choose **Publish all customizations** if the import did not already publish them.

Confirm the environment selector before importing. Never use an example URL or production environment by assumption.

### Authenticated CLI import

The repository intentionally contains no environment URL or credentials. Substitute your own authorized development environment and built archive:

```powershell
pac auth create --environment "https://<your-environment>.crm.dynamics.com" --name "ModernTagPickerPro-Dev"
pac auth list
pac auth select --name "ModernTagPickerPro-Dev"
pac solution import --path "<absolute-path-to-solution.zip>" --publish-changes
```

`pac auth create` uses the supported interactive authentication flow unless you deliberately configure another approved method. Verify the active profile/environment shown by the CLI before the import. See the current [`pac auth`](https://learn.microsoft.com/power-platform/developer/cli/reference/auth) and [`pac solution`](https://learn.microsoft.com/power-platform/developer/cli/reference/solution) references for CLI options. Do not paste tokens, client secrets, auth-profile files, or real tenant details into scripts committed to this repository.

For a locally built package, first run the production verification and solution build described in [Development](DEVELOPMENT.md#solution-packaging), then select the appropriate archive from the solution project's Release output.

## Add the control to a model-driven form

1. In your solution, open the target table and a main form.
2. Add the Multiline Text column to the form if it is not already present.
3. Select the column, then under **Components** choose **+ Component**. Microsoft's [form-component instructions](https://learn.microsoft.com/power-apps/maker/model-driven-apps/add-move-configure-or-delete-components-on-form) show the current designer flow.
4. Select **Modern Tag Picker Pro**.
5. Bind `value` to the selected multiline column.
6. Configure optional properties. Start with the defaults and a short `suggestionsJson` list; see [Configuration](CONFIGURATION.md).
7. Ensure the component is enabled for the intended Web/Phone/Tablet clients.
8. Save and publish the form, then publish the model-driven app if its composition changed.

The exact labels can vary as the modern form designer evolves. The essential relationship is one instance of the control bound to one Multiline Text column.

## Acceptance check in the app

Use a non-production record and verify:

- empty and existing JSON values render correctly;
- a configured suggestion can be selected with mouse and keyboard;
- a new tag can be created only when `allowCreate=true`;
- the colour chooser appears only when both creation and custom colours are enabled, and affects only the newly created tag;
- removing a tag persists after save/reload;
- duplicates, name length, and tag count are enforced;
- Greek/other Unicode names round-trip correctly;
- a legacy comma-separated value is unchanged until a user edit migrates it;
- malformed JSON is shown as invalid and remains exactly unchanged until deliberate replacement;
- `readOnly=true` hides editing controls; and
- a host-disabled/read-only record cannot be edited.

Also test the form at narrow and typical widths and with the keyboard alone. For release acceptance, include a screen-reader pass appropriate to your organization's accessibility standard.

## Troubleshooting

- **Control is missing from the component list:** confirm the solution import succeeded, all customizations are published, and the selected column is Multiline Text.
- **Configuration does not appear updated:** save and publish the form, then refresh without stale browser/application metadata.
- **Value cannot save:** confirm column security/record privileges and verify the serialized value fits the column's configured maximum length.
- **Suggestions are empty:** validate `suggestionsJson` as a JSON array and check that every candidate is not already selected.
- **CLI imports to the wrong place:** stop and inspect `pac auth list`; select the intended profile explicitly before retrying.
