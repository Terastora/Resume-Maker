import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Everything is served with the application, so nothing else needs to be reachable. Inline styles
 * are needed for computed page geometry; WebAssembly decompresses fonts for PDF export.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Fonts used by the interface and the default templates, kept for offline use from the first visit. */
const CORE_FONT = /source-sans-3-latin-\d+-|(source-serif-4|ibm-plex-mono)-latin-\d+-normal/;

/** East Asian fonts and the PDF reader are large and rarely needed; they are kept after their first use. */
const ON_DEMAND = /assets\/(400|700|pdf|pdf\.worker[^/]*)-[\w-]+\.(js|css)$/;

/** License texts of every package that can end up in the build, as those licenses require. */
function licenses(): string {
  const lock = JSON.parse(readFileSync(new URL('./package-lock.json', import.meta.url), 'utf8')) as {
    packages: Record<string, { version?: string; license?: string; dev?: boolean; optional?: boolean }>;
  };
  return Object.entries(lock.packages)
    .filter(([path, p]) => path && !p.dev && !p.optional)
    .map(([path, p]) => {
      const dir = new URL(`./${path}/`, import.meta.url);
      const texts = readdirSync(dir).filter((f) => /^(licen[sc]e|notice)/i.test(f));
      const title = `${path.replace(/^.*node_modules\//, '')} ${p.version} (${p.license ?? 'see below'})`;
      return [title, ...texts.map((f) => readFileSync(new URL(f, dir), 'utf8').trim())].join('\n\n');
    })
    .join(`\n\n${'-'.repeat(80)}\n\n`);
}

/** Adds the content security policy, the service worker and license texts to production builds. */
const production = (): Plugin => ({
  name: 'production-files',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  },
  generateBundle(_, bundle) {
    this.emitFile({ type: 'asset', fileName: 'third-party-licenses.txt', source: licenses() });
    const files = Object.keys(bundle).filter(
      (f) => (/\.(js|css|wasm)$/.test(f) && !ON_DEMAND.test(f)) || CORE_FONT.test(f),
    );
    const shell = ['./', './icon.svg', './manifest.webmanifest', ...files.map((f) => `./${f}`)];
    const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
    const version = createHash('sha256')
      .update(source + shell.join())
      .digest('hex')
      .slice(0, 12);
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: source.replace('__VERSION__', version).replace("['__SHELL__']", JSON.stringify(shell)),
    });
  },
});

export default defineConfig({
  // Relative paths let the build run from any folder, including a GitHub Pages project site.
  base: './',
  plugins: [production()],
  // Loaded on demand; listing them avoids a page reload the first time each is used in development.
  optimizeDeps: { include: ['pdfkit', 'woff2-encoder/decompress', 'pdfjs-dist', 'fflate', 'lucide-preact'] },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // Fonts must stay separate files so only the ones in use are downloaded.
    assetsInlineLimit: 0,
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
