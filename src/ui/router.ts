import { createStore } from '../state/store';

export type Route = { page: 'library' } | { page: 'edit'; id: string };

const parse = (): Route => {
  const id = /^#\/edit\/([\w-]+)$/.exec(location.hash)?.[1];
  return id ? { page: 'edit', id } : { page: 'library' };
};

export const router = createStore<{ route: Route }>({ route: parse() });

addEventListener('hashchange', () => router.set({ route: parse() }));

export const openInEditor = (id: string): void => void (location.hash = `#/edit/${id}`);
export const openLibrary = (): void => void (location.hash = '#/');
