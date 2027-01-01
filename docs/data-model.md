# Data model, storage and migration

## Document

The types in [`src/model/types.ts`](../src/model/types.ts) are authoritative. In outline:

```
ResumeDoc
├─ id, name, folder, targetRole, lang, kind (resume | profile), variantOf
├─ template, design          overrides only; missing values come from the template
├─ personal                  name, headline, contact details, extra fields
├─ photo                     image, focal point, zoom
└─ sections[]
   ├─ type, title, visible, mode (text | entries), column, style
   ├─ text                   rich text
   └─ entries[]              title, subtitle, dates, body, fields, hidden, style, source
```

- Dates are partial ISO dates (`2022`, `2022-03`, `2022-03-15`) or the user's own words. Missing precision is not invented.
- Both section modes keep their content, so switching between them loses nothing.
- Rich text supports `**bold**`, `*italic*`, `__underline__`, `[label](url)`, `- ` and `1. `. A backslash escapes a marker.
- New section types are added in `SECTION_SPECS` in `src/model/sections.ts`.

## Design values

Every design property is registered in `src/model/design.ts` with its type, range, default and label. Values resolve in this order, last one wins:

base → template → document → section → entry

The registry also drives the inspector and import validation.

## Storage

IndexedDB database `resume-studio`, version 1:

| Store       | Content                                                                       |
| ----------- | ----------------------------------------------------------------------------- |
| `docs`      | Documents, including the master profile and trash                             |
| `snapshots` | Version history. The 15 latest automatic versions are kept, named ones always |
| `presets`   | Custom templates                                                              |
| `assets`    | Photographs, stored once under a hash of their content                        |

Interface preferences are in `localStorage`; resume content is not. Writes are queued so an older save cannot finish after a newer one. If another tab has saved the same document, its copy goes to version history before being replaced. A record that cannot be read is skipped and reported.

## Migration

`migrate()` turns any JSON input into a valid current document:

| Schema | Origin                                                         |
| ------ | -------------------------------------------------------------- |
| 1–5    | Files and browser data of the original single-file application |
| 10     | Current                                                        |

Old spacing presets, the one-page setting, templates and HTML-formatted text are converted to their present equivalents. Values that are invalid are reported as warnings, and properties this version does not know are kept under `unsupported`. A file from a newer schema is opened with a warning.

Data left in the browser by version 1 is copied into the library on first start. The original record is not modified, so version 1 still opens it.

To change the schema: raise `SCHEMA_VERSION`, convert older input in `migrate.ts`, and add a fixture and test. Never change the meaning of an existing field without raising the version.
