# Testing

```sh
npm test                                   # unit and integration, Node
npx playwright install firefox webkit      # once
npm run test:e2e                           # all browsers
npx playwright test --project=chrome       # Chrome only, uses the installed browser
```

| Suite                  | Covers                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/migrate`   | Version 1 files, unsafe and damaged input, round trips                                                               |
| `tests/unit/layout`    | Pagination, widows, kept headings, balanced columns, fitting, templates                                              |
| `tests/unit/state`     | Undo, saving, history, storage, backup and restore, using an in-memory IndexedDB                                     |
| `tests/unit/text`      | Rich text, dates, plain text, Markdown, DOCX                                                                         |
| `tests/unit/analysis`  | Checks, writing suggestions, job comparison, text import                                                             |
| `tests/unit/pageRange` | Page range input                                                                                                     |
| `tests/e2e/workflows`  | Editing, templates, library, profile, history, import, keyboard use, backup                                          |
| `tests/e2e/exports`    | PDF text compared with the preview, paper size, links, print, other formats, photographs                             |
| `tests/e2e/interface`  | Accessibility rules in both themes, screen sizes, phone workflow, offline export with every template, network access |

Browser tests build the application and run against the production files, so the content policy and service worker are included. Tests marked `@smoke` also run in Firefox and WebKit.

Automated accessibility rules find only part of all problems. Changes to controls should also be tried with the keyboard and a screen reader.

Use fictional people in tests and screenshots. `src/model/sample.ts` and `tests/e2e/samples.ts` provide them.
