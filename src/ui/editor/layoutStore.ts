import type { Layout } from '../../render/layout';
import { createStore } from '../../state/store';

/** Results of the latest layout, published by the canvas for the status bar, review and export. */
export const layoutStore = createStore<{
  pages: number;
  design: Layout['design'] | null;
  fit: Layout['fit'] | null;
  clipped: number;
  page: number;
  /** Scale actually shown, after fitting to width or page. */
  scale: number;
  fontsReady: boolean;
}>({ pages: 0, design: null, fit: null, clipped: 0, page: 1, scale: 1, fontsReady: true });
