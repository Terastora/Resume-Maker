import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths let the build run from any folder, including a GitHub Pages project site.
  base: './',
  // Loaded on demand; listing them avoids a page reload the first time each is used in development.
  optimizeDeps: { include: ['pdfkit', 'woff2-encoder/decompress', 'pdfjs-dist', 'fflate', 'lucide-preact'] },
  build: {
    target: 'es2022',
    // Fonts must stay separate files so only the ones in use are downloaded.
    assetsInlineLimit: 0,
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
