# Design system

The interface is a quiet workspace around the page. The page is the only strong shape on screen, controls are compact, and color is used for state rather than decoration. Tokens are defined in [`src/styles/tokens.css`](../src/styles/tokens.css); components use token names and never raw values.

Resume pages do not use these tokens. Their appearance comes from the document design described in [templates.md](templates.md).

## Color

| Token                             | Use                                               |
| --------------------------------- | ------------------------------------------------- |
| `--bg`, `--canvas`                | Application background, area behind the page      |
| `--panel`, `--surface`, `--hover` | Panels, grouped controls, pointer feedback        |
| `--ink`, `--ink-2`                | Main text, secondary text                         |
| `--line`, `--line-strong`         | Separators, borders of inputs                     |
| `--accent`, `--accent-soft`       | Primary action, selection                         |
| `--danger`, `--warn`, `--info`    | Destructive actions and problems, warnings, notes |

The dark theme replaces the same tokens. Text must reach 4.5:1 and control borders 3:1 in both themes. Color never carries meaning alone.

## Typography

- Source Sans 3 for the interface, 12 to 16 px. 14 px is the default and 12 px the minimum.
- Source Serif 4 for the product name and page titles only.
- IBM Plex Mono for measurements, counts and shortcuts.

## Space, shape and depth

Spacing uses `--s1` to `--s7` (4, 8, 12, 16, 24, 32, 48 px). Radii are 4, 6 and 10 px. Shadows are used only for things above the page plane: menus, dialogs and the paper. The compact density reduces control and row height.

## Components

| Component         | Notes                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Buttons           | One primary button per area. Icon buttons always have an accessible name and a tooltip      |
| Menus             | Arrow keys, Home, End, type-ahead and Escape; focus returns to the trigger                  |
| Dialogs           | Native `<dialog>`: focus stays inside, Escape closes, focus returns                         |
| Number fields     | A slider with a text field for exact values                                                 |
| Overridden values | Marked, with a reset to the inherited value                                                 |
| Notices           | Polite announcements; destructive actions offer Undo instead of asking first where possible |

## Responsive behavior

| Width          | Layout                                                                     |
| -------------- | -------------------------------------------------------------------------- |
| Above 1180 px  | Content, page and inspector side by side                                   |
| 761 to 1180 px | Content and page; the inspector opens over the page                        |
| Up to 760 px   | One view at a time, with a tab bar for content, preview, design and review |

Controls are larger on touch screens: list and menu targets grow to 36 to 42 px.

## Motion

Transitions last 120 ms and explain a change of state. They are removed when the system asks for reduced motion.

## Wording

Labels name the object or action ("Export PDF", "Move to trash"). Messages say what happened and what can be done next. No exclamation marks, no praise.
