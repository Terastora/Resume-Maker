import { notify } from '../state/app';
import { flush } from '../state/editor';

/** Registers the service worker and offers new versions without interrupting work. */
export async function installOffline(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  // The first installation also changes the controller; only a requested update should reload.
  let reloading = false;
  const offer = (worker: ServiceWorker) =>
    notify('A new version is available.', {
      sticky: true,
      action: {
        label: 'Save and reload',
        run: () => {
          reloading = true;
          void flush().then(() => worker.postMessage('activate'));
        },
      },
    });
  workers.addEventListener('controllerchange', () => {
    if (reloading) location.reload();
  });
  const registration = await workers.register('./sw.js');
  if (registration.waiting && workers.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const next = registration.installing;
    next?.addEventListener('statechange', () => {
      if (next.state === 'installed' && workers.controller) offer(next);
    });
  });
}
