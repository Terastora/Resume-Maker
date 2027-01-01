/**
 * Unpacks WOFF2 fonts to TrueType for PDFKit, which cannot subset compressed fonts.
 *
 * This runs in a worker because the decoder's bindings create functions from strings. The page's
 * content security policy forbids that, and it should stay forbidden where resume content is shown.
 */
import decompress from 'woff2-encoder/decompress';

addEventListener('message', (event: MessageEvent<{ url: string }>) => {
  const { url } = event.data;
  fetch(url)
    .catch(() => {
      throw new Error(
        'A font this document needs is not available offline yet. Connect to the internet and try again.',
      );
    })
    .then(async (r) => {
      if (!r.ok) throw new Error(`Font download failed (${r.status}).`);
      const font = new Uint8Array(await decompress(await r.arrayBuffer()));
      postMessage({ url, font }, { transfer: [font.buffer] });
    })
    .catch((e: unknown) => postMessage({ url, error: e instanceof Error ? e.message : String(e) }));
});
