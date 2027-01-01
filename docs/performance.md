# Performance

Measured in Chrome on one Windows 11 desktop, window 1366 × 768, production build served from localhost. Single runs on one machine: use them to compare, not as guarantees.

## Compared with version 1

| Measure                              | Version 1                        | Version 2                   |
| ------------------------------------ | -------------------------------- | --------------------------- |
| Load event, empty cache              | 1347 ms                          | 53 ms                       |
| Scripts, styles and fonts at start   | 671 KB, from third-party servers | 486 KB (109 KB transferred) |
| Typing to updated page, median / p95 | 25.5 / 39.4 ms                   | 13.1 / 22.4 ms              |
| Changing template                    | 23 to 128 ms                     | 14 to 26 ms                 |
| PDF export, first / repeated         | 528 ms / not measured            | 290 / 224 ms                |
| PDF size and content                 | 442 KB, picture only             | 36 KB, selectable text      |

The load times are not like for like. Version 1 fetched libraries and fonts from the internet, while version 2 was served locally; on a real host, its load time depends on the connection. Sizes are uncompressed unless stated.

## Larger workloads

| Workload                                         | Result                                   |
| ------------------------------------------------ | ---------------------------------------- |
| Typing in a 4-page document, median / p95        | 16.4 / 38.1 ms, no task above 50 ms      |
| PDF of that document, first / repeated           | 333 / 247 ms                             |
| 60 quick template changes                        | JavaScript memory stays at about 10.5 MB |
| Library with 100 four-page resumes, until listed | 339 ms                                   |
| Search in that library                           | 69 ms                                    |
| Storage for 100 such resumes                     | About 400 KB                             |
| Importing a 24-megapixel picture (791 KB)        | 238 ms, stored as 153 KB                 |

The library figures come from the development server.

## Remaining costs

- The first visit also downloads about 3 MB of fonts in the background, so every template works offline. Later versions download only fonts that changed.
- The PDF writer (227 KB compressed) is loaded with the first export, and the PDF reader (444 KB plus a 1.3 MB worker) with the first PDF import or text check.
- The build is about 30 MB, mostly East Asian fonts. Browsers download only the small parts a document needs.
- The whole document is laid out again after each change. This stays within a few frames for resumes, but is not meant for documents of dozens of pages.
