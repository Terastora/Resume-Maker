import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createExample, menu, row, saved, sheets } from './helpers';

const audit = async (page: Page, where: string) => {
  // Transitions would be measured half way through.
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.rs-page')
    .analyze();
  expect(
    violations.map(
      (v) =>
        `${where}: ${v.id} ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 4)
          .join(' | ')}`,
    ),
  ).toEqual([]);
};

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility violations, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('./');
    await expect(page.getByText('No resumes yet')).toBeVisible();
    await audit(page, 'empty library');
    await createExample(page);
    await row(page, 'Experience').click();
    await row(page, 'Senior Software Engineer').click();
    await audit(page, 'editor');
    for (const tab of ['Templates', 'Review']) {
      await page.getByRole('tab', { name: tab }).click();
      await audit(page, tab);
    }
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await audit(page, 'export');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await audit(page, 'menu');
    await page.keyboard.press('Escape');
    await menu(page, 'View', 'Preferences');
    await audit(page, 'preferences');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'All resumes' }).click();
    await expect(page.locator('.doc-card')).toHaveCount(1);
    await audit(page, 'library');
    await page.getByRole('button', { name: 'List' }).click();
    await audit(page, 'list');
  });
}

const VIEWPORTS: [name: string, width: number, height: number][] = [
  ['large desktop', 1920, 1080],
  ['laptop', 1366, 768],
  ['tablet landscape', 1024, 768],
  ['tablet portrait', 768, 1024],
  ['phone', 390, 844],
];

for (const [name, width, height] of VIEWPORTS) {
  test(`never scrolls sideways: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const check = async (where: string) => {
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth + 1;
        const visible = (e: Element) =>
          getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
        return [
          ...document.querySelectorAll(
            '.topbar > *, .panel > *, .library-main > *, .library-tools > *, .statusbar > *, dialog',
          ),
        ]
          .filter((e) => visible(e) && (e.getBoundingClientRect().right > limit || e.getBoundingClientRect().left < -1))
          .map((e) => `${e.tagName}.${e.className}`);
      });
      expect(wide, where).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        where,
      ).toBeLessThanOrEqual(0);
    };
    await page.goto('./');
    await check('library');
    await createExample(page);
    await check('editor');
    // At "Width" zoom the page itself must fit as well.
    await expect(page.locator('.sheet').first()).toBeAttached();
    expect(await page.locator('.canvas').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('edits, previews, styles and exports', async ({ page }) => {
    await createExample(page);
    await row(page, 'Personal details').tap();
    await page.getByLabel('Full name').fill('Phone User');
    await page.getByRole('tab', { name: 'Preview' }).tap();
    await expect(sheets(page).first()).toContainText('Phone User');
    const box = (await sheets(page).first().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await sheets(page).first().getByText('Northgate Analytics').tap();
    await expect(page.getByLabel('Job title')).toBeVisible();
    await page.getByRole('tab', { name: 'Design' }).last().tap();
    await page.getByRole('button', { name: 'Choose a template' }).tap();
    await page.getByRole('button', { name: /^Developer/ }).tap();
    await page.getByRole('tab', { name: 'Review' }).last().tap();
    await expect(page.getByText('Compare with a job description')).toBeVisible();
    await page.getByRole('button', { name: 'Export', exact: true }).tap();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export PDF' }).tap();
    expect((await download).suggestedFilename()).toContain('Phone User');
    for (const b of await page.locator('.mobile-tabs button, .topbar .btn, .topbar .icon-btn').all()) {
      const size = await b.boundingBox();
      if (size) expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(24);
    }
  });
});

test('works offline after the first visit, including PDF export', async ({ page, context }) => {
  await createExample(page);
  await saved(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(sheets(page).first()).toContainText('Maren Okafor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await download;
});

const TEMPLATES = [
  'Minimal Professional',
  'Modern Corporate',
  'Academic',
  'Developer',
  'Executive',
  'Creative Professional',
  'Elegant Editorial',
  'Compact Graduate',
  'Classic',
  'Modern (?!Corporate)',
  'Elegant (?!Editorial)',
];

for (const template of TEMPLATES) {
  test(`exports offline after a single visit: ${template}`, async ({ page, context }) => {
    await page.goto('./');
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Only the library has been shown, so the template has not loaded its own fonts yet.
    await context.setOffline(true);
    await createExample(page, template);
    await page.locator('.row-main', { hasText: 'Personal details' }).click();
    await page.getByRole('textbox', { name: 'Full name' }).fill('Łucja Şahin Dvořák Đăng');
    await expect(sheets(page).first()).toContainText('Łucja Şahin Dvořák Đăng');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const download = page.waitForEvent('download', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Export PDF' }).click();
    await download;
  });
}

test('explains a missing font when exporting offline', async ({ page, context }) => {
  await createExample(page);
  await saved(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('.row-main', { hasText: 'Personal details' }).click();
  await context.setOffline(true);
  await page.reload();
  await page.locator('.row-main', { hasText: 'Personal details' }).click();
  await page.getByRole('textbox', { name: 'Full name' }).fill('Мария Иванова');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await expect(page.getByRole('dialog')).toContainText('Connect to the internet and try again');
});

test('only contacts its own server', async ({ page }) => {
  const other: string[] = [];
  page.on('request', (r) => !/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url()) && other.push(r.url()));
  await createExample(page, 'Developer');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await download;
  expect(other).toEqual([]);
});
