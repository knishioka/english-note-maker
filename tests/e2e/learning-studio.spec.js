import { test, expect } from '@playwright/test';

test('opens directly on a printable A4 worksheet, including from old practice links', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#worksheetPanel')).toBeVisible();
  await expect(page.getByRole('button', { name: 'プリント作成' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(page.locator('#learnPanel, [data-view-link="learn"]')).toHaveCount(0);
  await expect(page.locator('#notePreview .note-page')).toHaveCount(1);
  await expect(page.locator('#printBtn')).toBeInViewport();
  await expect(page.locator('#previewBtn')).toBeInViewport();

  await page.goto('/?view=learn&practiceMode=word&wordCategory=food&pageCount=2');
  await expect(page).toHaveURL(/view=worksheet/);
  await expect(page.locator('#practiceMode')).toHaveValue('word');
  await expect(page.locator('#wordCategory')).toHaveValue('food');
  await expect(page.locator('#notePreview .note-page')).toHaveCount(2);
  await expect(page.locator('#previewPageCount')).toHaveText('2');
});

test('print preview shows every page, including after zoom, and prints only the worksheets', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.printed = document.querySelectorAll('#notePreview .note-page').length;
    };
  });
  await page.goto('/?practiceMode=phrase&pageCount=3&showHeader=true');
  await page.locator('#notePreview .note-header__input').first().fill('Ken');
  await page.locator('#previewBtn').click();
  await expect(page.locator('#a4Preview .note-header__input').first()).toHaveValue('Ken');
  const pages = page.locator('#a4Preview .note-page');
  await expect(pages).toHaveCount(3);
  await expect(pages.first().locator('.note-header')).toBeInViewport();
  await page.locator('#zoomInBtn').click();
  await pages.last().scrollIntoViewIfNeeded();
  await expect(pages.last()).toBeInViewport();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#printPreviewModal')).toBeHidden();
  await expect(page.locator('.controls')).toBeHidden();
  await expect(page.locator('.note-page:visible')).toHaveCount(3);
  await page.emulateMedia({ media: 'screen' });
  await page.locator('#printFromPreviewBtn').click();
  await expect(page.locator('#printPreviewModal')).toBeHidden();
  await expect(page.locator('#a4Preview .note-page')).toHaveCount(0);
  expect(await page.evaluate(() => window.printed)).toBe(3);
});

test('storage failure still allows printing and checking the worksheet in memory', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage disabled');
      },
    });
    window.print = () => {
      window.printed = true;
    };
  });
  await page.goto('/?practiceMode=cloze');
  await page.locator('#printBtn').click();
  expect(await page.evaluate(() => window.printed)).toBe(true);
  await page.getByRole('button', { name: '印刷履歴・復習' }).click();
  await expect(page.locator('#storageNotice')).toContainText('保存・読み込みできません');
  await expect(page.locator('#worksheetList')).toContainText('No.1');
  await page.locator('#worksheetList [data-action="grade"]').click();
  await expect(page.locator('.sheet-grade')).toBeVisible();
});

test('a failed content load explains recovery without offering a blank print', async ({ page }) => {
  await page.route('**/src/data/collections/words/animals.json*', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('教材を読み込めませんでした');
  await expect(page.locator('#printBtn')).toBeHidden();
});

test('mobile settings and print controls fit and the preview starts at the top of page one', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.locator('#practiceMode')).toBeInViewport();
  await expect(page.locator('#printBtn')).toBeInViewport();
  await page.locator('#pageCount').fill('3');
  await page.locator('#pageCount').blur();
  await expect(page.locator('#previewBtn')).toBeInViewport();
  await page.locator('#previewBtn').click();
  await expect(page.locator('#a4Preview .note-page')).toHaveCount(3);
  await expect(page.locator('#a4Preview .note-page').first()).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('#printFromPreviewBtn')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('answer key and print preview retain the generated blanks', async ({ page }) => {
  await page.goto('/?practiceMode=cloze&clozeCategory=greetings');
  const firstQuestion = page.locator('#notePreview .cloze-english').first();
  const before = await firstQuestion.innerHTML();
  await page.locator('#showClozeAnswers').check();
  await expect(firstQuestion).toHaveJSProperty('innerHTML', before);
  await page.locator('#previewBtn').click();
  await expect(page.locator('#printPreviewModal')).toBeVisible();
  await expect(page.locator('#a4Preview .cloze-english').first()).toHaveJSProperty(
    'innerHTML',
    before
  );
});
