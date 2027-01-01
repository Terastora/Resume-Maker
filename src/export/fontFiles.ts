type Reply = { url: string; font: Uint8Array } | { url: string; error: string };

const waiting = new Map<string, { resolve: (font: Uint8Array) => void; reject: (e: Error) => void }>();
const files = new Map<string, Promise<Uint8Array>>();
let worker: Worker | undefined;

function start(): Worker {
  const w = new Worker(new URL('./fontWorker.ts', import.meta.url), { type: 'module' });
  w.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
    const request = waiting.get(data.url);
    waiting.delete(data.url);
    if ('font' in data) request?.resolve(data.font);
    else request?.reject(new Error(data.error));
  });
  w.addEventListener('error', () => {
    for (const r of waiting.values()) r.reject(new Error('Fonts could not be prepared.'));
    waiting.clear();
    worker = undefined;
  });
  return w;
}

/** TrueType data of a bundled font. Kept for the next export; a failed download can be tried again. */
export function fontFile(url: string): Promise<Uint8Array> {
  let file = files.get(url);
  if (!file) {
    file = new Promise<Uint8Array>((resolve, reject) => {
      waiting.set(url, { resolve, reject });
      worker ??= start();
      worker.postMessage({ url });
    });
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}
