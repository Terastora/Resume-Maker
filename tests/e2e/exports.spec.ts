import { expect, test } from '@playwright/test';
import { createExample, exportAs, importFile, json, readPdf, row, sheets } from './helpers';
import { longDoc } from './samples';

const A4: [number, number] = [595.28, 841.89];

test('exports a one-page PDF with selectable text, links and exact paper size @smoke', async ({ page }) => {
  await createExample(page);
  const { name, data } = await exportAs(page, 'PDF');
  expect(name).toMatch(/^Maren Okafor - .+\.pdf$/);
  const pdf = await readPdf(data);
  expect(pdf.pages).toHaveLength(1);
  expect(pdf.sizes[0]![0]).toBeCloseTo(A4[0], 0);
  expect(pdf.sizes[0]![1]).toBeCloseTo(A4[1], 0);
  const text = pdf.pages[0]!;
  const order = [
    'Maren Okafor',
    'Senior Software Engineer',
    'Northgate Analytics',
    'Tidetable',
    'BSc Computer Science',
  ].map((t) => text.indexOf(t));
  expect(order.every((at) => at >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(pdf.links).toContain('mailto:maren.okafor@example.com');
  expect(data.length).toBeLessThan(150_000);
});

test('exports several pages that match the preview, and a page range', async ({ page }) => {
  await page.goto('./');
  await importFile(page, json(longDoc()));
  await expect(sheets(page).nth(1)).toBeVisible();
  const count = await sheets(page).count();
  const all = await readPdf((await exportAs(page, 'PDF')).data);
  expect(all.pages).toHaveLength(count);
  const squeeze = (s: string) => s.replace(/\s/g, '');
  for (let i = 0; i < count; i++) {
    // Same words on the same page, in the same order, without repetition.
    expect(squeeze(all.pages[i]!)).toBe(squeeze(await sheets(page).nth(i).locator('.rs-page').innerText()));
  }
  const second = await readPdf(
    (await exportAs(page, 'PDF', () => page.getByRole('textbox', { name: 'Pages' }).fill('2'))).data,
  );
  expect(second.pages).toEqual([all.pages[1]]);
});

test('paper size can be changed for one export', async ({ page }) => {
  await createExample(page);
  const { data } = await exportAs(
    page,
    'PDF',
    async () => void (await page.getByLabel('Paper size').last().selectOption('letter')),
  );
  expect((await readPdf(data)).sizes[0]).toEqual([612, 792]);
  await expect(page.locator('.statusbar')).toContainText('A4');
});

test('prints only the resume, one sheet of paper per page', async ({ page }) => {
  await page.goto('./');
  await importFile(page, json(longDoc()));
  await expect(sheets(page).nth(1)).toBeVisible();
  const count = await sheets(page).count();
  await row(page, 'Experience').click();
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf.pages).toHaveLength(count);
  expect(pdf.sizes[0]![0]).toBeCloseTo(A4[0], 0);
  const text = pdf.pages.join(' ');
  expect(text).toContain('Position 1');
  for (const control of ['Add section', 'Inspector', 'Saved']) expect(text).not.toContain(control);
  await expect(page.locator('#print-root')).toHaveCount(0);
});

test('exports text, Markdown, Word and a project file that imports unchanged', async ({ page }) => {
  await createExample(page);
  const text = (await exportAs(page, 'Plain text')).data.toString();
  expect(text).toContain('EXPERIENCE');
  const markdown = (await exportAs(page, 'Markdown')).data.toString();
  expect(markdown).toMatch(/^# Maren Okafor/);
  const { strFromU8, unzipSync } = await import('fflate');
  const docx = unzipSync(new Uint8Array((await exportAs(page, 'Word')).data));
  expect(strFromU8(docx['word/document.xml']!)).toContain('Halden Freight Systems');

  const project = (await exportAs(page, 'JSON')).data.toString();
  await page.getByRole('link', { name: 'All resumes' }).click();
  await importFile(page, json(project));
  await expect(page.getByRole('textbox', { name: 'Document name' })).toHaveValue('Example resume 2');
  expect((await exportAs(page, 'Plain text')).data.toString()).toBe(text);
});

test('explains what to do when a script cannot be drawn', async ({ page }) => {
  await createExample(page);
  await row(page, 'Personal details').click();
  await page.getByLabel('Full name').fill('مريم حداد');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('Save as PDF');
});

test('fits one page within readable limits, reports changes and warns when it cannot', async ({ page }) => {
  await page.goto('./');
  await importFile(page, json(longDoc({ positions: 5 })));
  await expect(sheets(page).nth(1)).toBeVisible();
  await page.getByLabel('Document length').selectOption('prefer1');
  await expect(sheets(page)).toHaveCount(1);
  await expect(page.locator('.statusbar')).toContainText('tightened');
  await page.getByLabel('Document length').selectOption('auto');
  await expect(sheets(page)).toHaveCount(2);

  await page.getByRole('link', { name: 'All resumes' }).click();
  await importFile(page, json({ ...longDoc(), id: 'longer', name: 'Longer' }));
  await expect(sheets(page).nth(1)).toBeVisible();
  await page.getByLabel('Document length').selectOption('strict1');
  await expect(page.locator('.statusbar')).toContainText('Does not fit 1 page');
  await expect(sheets(page).nth(1)).toBeVisible();
});

test('crops a photograph and includes it in the PDF', async ({ page }) => {
  await createExample(page);
  const png = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 900, height: 600 });
    const x = c.getContext('2d')!;
    x.fillStyle = '#446';
    x.fillRect(0, 0, 450, 600);
    x.fillStyle = '#cba';
    x.fillRect(450, 0, 450, 600);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  const before = (await exportAs(page, 'PDF')).data.length;
  await row(page, 'Personal details').click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.panel.left').getByRole('button', { name: 'Add photograph' }).click();
  await (await chooser).setFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const dialog = page.getByRole('dialog', { name: 'Photograph' });
  await dialog.getByRole('button', { name: 'Circle' }).click();
  await dialog.getByLabel('Zoom').fill('2');
  await dialog.locator('.crop').focus();
  await page.keyboard.press('ArrowRight');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(sheets(page).first().locator('img')).toBeVisible();
  expect((await exportAs(page, 'PDF')).data.length).toBeGreaterThan(before + 2000);
});
