/** Reference shown in the application and repeated in README.md. */
export const SHORTCUTS: [group: string, items: [label: string, keys: string][]][] = [
  [
    'Library',
    [
      ['New resume', 'Alt+N'],
      ['Search', '/'],
      ['Import a file', 'Ctrl+O'],
    ],
  ],
  [
    'Document',
    [
      ['Undo', 'Ctrl+Z'],
      ['Redo', 'Ctrl+Y or Ctrl+Shift+Z'],
      ['Save a version', 'Ctrl+S'],
      ['Export', 'Ctrl+E'],
      ['Print', 'Ctrl+P'],
      ['Import a file', 'Ctrl+O'],
      ['Keyboard shortcuts', '?'],
    ],
  ],
  [
    'View',
    [
      ['Show or hide content panel', 'Alt+1'],
      ['Show or hide inspector', 'Alt+2'],
      ['Preview without panels', 'Alt+3'],
      ['Zoom in or out', 'Alt+= or Alt+-'],
      ['Fit to width', 'Alt+0'],
      ['Leave preview or clear selection', 'Esc'],
    ],
  ],
  [
    'Entries, when one is focused in the content list',
    [
      ['Move up or down', 'Alt+↑ or Alt+↓'],
      ['Duplicate', 'Ctrl+D'],
      ['Copy and paste', 'Ctrl+C and Ctrl+V'],
      ['Delete', 'Del'],
    ],
  ],
  [
    'Text',
    [
      ['Bold, italic, underline', 'Ctrl+B, Ctrl+I, Ctrl+U'],
      ['Link', 'Ctrl+K'],
    ],
  ],
];
