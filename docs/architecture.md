# Architecture

Resume Studio is a static, client-side application written in TypeScript with Preact. There is no server component.

## Data flow

```
ResumeDoc ──► buildView ──► blocks ──► measure ──► paginate ──► pages
 (model)      (shared         (DOM)     (browser)   (pure)        │
              view)                                               ├─► preview and thumbnails
                │                                                 ├─► print
                └─► text, Markdown, DOCX, review checks           └─► PDF
```

Two decisions shape the rest:

1. **One view.** `buildView` decides what is visible, in which order and under which title. Every output reads it, so a hidden entry cannot reappear in one format.
2. **One layout.** The browser measures each block once and a pure function assigns blocks to pages. Preview, print and PDF use those same pages. The PDF writer copies measured positions and never lays text out itself.

## Project structure

| Path             | Responsibility                                                                          |
| ---------------- | --------------------------------------------------------------------------------------- |
| `src/model/`     | Document types, section and design registries, migration, rich text, dates, shared view |
| `src/templates/` | Template definitions, one file each                                                     |
| `src/render/`    | Blocks, measuring, pagination, fitting, document styles and fonts                       |
| `src/storage/`   | IndexedDB, documents, history, backup and preferences                                   |
| `src/state/`     | Small observable store, library state, and the open document with undo and saving       |
| `src/export/`    | PDF, print, DOCX, text, and reading text back from PDF                                  |
| `src/import/`    | JSON, PDF, DOCX, text and photographs                                                   |
| `src/analysis/`  | Layout checks, writing checks and job comparison                                        |
| `src/ui/`        | Library, editor, inspector, dialogs and shared controls                                 |
| `src/sw.js`      | Service worker; the build fills in its file list                                        |
| `tests/`         | Unit and browser tests                                                                  |

`model`, `templates` and `analysis` do not use the DOM. `ui` may import from every layer; no other layer imports from `ui`.

## State

`createStore` is a 30-line observable. `useStore(store, selector)` re-renders a component only when its selected value changes. `edit()` in `state/editor.ts` is the only way to change the open document: it records undo history, merges rapid typing into one step and schedules a save.

## Security

- Imported data passes through `migrate()`, which copies known fields after checking them. Photographs must be JPEG, PNG or WebP data.
- Stored rich text is a small Markdown-like format and never HTML. User text reaches the page through text nodes only.
- Links are limited to `http`, `https`, `mailto` and `tel`.
- Imports have size limits, including for the unpacked content of Word files.
- Production builds carry a content security policy that allows only the application's own files.

## Dependencies

| Package         | Reason                                                   |
| --------------- | -------------------------------------------------------- |
| `preact`        | Interface rendering                                      |
| `pdfkit`        | PDF structure and font embedding, loaded on first export |
| `woff2-encoder` | Unpacks web fonts for the PDF in a worker                |
| `pdfjs-dist`    | Reads text from PDFs, loaded when needed                 |
| `fflate`        | Zip container of Word files                              |
| `lucide-preact` | Interface icons                                          |
| `@fontsource/*` | Font files, served with the application                  |
