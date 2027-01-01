# Change log

## 2.0.1

### Fixed

- Exporting a PDF offline failed for most templates, and for names with accented letters, until their fonts had been used online
- A font that is missing offline is now explained instead of reported as "Failed to fetch"

## 2.0.0

A complete rebuild. The original application is preserved in the branch `legacy/v1-original` and the tag `v1.0-original`.

### Added

- Library with several documents, folders, search, trash, version history, backup and restore
- Master profile, variants, and copying between documents
- Undo and redo, keyboard reordering, context menus and shortcuts
- Eight new templates, custom templates, and design settings for documents, sections and entries
- Real pagination with A4, Letter, Legal and custom paper, and page-length fitting with readable limits
- PDF with selectable text and links, and export to Word, Markdown and plain text
- Import of PDF, Word and text files as drafts to review
- Layout, writing, job-description and PDF text checks
- Offline use, dark theme, tablet and phone layouts

### Kept

- The Classic, Modern and Elegant templates
- JSON files and browser data from version 1, which are converted when opened
- Running without an account or server

### Fixed

- An imported file could run scripts through the photograph field
- Skills were lost when importing the oldest file format
- PDF files contained only a picture of the page, and one-page mode could shrink text below 8 pt
- The Elegant template ignored the section order
- Loading the example or clearing the form replaced the current resume without a way back
- Failed saves were not reported
- Reordering required a mouse
- Libraries and fonts were loaded from third-party servers

### Migration

Version 2 must be served over HTTP or HTTPS and is built with Node.js; `index.html` can no longer be opened directly from disk. Serve it from the same address as version 1 to pick up the resume saved there. Files exported by version 2 cannot be opened in version 1.
