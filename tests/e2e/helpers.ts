import { readFile } from 'node:fs/promises';
import { expect, type Download, type Page } from '@playwright/test';

export async function createExample(page: Page, template?: string): Promise<void> {
  await page.goto('./');
  await page.getByRole('button', { name: 'New resume' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'New resume' });
  await dialog.getByText('Example content').click();
  if (template) await dialog.getByRole('button', { name: new RegExp(`^${template}`) }).click();
  await dialog.getByRole('button', { name: /^Create with/ }).click();
  await expect(page.locator('.sheet').first()).toContainText('Maren Okafor');
}

export async function createBlank(page: Page): Promise<void> {
  await page.goto('./');
  await page.getByRole('button', { name: 'New resume' }).first().click();
  await page.getByRole('button', { name: /^Create with/ }).click();
  await expect(page.getByRole('textbox', { name: 'Document name' })).toBeVisible();
}

export const row = (page: Page, name: string) => page.locator('.row-main', { hasText: name });
export const sheets = (page: Page) => page.locator('.sheet');

export async function saved(page: Page): Promise<void> {
  await expect(page.locator('.save-state')).toHaveText('Saved');
}

/** Chooses an item from one of the editor's menus. */
export async function menu(page: Page, name: string, item: string): Promise<void> {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('menu').getByText(item, { exact: true }).click();
}

export const importFile = async (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import' }).first().click();
  await (await chooser).setFiles(file);
};

export const json = (data: unknown, name = 'resume.json') => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)),
});

export interface PdfFacts {
  pages: string[];
  sizes: [number, number][];
  links: string[];
}

export async function readPdf(data: Uint8Array): Promise<PdfFacts> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const file = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
  const facts: PdfFacts = { pages: [], sizes: [], links: [] };
  for (let n = 1; n <= file.numPages; n++) {
    const page = await file.getPage(n);
    const { items } = await page.getTextContent();
    facts.pages.push(items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''));
    const [x0, y0, x1, y1] = page.view as [number, number, number, number];
    facts.sizes.push([x1 - x0, y1 - y0]);
    const notes = (await page.getAnnotations()) as { url?: string }[];
    facts.links.push(...notes.flatMap((a) => a.url ?? []));
  }
  return facts;
}

export const downloaded = async (d: Download) => readFile(await d.path());

export async function exportAs(
  page: Page,
  format: string,
  options?: () => Promise<void>,
): Promise<{ name: string; data: Buffer }> {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: new RegExp(format) }).check();
  await options?.();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: /^Export / }).click();
  const file = await download;
  return { name: file.suggestedFilename(), data: await downloaded(file) };
}
