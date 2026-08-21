# Configuration

Modern Tag Picker Pro is configured when it is attached to a Dataverse multiline text column on a model-driven form. Manifest inputs are read on every PCF update, normalized to safe runtime values, and never written into the bound column.

## Properties

| Property | Manifest type | Usage | Runtime default | Rules |
| --- | --- | --- | --- | --- |
| `value` | `Multiple` | bound | — | Multiline text containing the stored tag value. |
| `suggestionsJson` | `Multiple` | input | empty list | JSON array of tag objects. Invalid suggestion input does not change `value`. |
| `allowCreate` | `TwoOptions` | input | `true` | Enables the create option for a valid typed name. Existing suggestions can still be selected when false. |
| `allowCustomColors` | `TwoOptions` | input | `false` | Enables the native colour chooser for a newly created tag only. |
| `defaultTagColor` | `SingleLine.Text` | input | `#0F6CBD` | CSS hex colour. Invalid values fall back to the default. |
| `maximumTags` | `Whole.None` | input | `20` | Normalized to the inclusive range `1`–`100`. |
| `maximumTagLength` | `Whole.None` | input | `50` | Unicode-aware character limit, normalized to `1`–`250`. |
| `placeholder` | `SingleLine.Text` | input | `Add a tag` | Visual hint; it is not the accessible name. |
| `readOnly` | `TwoOptions` | input | `false` | Prevents editing in addition to any host-disabled state. |
| `showTagCount` | `TwoOptions` | input | `true` | Shows the current selected count and effective maximum. |
| `ariaLabel` | `SingleLine.Text` | input | `Tags` | Accessible name announced for the picker/input. |

An omitted optional property uses its runtime default. The platform may present empty inputs differently across designers, so verify the effective behavior after publishing.

## Suggestions

Recommended object form:

```json
[
  {
    "name": "Urgent",
    "color": "#D13438"
  },
  {
    "name": "Finance",
    "color": "#0078D4"
  },
  {
    "name": "Needs Review",
    "color": "#8764B8"
  }
]
```

Tag objects use the same `name`, optional `id`, and optional `color` shape as stored values. Names are normalized and compared case-insensitively. Already selected tags are excluded from the list. A supplied invalid colour is not applied; the configured default is used where a chip needs a fallback.

Keep suggestion lists reasonably small. The MVP filters them in memory and does not query Dataverse.

## Name validation

For typed creation, the control:

1. trims leading/trailing whitespace;
2. collapses repeated internal whitespace;
3. preserves Unicode text, including Greek and non-Latin scripts;
4. rejects an empty result;
5. counts Unicode code points against `maximumTagLength`;
6. rejects a case-insensitive duplicate; and
7. rejects creation when `maximumTags` is reached.

User-provided names are rendered as text and are never treated as HTML.

## Colour behavior

Supported values use opaque CSS hex syntax (`#RGB` or `#RRGGBB`). Alpha hex values are rejected because their effective contrast depends on the host theme. Invalid values resolve to `#0F6CBD` when no valid configured fallback is available. The chip chooses a readable light/dark foreground rather than relying on colour alone.

`allowCustomColors=true` exposes a native colour chooser for the create flow. Its value is applied only to the new typed tag. It does not overwrite colours on existing stored tags or configured suggestions and does not add a colour-editing mode.

## Stored-value compatibility

### Empty

`null`, `""`, and whitespace-only values render an empty picker. Rendering alone emits no output.

### JSON

The canonical format is an array of objects:

```json
[
  { "name": "Urgent", "color": "#D13438" },
  { "id": "finance", "name": "Finance", "color": "#0078D4" }
]
```

After a valid user edit, serialization produces JSON from a new tag array and does not mutate the parsed input.

### Legacy

An older value such as:

```text
Urgent, Finance, Review
```

is displayed as compatible tags. The exact raw string remains the bound value until the user adds or removes a tag. That deliberate mutation serializes the resulting collection to canonical JSON.

### Malformed

A JSON-looking value that cannot be safely parsed or does not have a supported shape produces a clear validation/recovery state. The raw bound value is retained exactly and `notifyOutputChanged` is not called merely because the error was displayed. Replacement requires an explicit user recovery action; only then is valid JSON emitted.

This policy prevents a form render from silently destroying data. Back up important columns before bulk enabling any custom control.

## Read-only interaction

Editing is disabled when either the host marks the control disabled or `readOnly=true`. Selected tags remain visible, while the input, custom colour chooser, create/select actions, and remove buttons are unavailable. `showTagCount` may still display informational count text.

## Suggested profiles

### Curated-only picker

```text
allowCreate = false
allowCustomColors = false
suggestionsJson = <approved list>
```

### User-created tags with consistent colour

```text
allowCreate = true
allowCustomColors = false
defaultTagColor = #0F6CBD
```

### User-created tags with per-create colour

```text
allowCreate = true
allowCustomColors = true
```

The last profile permits a colour choice only for the tag currently being created.
