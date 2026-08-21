# Contributing

Thank you for helping improve Modern Tag Picker Pro.

## Before opening a change

- Search existing issues first.
- Use a focused issue for behavior changes or significant features.
- Keep the Text Mode MVP independent of `context.webAPI`; relational storage belongs behind the repository boundary and is future work.
- Never commit Dataverse URLs, authentication profiles, credentials, exported environment data, or other secrets.

## Local workflow

Use Node.js 22 LTS. From the repository root:

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build:production
```

For UI changes, also run `npm start` and exercise the keyboard flow in the test harness. Validate host-provided read-only/disabled behavior on a model-driven form when the change depends on Power Apps context.

## Expectations

- Preserve strict TypeScript types and immutable state updates.
- Keep parsing, normalization, validation, serialization, and filtering independent from React where practical.
- Add meaningful tests for changed behavior, especially malformed/legacy value preservation and keyboard interaction.
- Preserve valid Unicode text and render user input only as text.
- Keep accessibility semantics and visible focus states intact.
- Update documentation when configuration or behavior changes.

## Pull requests

Keep pull requests small enough to review. Explain the user-facing result, validation performed, and any manual Dataverse steps. CI must pass before merge. By contributing, you agree that your contribution is licensed under the repository's MIT License.
