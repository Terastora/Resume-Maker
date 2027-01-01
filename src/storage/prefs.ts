/** Small interface preferences. Resume content is never stored here. */
export interface Prefs {
  theme: 'system' | 'light' | 'dark';
  density: 'comfortable' | 'compact';
  leftWidth: number;
  rightWidth: number;
  leftOpen: boolean;
  rightOpen: boolean;
  zoom: 'width' | 'page' | number;
  guides: boolean;
  library: 'grid' | 'list';
  sort: 'updated' | 'created' | 'name';
  recentTemplates: string[];
  legacyImported: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  density: 'comfortable',
  leftWidth: 372,
  rightWidth: 308,
  leftOpen: true,
  rightOpen: true,
  zoom: 'width',
  guides: false,
  library: 'grid',
  sort: 'updated',
  recentTemplates: [],
  legacyImported: false,
};

const KEY = 'resume-studio:preferences';

export function loadPrefs(): Prefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return DEFAULT_PREFS;
    const known = Object.entries(raw).filter(([k, v]) => {
      const fallback = DEFAULT_PREFS[k as keyof Prefs];
      return fallback !== undefined && (k === 'zoom' || typeof v === typeof fallback);
    });
    return { ...DEFAULT_PREFS, ...Object.fromEntries(known) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch (error) {
    // Losing a panel width is harmless, so this is logged rather than shown.
    console.warn('Preferences could not be saved.', error);
  }
}
