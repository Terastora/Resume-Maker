# Resume Studio

A resume editor that runs entirely in the browser. Documents are stored on your own device, the preview shows the real pages, and PDF export produces selectable text rather than a picture.

![Editor with the content list, page preview and design inspector](docs/images/editor-light.png)

<details>
<summary>More screenshots</summary>

![Document library](docs/images/library.png)
![Template gallery](docs/images/templates.png)
![Editor in the dark theme](docs/images/editor-dark.png)
![Preview on a phone](docs/images/phone.png)

</details>

All names and content in the screenshots are fictional.

## Features

- **Library**: several resumes with search, sorting, folders, duplicates, trash and restore.
- **Master profile and variants**: keep everything in one profile, copy entries into a resume, and refresh a copy only when you ask for it.
- **Editing**: structured entries or free text for each section, bold, italic, underline, links and lists, custom sections and fields, drag or keyboard reordering, hiding without deleting, undo and redo, and version history.
- **Templates**: eleven templates, including the three from version 1. Changing template never changes content, and a customized template can be saved, exported and imported.
- **Design**: paper size, margins, columns, typography, colors, headings, lists and dates, for the whole document, one section or one entry.
- **Pages**: A4, Letter, Legal or custom size, page breaks that keep headings with their text, and optional fitting to one or two pages within readable limits.
- **Review**: layout and machine-readability checks, writing suggestions, comparison with a job description, and a check of the text that can be extracted from the exported PDF. These are rule-based aids. They do not predict how a particular employer's system behaves.
- **Offline use** after the first visit, light and dark themes, and layouts for desktop, tablet and phone.

## Installation and development

Requires Node.js 22.12 or later.

```sh
git clone https://github.com/Terastora/Resume-Maker.git
cd Resume-Maker
npm ci
npm run dev
```

| Command                                | Purpose                                    |
| -------------------------------------- | ------------------------------------------ |
| `npm run dev`                          | Development server                         |
| `npm run build`                        | Type check and production build in `dist/` |
| `npm run preview`                      | Serve the production build locally         |
| `npm test`                             | Unit and integration tests                 |
| `npm run test:e2e`                     | Browser tests against the production build |
| `npm run lint`, `npm run format:check` | Static checks                              |

## Deployment

`dist/` is a static site that works from any folder, including a GitHub Pages project page. Serve it over HTTPS, which browsers require for offline use. Opening `index.html` directly from disk does not work. Step-by-step notes are in [docs/deployment.md](docs/deployment.md).

## Import and export

| Format               | Export                                                 | Import                                                 |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| PDF                  | Selectable text, links, page range, color or grayscale | Text only, as a draft to review                        |
| Word (DOCX)          | Editable, one column, no photograph                    | Text only, as a draft to review                        |
| Plain text, Markdown | Content in reading order                               | As a draft to review                                   |
| Resume Studio JSON   | Complete document with photograph                      | Complete, including files from version 1               |
| Backup               | All documents and custom templates                     | Added next to existing documents, never replacing them |

Printing uses the same pages as the PDF. Choose "None" for margins and turn on background graphics if the browser's print dialog has changed those settings.

## Privacy

Resume content is kept in the browser's IndexedDB storage on your device. There is no account, server, analytics or third-party request, and the production build has a content security policy that blocks connections to other servers.

Browser storage is not a backup: clearing site data deletes the documents. Use **Storage and backup** to save a copy. Backups and exported files are not encrypted.

## Keyboard shortcuts

On macOS, use Cmd in place of Ctrl. The same list is available under **Help**.

| Library       |          | Document           |                          |
| ------------- | -------- | ------------------ | ------------------------ |
| New resume    | `Alt+N`  | Undo               | `Ctrl+Z`                 |
| Search        | `/`      | Redo               | `Ctrl+Y`, `Ctrl+Shift+Z` |
| Import a file | `Ctrl+O` | Save a version     | `Ctrl+S`                 |
|               |          | Export             | `Ctrl+E`                 |
|               |          | Print              | `Ctrl+P`                 |
|               |          | Import a file      | `Ctrl+O`                 |
|               |          | Keyboard shortcuts | `?`                      |

| View                             |                  | Entry focused in the content list |                    |
| -------------------------------- | ---------------- | --------------------------------- | ------------------ |
| Content panel                    | `Alt+1`          | Move                              | `Alt+↑`, `Alt+↓`   |
| Inspector                        | `Alt+2`          | Duplicate                         | `Ctrl+D`           |
| Preview without panels           | `Alt+3`          | Copy, paste                       | `Ctrl+C`, `Ctrl+V` |
| Zoom                             | `Alt+=`, `Alt+-` | Delete                            | `Del`              |
| Fit to width                     | `Alt+0`          |                                   |                    |
| Leave preview or clear selection | `Esc`            |                                   |                    |

In text fields: `Ctrl+B` bold, `Ctrl+I` italic, `Ctrl+U` underline, `Ctrl+K` link.

## Browser compatibility

The full browser test suite runs in Chrome. Writing a resume and exporting a PDF is also tested in Firefox and in WebKit, the engine used by Safari. Safari itself and physical phones have not been tested. Internet Explorer and browsers without IndexedDB, CSS `color-mix()` or ES2022 support are not supported.

## Known limitations

- PDF export supports Latin, Greek, Cyrillic, Japanese, Korean and simplified Chinese text. Traditional Chinese uses the simplified Chinese font and may lack some characters. Arabic, Hebrew, Indic, Thai and similar scripts cannot be exported directly; the application says so and suggests printing to PDF from the browser.
- Word export keeps content and basic styling, not the page design.
- Imported PDF and Word files are read as text. Scanned PDFs contain no text and cannot be imported.
- Documents do not synchronize between devices. Move them with a backup or a JSON file.
- The interface is in English. Headings can be renamed, and each document has its own language for dates and for spell checking of descriptions.
- Offline use includes every template with Latin text, accented letters included. Fonts for Greek, Cyrillic and East Asian text, and the PDF reader, become available offline after they have been used once online.

## Documentation

- [Architecture](docs/architecture.md)
- [Data model, storage and migration](docs/data-model.md)
- [Templates](docs/templates.md)
- [Design system](docs/design-system.md)
- [Layout and export](docs/export.md)
- [Testing](docs/testing.md)
- [Performance](docs/performance.md)
- [Deployment](docs/deployment.md)
- [Contributing](CONTRIBUTING.md) and [change log](CHANGELOG.md)

License texts of the bundled fonts and libraries are written to `third-party-licenses.txt` in each build.
