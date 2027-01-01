# Templates

A template is a set of design values, not code. Each file in `src/templates/definitions/` is found automatically.

```ts
import type { Template } from '..';

export default {
  id: 'example',
  name: 'Example',
  description: 'One sentence about its appearance and use.',
  category: 'Professional',
  machineReadable: true,
  order: 12,
  sideSections: [],
  design: { fontBody: 'Inter', fontSize: 10, accent: '#285C49' },
} satisfies Template;
```

- `design` lists only what differs from `BASE_DESIGN`.
- `sideSections` names the section types placed in the side column. A user's choice for a section takes precedence.
- Set `machineReadable` only for a single column with conventional headings and reading order.
- Do not reuse or rename an `id`; saved documents refer to it.

Before adding a template, check it with a short document, a document of several pages, a long name, a photograph, and both A4 and Letter. Text needs a contrast ratio of at least 4.5:1.

A property that no template offers yet needs an entry in `PROPS` (`src/model/design.ts`) and its use in `src/render/`.

Templates users save themselves are stored as a base template plus overrides and can be exported as JSON.
