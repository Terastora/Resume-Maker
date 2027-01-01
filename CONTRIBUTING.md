# Contributing

1. Create a branch and keep each change focused.
2. Run `npm run lint`, `npm run format:check`, `npm test`, `npm run build` and, for interface or export changes, `npm run test:e2e`.
3. Describe what changed and why, and add screenshots for visual changes.

## Guidelines

- User text is untrusted. Insert it as text, never as HTML.
- Changes to the open document go through `edit()` so undo and saving keep working.
- New output formats read `buildView`; they do not interpret the document themselves.
- Files written by earlier versions must keep opening. See [migration](docs/data-model.md#migration).
- Every action needs a keyboard route and an accessible name. Use the [design tokens](docs/design-system.md).
- Do not add requests to other servers. Discuss new dependencies first.
- Never commit real resumes or personal details. Use fictional content.
