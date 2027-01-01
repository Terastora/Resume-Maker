import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createBlank, createExample, importFile, json, menu, row, saved, sheets } from './helpers';

test('fills in a new resume: details, experience, education, project, skills and a custom section @smoke', async ({
  page,
}) => {
  await createBlank(page);
  const sheet = sheets(page).first();

  await row(page, 'Personal details').click();
  await page.getByLabel('Full name').fill('Ines Marchetti');
  await page.getByLabel('Email').fill('ines@example.org');
  await expect(sheet).toContainText('Ines Marchetti');

  await row(page, 'Experience').click();
  await page.getByRole('button', { name: 'Add experience' }).click();
  await page.getByLabel('Job title').fill('Test lead');
  await page.getByLabel('Organization').fill('Harbor Rail');
  await page.getByLabel('Start', { exact: true }).fill('3/2021');
  await page.getByLabel('Ongoing').check();
  const description = page.getByRole('textbox', { name: 'Description' });
  await description.click();
  await page.getByRole('button', { name: 'Bullet list' }).click();
  await page.keyboard.type('Planned release testing');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Cut regressions by a third');
  await expect(sheet).toContainText('Mar 2021 – Present');
  await expect(sheet).toContainText('Cut regressions by a third');

  await row(page, 'Education').click();
  await page.getByRole('button', { name: 'Add education' }).click();
  await page.getByLabel('Degree or program').fill('BSc Mathematics');
  await row(page, 'Projects').click();
  await page.getByRole('button', { name: 'Add project' }).click();
  await page.getByLabel('Project name').fill('Timetable checker');
  await row(page, 'Skills').click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('TypeScript, SQL');
  for (const text of ['BSc Mathematics', 'Timetable checker', 'TypeScript']) await expect(sheet).toContainText(text);

  await page.getByRole('button', { name: 'Add section' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Custom section' }).click();
  await page.getByLabel('Heading').fill('Community');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Local history archive');
  await expect(sheet).toContainText('Local history archive');

  await saved(page);
  await page.reload();
  await expect(sheets(page).first()).toContainText('Local history archive');
  await expect(sheets(page).first()).toContainText('Cut regressions by a third');
});

test('keeps rich text formatting, links and line breaks', async ({ page }) => {
  await createBlank(page);
  await row(page, 'Professional summary').click();
  const text = page.getByRole('textbox', { name: 'Text', exact: true });
  await text.click();
  await page.keyboard.type('Plain ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('strong');
  await page.keyboard.press('Control+b');
  await page.keyboard.type(' end');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second *line*');
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Control+k');
  await page.getByLabel('Web or email address').fill('example.org/path');
  await page.getByRole('button', { name: 'Apply' }).click();
  const sheet = sheets(page).first();
  await expect(sheet.locator('b, strong')).toHaveText('strong');
  await expect(sheet.locator('a')).toHaveAttribute('href', 'https://example.org/path');
  await expect(sheet.locator('a')).toHaveText('Second *line*');
  await saved(page);
  await page.reload();
  await row(page, 'Professional summary').click();
  await expect(text.locator('b')).toHaveText('strong');
  await expect(text.locator('p')).toHaveCount(2);
});

test('reorders sections by dragging and entries with the keyboard', async ({ page }) => {
  await createExample(page);
  const names = () => page.locator('.sections > li > .row .text').allTextContents();
  const before = await names();
  const grip = page.getByRole('button', { name: /^Move Projects/ });
  const target = await page.locator('.sections > li').nth(0).boundingBox();
  const from = (await grip.boundingBox())!;
  await page.mouse.move(from.x + 8, from.y + 12);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, from.y - 30, { steps: 4 });
  await page.mouse.move(from.x + 8, target!.y + 4, { steps: 6 });
  await expect(page.locator('.drop-before')).toHaveCount(1);
  await page.mouse.up();
  expect(await names()).toEqual(['Projects', ...before.filter((n) => n !== 'Projects')]);

  await row(page, 'Experience').click();
  const entries = page.locator('.entries .text:not(.secondary)');
  await expect(entries).toHaveText(['Senior Software Engineer', 'Software Engineer']);
  await page.getByRole('button', { name: /^Move Software Engineer/ }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(entries).toHaveText(['Software Engineer', 'Senior Software Engineer']);
  const text = await sheets(page).first().innerText();
  expect(text.indexOf('Northgate')).toBeLessThan(text.indexOf('Halden'));
});

test('changes template without losing content and offers undo for replaced styling', async ({ page }) => {
  await createExample(page);
  const words = async () =>
    (await sheets(page).allInnerTexts())
      .join(' ')
      .split(/\s+/)
      .filter((w) => /\w{3}/.test(w))
      .map((w) => w.toLowerCase())
      .sort();
  const before = new Set(await words());
  await page.getByLabel('Text size').last().fill('11');
  await page.getByLabel('Text size').last().press('Enter');
  await page.getByRole('tab', { name: 'Templates' }).click();
  for (const name of ['Modern Corporate', 'Developer', 'Executive']) {
    await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(250);
    const now = new Set(await words());
    for (const w of ['maren', 'halden', 'northgate', 'postgresql', 'dissertation'])
      expect(
        [...now].some((x) => x.includes(w)),
        `${name}: ${w}`,
      ).toBe(true);
  }
  expect(before.size).toBeGreaterThan(50);
  await expect(page.getByText(/1 style change was replaced/)).toBeVisible();
});

test('adjusts margins, typography and a single section, and resets to inherited values', async ({ page }) => {
  await createExample(page);
  const name = page.locator('.sheet h1').first();
  const left = async () => (await name.boundingBox())!.x - (await sheets(page).first().boundingBox())!.x;
  const start = await left();
  const margin = page.getByLabel('Left margin').last();
  await margin.fill('30');
  await margin.press('Enter');
  await expect.poll(left).toBeGreaterThan(start + 20);

  await row(page, 'Experience').click();
  await expect(page.getByText('Changes here apply to this section only')).toBeVisible();
  await page.locator('summary', { hasText: 'Section headings' }).click();
  await page.getByLabel('Capitalization').selectOption('none');
  const headings = sheets(page).first().locator('h2');
  const transform = (t: string) =>
    headings.filter({ hasText: new RegExp(t, 'i') }).evaluate((h) => getComputedStyle(h).textTransform + h.textContent);
  await expect.poll(() => transform('experience')).toContain('Experience');
  expect(await transform('projects')).toMatch(/uppercase|PROJECTS/);
  await page.getByRole('button', { name: 'Reset to document' }).click();
  await expect.poll(() => transform('experience')).toMatch(/uppercase|EXPERIENCE/);
});

test('undoes and redoes text and structure', async ({ page }) => {
  await createExample(page);
  await row(page, 'Personal details').click();
  await page.getByLabel('Headline', { exact: true }).fill('Changed headline');
  await expect(sheets(page).first()).toContainText('Changed headline');
  await page.keyboard.press('Control+z');
  await expect(sheets(page).first()).not.toContainText('Changed headline');
  await page.keyboard.press('Control+Shift+z');
  await expect(sheets(page).first()).toContainText('Changed headline');

  await row(page, 'Experience').click();
  await row(page, 'Senior Software Engineer').focus();
  await page.keyboard.press('Delete');
  await expect(sheets(page).first()).not.toContainText('Halden');
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect(sheets(page).first()).toContainText('Halden');
});

test('copies entries, hides them, and keeps fields with the right entry', async ({ page }) => {
  await createExample(page);
  await row(page, 'Experience').click();
  await row(page, 'Senior Software Engineer').focus();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(page.locator('.entries > li')).toHaveCount(3);
  await page.getByLabel('Job title').fill('Copied role');
  await expect(sheets(page).first()).toContainText('Copied role');
  await expect(sheets(page).first()).toContainText('Senior Software Engineer');
  await page.locator('.entries > li').nth(1).getByRole('button', { name: 'Hide entry' }).click();
  await expect(sheets(page).first()).not.toContainText('Copied role');
});

test('manages several resumes: duplicate, switch, search, rename, folder, trash and restore', async ({ page }) => {
  await createExample(page);
  await menu(page, 'File', 'Duplicate');
  await expect(page.getByRole('textbox', { name: 'Document name' })).toHaveValue('Example resume copy');
  await row(page, 'Personal details').click();
  await page.getByLabel('Full name').fill('Second Person');
  await saved(page);
  await page.getByRole('link', { name: 'All resumes' }).click();
  await expect(page.locator('.doc-card')).toHaveCount(2);
  await page.locator('.doc-title', { hasText: /^Example resume$/ }).click();
  await expect(sheets(page).first()).toContainText('Maren Okafor');
  await page.getByRole('link', { name: 'All resumes' }).click();

  await page.getByRole('searchbox').fill('second person');
  await expect(page.locator('.doc-card')).toHaveCount(1);
  await page.getByRole('searchbox').fill('');

  const actions = page.getByRole('button', { name: 'Actions for Example resume copy' });
  await actions.click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Analyst');
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByRole('button', { name: 'Actions for Analyst' }).click();
  await page.getByRole('menuitem', { name: 'New folder' }).click();
  await page.getByLabel('Folder name').fill('Applications');
  await page.getByRole('button', { name: 'Create and move' }).click();
  await page.getByRole('button', { name: /^Applications/ }).click();
  await expect(page.locator('.doc-card')).toHaveCount(1);

  await page.getByRole('button', { name: 'Actions for Analyst' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  await page.getByRole('button', { name: /^Trash/ }).click();
  await page.getByRole('button', { name: 'Actions for Analyst' }).click();
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await page.getByRole('button', { name: /^All resumes/ }).click();
  await expect(page.locator('.doc-card')).toHaveCount(2);
});

test('master profile content is copied and only refreshed on request', async ({ page }) => {
  await createExample(page);
  await menu(page, 'File', 'Create master profile from this resume');
  await expect(page.getByText('Master profile created.')).toBeVisible();
  await page.getByRole('link', { name: 'All resumes' }).click();
  await page.getByRole('button', { name: 'New resume' }).first().click();
  await page.getByRole('dialog').getByText('Blank', { exact: true }).click();
  await page.getByRole('button', { name: /^Create with/ }).click();
  await row(page, 'Experience').click();
  await page.getByRole('button', { name: 'Insert from profile' }).click();
  await page.getByLabel(/^Senior Software Engineer/).check();
  await page.getByRole('button', { name: 'Insert 1' }).click();
  await row(page, 'Senior Software Engineer').click();
  await expect(page.getByText(/^Copied from "Master profile"/)).toBeVisible();
  await page.getByLabel('Job title').fill('Adapted title');
  await saved(page);
  await page.getByRole('link', { name: 'All resumes' }).click();
  await page.getByRole('button', { name: 'Master profile' }).click();
  await expect(sheets(page).first()).toContainText('Senior Software Engineer');
  await page.goBack();
  await page.locator('.doc-title', { hasText: 'Untitled resume' }).click();
  await row(page, 'Experience').click();
  await row(page, 'Adapted title').click();
  await page.getByRole('button', { name: 'Replace with the source version' }).click();
  await expect(page.getByLabel('Job title')).toHaveValue('Senior Software Engineer');
});

test('restores an earlier version without losing the present one', async ({ page }) => {
  await createExample(page);
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Version saved.')).toBeVisible();
  await row(page, 'Personal details').click();
  await page.getByLabel('Full name').fill('Later Name');
  await expect(sheets(page).first()).toContainText('Later Name');
  await menu(page, 'File', 'Version history');
  await page.locator('.history-row', { hasText: 'Saved version' }).getByRole('button', { name: 'Restore' }).click();
  await expect(sheets(page).first()).toContainText('Maren Okafor');
  await menu(page, 'File', 'Version history');
  await expect(page.locator('.history-row', { hasText: 'Before restoring' })).toBeVisible();
});

test('saves, applies and exports a custom template', async ({ page }) => {
  await createExample(page);
  const size = page.getByLabel('Text size').last();
  await size.fill('12');
  await size.press('Enter');
  await page.getByRole('tab', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Save current design' }).click();
  await page.getByLabel('Template name').fill('Large print');
  await page.getByRole('button', { name: 'Save template' }).click();
  await page.getByRole('button', { name: /^Developer/ }).click();
  await page.getByRole('button', { name: /^Large print/ }).click();
  await page.getByRole('tab', { name: 'Design' }).click();
  await expect(page.getByLabel('Text size').last()).toHaveValue('12');
  await page.getByRole('tab', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Actions for Large print' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Export' }).click();
  expect((await download).suggestedFilename()).toBe('Large print.template.json');
});

test('selecting on the page opens the matching entry', async ({ page }) => {
  await createExample(page);
  await sheets(page).first().getByText('Northgate Analytics').click();
  await expect(page.getByLabel('Job title')).toHaveValue('Software Engineer');
  await expect(page.locator('.sel-box')).toHaveCount(1);
});

test('imports a file from the original application and recovers from damaged ones', async ({ page }) => {
  await page.goto('./');
  await importFile(page, json('{ "personal": '));
  await expect(page.getByText('This file is not valid JSON')).toBeVisible();
  await expect(page.getByText('No resumes yet')).toBeVisible();

  const legacy = JSON.parse(readFileSync('tests/fixtures/legacy-v5.json', 'utf8')) as {
    design: object;
    personal: object;
  };
  const attack = '"><img src=x onerror="window.__pwned=1">';
  await importFile(
    page,
    json({
      ...legacy,
      personal: { ...legacy.personal, name: `Old File ${attack}` },
      design: { ...legacy.design, showPhoto: true, photo: attack },
    }),
  );
  const add = page.getByRole('button', { name: 'Add resume' });
  await expect(add.or(sheets(page).first())).toBeVisible();
  if (await add.isVisible()) await add.click();
  await expect(sheets(page).first()).toContainText('Old File');
  await expect(sheets(page).first()).toContainText('Technical skills', { ignoreCase: true });
  expect(await page.evaluate(() => '__pwned' in window)).toBe(false);
});

test('imports free text as a draft that is reviewed first', async ({ page }) => {
  await page.goto('./');
  const text =
    'Ada Example\nada@example.org\n\nExperience\nAnalyst, Foundry Ltd\nJan 2020 - Present\n- Wrote reports\n\nSkills\nSQL, Excel\n';
  await importFile(page, { name: 'cv.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  const dialog = page.getByRole('dialog', { name: 'Review imported draft' });
  await expect(dialog).toContainText('Ada Example');
  await dialog.getByLabel('Include Skills').uncheck();
  await dialog.getByRole('button', { name: 'Add resume' }).click();
  await expect(sheets(page).first()).toContainText('Foundry Ltd');
  await expect(sheets(page).first()).not.toContainText('Excel');
});

test('compares with a job description and checks the PDF text', async ({ page }) => {
  await createExample(page);
  await page.getByRole('tab', { name: 'Review' }).click();
  await page.locator('summary', { hasText: 'Compare with a job' }).click();
  await page
    .getByLabel('Job description')
    .fill('We need PostgreSQL and Kubernetes. Kubernetes experience with PostgreSQL clusters is required.');
  await page.getByRole('button', { name: 'Compare' }).click();
  await expect(page.locator('.terms').nth(0)).toContainText('PostgreSQL');
  await expect(page.locator('.terms').nth(1)).toContainText('Kubernetes');
  await page.locator('summary', { hasText: 'Text in the PDF' }).click();
  await page.getByRole('button', { name: 'Read text from PDF' }).click();
  await expect(page.getByText('Every word is present in the PDF text.')).toBeVisible();
  await expect(page.locator('.extract')).toContainText('Maren Okafor');
});

test('works with the keyboard alone', async ({ page }) => {
  await createExample(page);
  await page.getByRole('button', { name: 'File', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'All resumes' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: /^Import/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'File', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Alt+2');
  await expect(page.getByRole('tablist', { name: 'Inspector' })).toHaveCount(0);
  await page.keyboard.press('Alt+2');
  await page.keyboard.press('Alt+3');
  await expect(page.getByRole('button', { name: 'Back to editing' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Back to editing' })).toHaveCount(0);
  await row(page, 'Experience').focus();
  await page.keyboard.press('Enter');
  await expect(row(page, 'Experience')).toHaveAttribute('aria-expanded', 'true');
});

test('backs up, deletes all local data and restores it', async ({ page }) => {
  await createExample(page);
  await saved(page);
  await page.getByRole('link', { name: 'All resumes' }).click();
  await page.getByRole('button', { name: /^Storage/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const path = await (await download).path();
  await page.getByRole('button', { name: 'Delete all local data' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('No resumes yet')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import' }).first().click();
  await (
    await chooser
  ).setFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: readFileSync(path),
  });
  await expect(page.locator('.sheet, .doc-card').first()).toBeVisible();
});
