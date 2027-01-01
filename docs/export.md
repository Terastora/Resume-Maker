# Layout and export

## Layout

1. `render/blocks.ts` turns the document view into flat blocks: headings, entry heads, paragraphs, list items.
2. `render/layout.ts` lets the browser measure them at the real column width.
3. `render/paginate.ts` assigns blocks to pages using heights only. Headings stay with the text that follows, the last item of a list is not left alone on a page, and a paragraph keeps at least two lines on each side of a break.
4. The same elements are moved into fixed-size pages.

Zoom is a CSS transform, so it never changes line breaks.

**Fitting.** "Prefer one page" and the related settings reduce, in overlapping order, gaps, margins, line height and finally type size. Limits are 9.5 pt type, or 9 pt for the strict setting. If the content still does not fit, the document stays longer and the application says so. Stored settings are not changed.

## PDF

`export/pdf.ts` lays the pages out off screen, reads the position of every line, and writes text at that position with PDFKit. Backgrounds, rules and bullets become vector shapes. Fonts are embedded as subsets, links stay active, and headings and paragraphs are tagged. Document information contains the title, author and language.

Web fonts are unpacked in a worker because the decoder generates code at run time, which the page's content policy does not allow.

If a character cannot be drawn correctly, export stops and names the affected text. It never substitutes a missing-glyph box. Scripts that need complex shaping can be exported with the browser's print dialog.

## Print

Print styles hide the interface and give each page its own sheet. The browser's own print command produces the same result.

## DOCX, Markdown and plain text

These are written from the shared view. The Word file uses real heading styles, lists, tab stops and links in a single column.

## Checking an export

**Review → Read text from PDF** exports the document, reads the text back with PDF.js and compares it with the content.
