# Deployment

```sh
npm ci
npm run build
```

Upload the contents of `dist/` to any static host. Paths are relative, so a subfolder works without configuration. HTTPS is needed for offline use.

## Netlify

[`netlify.toml`](../netlify.toml) contains the build command and output folder. They take precedence over the settings in the Netlify interface.

## GitHub Pages

Add this as `.github/workflows/pages.yml` and choose **GitHub Actions** under **Settings → Pages**:

```yaml
name: Pages
on:
  push:
    branches: [master]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: github-pages
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
      - uses: actions/deploy-pages@v4
```

This workflow is an example and has not been run for this repository.

## Headers

- The content security policy is part of `index.html`. If the host also sends one as a header for every file, `script-src` must additionally allow `'unsafe-eval'` for the font worker (`fontWorker-*.js`), or PDF export fails.
- Files in `assets/` have content hashes and can be cached permanently. `index.html` and `sw.js` should be revalidated on each visit.

## Changing address

Browser storage belongs to one origin. Documents do not follow when the site moves to another domain. Ask users to save a backup first and restore it at the new address. Data from version 1 is found only if version 2 is served from the same origin.
