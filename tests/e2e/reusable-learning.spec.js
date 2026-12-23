import { test, expect } from '@playwright/test';

async function openLibrary(page) {
  await page.locator('.lesson-library summary').click();
  await expect(page.locator('#importLesson')).toBeVisible();
}

async function printedQuestions(page) {
  return page.locator('#notePreview .cloze-english').evaluateAll((elements) =>
    elements.map((element) => {
      const copy = element.cloneNode(true);
      for (const blank of copy.querySelectorAll('.cloze-blank'))
        blank.replaceWith('[' + blank.querySelectorAll('.cloze-box').length + ']');
      return copy.textContent;
    })
  );
}

test('a saved set survives reload, repeats exact blanks, exports/imports and prints all questions', async ({
  page,
}) => {
  await page.goto('/?practiceMode=cloze&clozeBlankType=char&pageCount=2');
  await openLibrary(page);
  const before = await printedQuestions(page);
  expect(before.length).toBeGreaterThan(5);
  await page.locator('#saveLesson').click();
  await expect(page.locator('#libraryNotice')).toContainText('保存しました');
  const saved = await page.evaluate(
    () => JSON.parse(window.localStorage.getItem('english-note-maker.lessons.v1')).sets[0]
  );
  expect(saved.items).toHaveLength(before.length);
  await page.reload();
  await openLibrary(page);
  await expect(page.locator('#savedLessonSelect option')).toHaveCount(1);
  await page.locator('#printSavedLesson').click();
  await expect(page.locator('#fixedWorksheetNotice')).toBeVisible();
  expect(await printedQuestions(page)).toEqual(before);
  await page.locator('#lineHeight').selectOption('12');
  await page.locator('#showClozeAnswers').check();
  expect(await printedQuestions(page)).toEqual(before);
  const numbers = before.map((_, i) => 'Q' + (i + 1));
  await expect(page.locator('#notePreview [data-testid="cloze-number"]')).toHaveText(numbers);
  await expect(page.locator('#notePreview [data-testid="cloze-answer-number"]')).toHaveText(
    numbers
  );
  await page.emulateMedia({ media: 'print' });
  expect(await printedQuestions(page)).toEqual(before);
  const sizes = await page
    .locator('#notePreview .note-page')
    .evaluateAll((pages) => pages.map((p) => ({ width: p.offsetWidth, height: p.offsetHeight })));
  for (const size of sizes) {
    expect(size.width).toBeLessThanOrEqual(795);
    expect(size.height).toBeLessThanOrEqual(1125);
  }
  await page.emulateMedia({ media: 'screen' });
  await page.locator('#releaseWorksheet').click();
  await expect(page.locator('#practiceMode')).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportLesson').click();
  const download = await downloadPromise;
  const exported = await download.createReadStream();
  const chunks = [];
  for await (const chunk of exported) chunks.push(chunk);
  const content = Buffer.concat(chunks);
  expect(JSON.parse(content.toString()).lesson.items).toEqual(saved.items);
  await page
    .locator('#importLesson')
    .setInputFiles({ name: 'lesson.json', mimeType: 'application/json', buffer: content });
  await expect(page.locator('#savedLessonSelect option')).toHaveCount(2);
  await page.locator('#printSavedLesson').click();
  expect(await printedQuestions(page)).toEqual(before);
});

test('legacy English corrections retain history and missing content does not inflate the review count', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'english-note-maker.learning.v1',
      JSON.stringify({
        version: 1,
        records: [
          {
            english: 'Please!',
            category: 'greetings',
            age: '4-6',
            blankType: 'word',
            difficulty: 'easy',
            attempts: 4,
            streak: 0,
            updatedAt: 1000,
            dueAt: 1000,
          },
          {
            english: 'Removed example.',
            category: 'greetings',
            age: '4-6',
            blankType: 'word',
            difficulty: 'easy',
            attempts: 2,
            streak: 0,
            updatedAt: 1000,
            dueAt: 1000,
          },
          {
            english: 'I have a sister.',
            category: 'self_introduction',
            age: '4-6',
            blankType: 'word',
            difficulty: 'easy',
            attempts: 3,
            streak: 0,
            updatedAt: 2000,
            dueAt: 2000,
          },
        ],
      })
    );
  });
  await page.goto('/?view=review');
  await expect(page.locator('#reviewCount')).toHaveText('2');
  await expect(page.locator('#attemptCount')).toHaveText('9');
  await expect(page.locator('#reviewUnavailable')).toContainText('1件');
  await page.locator('#printReview').click();
  await expect(page.locator('#notePreview .cloze-japanese')).toHaveCount(2);
  await expect(page.locator('#notePreview .cloze-japanese').first()).toHaveText('おねがい！');
  await expect(page.locator('#fixedWorksheetNotice')).toContainText('最新版');
  const records = await page.evaluate(
    () => JSON.parse(window.localStorage.getItem('english-note-maker.learning.v1')).records
  );
  expect(records.find((record) => record.category === 'self_introduction')).toMatchObject({
    english: 'I have an older sister.',
    attempts: 3,
  });
});

test('invalid files do not replace saved sets and the library fits on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?practiceMode=cloze');
  await openLibrary(page);
  await expect(page.locator('#importLesson')).toBeEnabled();
  await page.locator('#importLesson').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":99}'),
  });
  await expect(page.locator('#libraryNotice')).toContainText('対応していません');
  await expect(page.locator('#savedLessonSelect option')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
