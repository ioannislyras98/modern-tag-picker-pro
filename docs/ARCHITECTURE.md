# Architecture

## Scope

Modern Tag Picker Pro currently implements **Text Mode**: a field PCF binds to one Dataverse multiline text column, parses tags from that value, renders a React picker, and emits stable JSON after a user change. This architecture intentionally leaves a repository seam for a future relational implementation, but no relational tables, Web API calls, or host-specific assumptions exist in the MVP.

## Layers

```text
ControlManifest.Input.xml
        │ declares bound/input properties and platform libraries
        ▼
PCF lifecycle adapter (index.ts)
        │ maps context ⇄ configuration/output
        ▼
React picker and interaction state
        │ uses immutable Tag values
        ▼
Text repository + serialization/parsing services
        │ uses pure validation/filtering helpers
        ▼
Dataverse multiline text value
```

- **Models** define tags, configuration, validation results, and parse outcomes.
- **Utilities** normalize names, detect duplicates, validate limits/colours, and filter suggestions without depending on React.
- **Services/repository** own storage interpretation and stable JSON serialization.
- **Hooks/components** own input state, suggestion focus, user actions, announcements, and presentation.
- **PCF adapter** owns `init`, `updateView`, `getOutputs`, and `destroy` and is the only layer that talks to the framework lifecycle.

This separation makes the storage policy testable and allows another repository to be introduced later without rewriting the picker.

## Data flow

### External value update

1. `updateView` reads the current bound raw value and manifest inputs.
2. The Text repository parses the bound value once for that update.
3. The adapter passes the parse result, suggestions, effective configuration, and host disabled state to React.
4. React reconciles external state without calling `notifyOutputChanged`.

An external update is never treated as a user edit. This avoids update loops and prevents an untouched legacy or malformed value from being rewritten.

### User edit

1. The picker validates the requested add/remove/replace operation.
2. It creates a new immutable tag array.
3. The Text repository serializes that array to stable JSON.
4. The adapter records the pending output and calls `notifyOutputChanged` once for the actual change.
5. `getOutputs` returns the pending bound value to the framework.

## Bound-value preservation

Parsing produces an explicit status:

| Status | Interpretation | Output policy before a user edit |
| --- | --- | --- |
| `empty` | `null`, empty, or whitespace-only value | No output change is notified. |
| `json` | Supported JSON tag array | No output change is notified; the input remains current. |
| `legacy` | Older plain/comma-separated tags | Display compatible tags, retain the exact raw value, and notify no change. |
| `malformed` | JSON-looking value that cannot be safely interpreted | Display a validation state, retain the exact raw value, and notify no change. |

Legacy migration happens only after a user mutation. A malformed value is not automatically replaced: the recovery/replacement action must be deliberate. Keeping the raw value in the parse result makes this invariant explicit and testable.

## Domain and storage contracts

```ts
interface Tag {
  id?: string;
  name: string;
  color?: string;
}
```

Tag names are trimmed, repeated internal whitespace is collapsed, and duplicates are compared case-insensitively while preserving Unicode display text. Colours are validated as CSS hex values before use. Serialization creates new plain objects and does not mutate caller-owned tags.

The bound output is always a JSON array after a successful user edit. Suggestions are configuration input only and are never persisted merely because they were loaded.

## Interaction and accessibility

The text input follows the ARIA combobox pattern and connects to a listbox with option semantics. Active suggestion state is expressed through `aria-activedescendant`; expansion through `aria-expanded`. Add/remove feedback is sent to a live region. Remove buttons have tag-specific accessible names, and normal Tab order is preserved.

Keyboard state transitions:

| Key | State change |
| --- | --- |
| Arrow Down | Open suggestions or advance the active option. |
| Arrow Up | Move to the previous option. |
| Enter | Select the active suggestion or create a valid typed tag. |
| Escape | Close the list without changing data. |
| Backspace | Remove the last tag only when the input is empty and editing is allowed. |
| Tab | Leave/follow normal document focus order. |

The host disabled flag and `readOnly` input are combined into one effective non-editable state. In that state the input and remove actions are absent.

## Performance boundaries

The MVP assumes a small configuration-supplied suggestion list. Filtering is client-side, normalized, and memoized where it prevents repeated work. Input search is debounced; render code performs no asynchronous work. Stable keys and immutable updates make React reconciliation predictable. Because Text Mode reads only synchronous inputs, the lifecycle adapter has no observable loading interval; loading/error transitions become relevant when an asynchronous repository is introduced.

Server-side pagination, caching, and query cancellation are intentionally deferred until a relational repository exists.

## Future relational mode

Relational Mode will be a separate repository implementation capable of:

- searching a Dataverse Tag table;
- creating tags with server-side duplicate protection;
- associating/disassociating records through an assignment table or relationship;
- honoring maker-supplied logical names and security-role permissions; and
- handling unavailable host capabilities and request failures.

It must feature-detect the appropriate PCF Web API capability and must not assume every PCF host supplies it. This is a roadmap boundary, not implemented behavior.
