import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';

const logKey = 'english-note-maker.worksheets.v1';
const libraryKey = 'english-note-maker.lessons.v1';
const progressKey = 'english-note-maker.learning.v1';
const stored = (page, key = logKey) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key)), key);
const weather = '/?practiceMode=cloze&ageGroup=7-9&clozeCategory=weather';
const questions = (page) =>
  page
    .locator('#notePreview .cloze-english')
    .evaluateAll((rows) => rows.map((row) => row.innerHTML));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.printCalls = (window.printCalls || 0) + 1;
    };
  });
});

test('changing print settings never shuffles a two-page phrase worksheet', async ({ page }) => {
  await page.goto('/?practiceMode=phrase&pageCount=2&lineHeight=12');
  const rows = page.locator('#notePreview .phrase-english');
  await expect(rows.first()).toBeVisible();
  const start = await rows.allTextContents();
  expect(start.length).toBeGreaterThan(2);
  await page.selectOption('#lineColor', 'blue');
  expect(await rows.allTextContents()).toEqual(start);
  await page.selectOption('#lineHeight', '8');
  await page.check('#showHeader');
  await page.setViewportSize({ width: 390, height: 844 });
  const next = await rows.allTextContents();
  expect(next.slice(0, start.length)).toEqual(start.slice(0, next.length));
  await page.uncheck('#showHeader');
  await page.selectOption('#lineHeight', '12');
  expect(await rows.allTextContents()).toEqual(start);
});

test('page-local labels, untouched questions, hints and answer-only reprints use the paper snapshot', async ({
  page,
}) => {
  await page.goto(weather + '&pageCount=2');
  await page.click('#printBtn');
  const sheet = (await stored(page)).sheets[0];
  const start = sheet.positions.findIndex((position) => position.page === 2);
  expect(start).toBeGreaterThan(1);
  const second = sheet.items[start];
  await page.click('[data-view-link="review"]');
  await page.click('[data-action="grade"]');
  const row = page.locator('.sheet-question').nth(start);
  await expect(row.locator('.sheet-q')).toHaveText('2枚目 Q1');
  await expect(row.locator('.sheet-english')).toHaveText(second.english);
  await page.click('.sheet-grade [type="submit"]');
  await expect(page.locator('.sheet-grade')).toContainText('結果を選んでください');
  await row.locator('select').selectOption('wrong');
  await page
    .locator('.sheet-question select')
    .nth(start + 1)
    .selectOption('hint');
  await page.click('.sheet-grade [type="submit"]');
  await expect(page.locator('#attemptCount')).toHaveText('2');
  await expect(page.locator('#learnedCount')).toHaveText('0');
  expect((await stored(page, progressKey)).records.map((record) => record.snapshot)).toEqual(
    sheet.items.slice(start, start + 2)
  );
  await page.click('[data-action="answers"]');
  await expect(page.locator('#notePreview .cloze-item')).toHaveCount(0);
  const key = page.locator('.answer-row').nth(start);
  await expect(key.locator('.answer-position')).toHaveText('2枚目 Q1');
  await expect(key.locator('.answer-english')).toHaveText(second.english);
  await page.click('#printBtn');
  expect((await stored(page)).sheets).toHaveLength(1);
  await page.click('[data-view-link="review"]');
  await page.click('[data-action="retry"]');
  await expect(page.locator('#notePreview .cloze-item')).toHaveCount(2);
  await page.click('#printBtn');
  expect((await stored(page)).sheets[1].items).toEqual(sheet.items.slice(start, start + 2));
});

test('select ten, change one, keep the blanks and output the three versions in order', async ({
  page,
  browserName,
}) => {
  await page.goto(weather);
  await page.click('#editQuestions');
  await page.fill('#editorSearch', 'rain');
  await expect(page.locator('#candidateCount')).toContainText('足りません');
  await page.click('#clearFilters');
  await page.click('#chooseQuestions');
  const before = await questions(page);
  expect(before).toHaveLength(10);
  await page.locator('#questionList [data-action="lock"]').first().click();
  await expect(page.locator('#questionList [data-action="swap"]').first()).toBeDisabled();
  await page.locator('#questionList [data-action="swap"]').nth(3).click();
  const edited = await questions(page);
  expect(
    edited.map((text, i) => (text !== before[i] ? i : null)).filter((i) => i !== null)
  ).toEqual([3]);
  await page.click('.lesson-library summary');
  await page.fill('#lessonTitle', '学校の10問');
  await page.selectOption('#lineHeight', '12');
  await page.check('#showHeader');
  await page.click('#saveLesson');
  const set = (await stored(page, libraryKey)).sets[0];
  expect(set.title).toBe('学校の10問');
  await page.goto(weather);
  await page.click('.lesson-library summary');
  await page.click('#printSavedLesson');
  expect(await questions(page)).toEqual(edited);
  await expect(page.locator('#lineHeight')).toHaveValue('12');
  await expect(page.locator('#showHeader')).toBeChecked();
  await page.check('#fitOne');
  await expect(page.locator('#notePreview .note-page')).toHaveCount(1);
  await expect(page.locator('#outputSummary')).toContainText('残り');
  await page.uncheck('#fitOne');
  await page.selectOption('#worksheetOutput', 'bundle');
  await page.selectOption('#hintLevel', 'model');
  expect(await questions(page)).toEqual([...edited, ...edited]);
  const numbers = edited.map((_, i) => 'Q' + (i + 1));
  await expect(page.locator('#notePreview .cloze-number')).toHaveText([...numbers, ...numbers]);
  await expect(page.locator('#notePreview .answer-english')).toHaveText(
    set.items.map((item) => item.english)
  );
  await expect(page.locator('.variant-label').first()).toHaveText('練習');
  await expect(page.locator('.variant-label').last()).toHaveText('テスト');
  const count = await page.locator('.fold-hints').count();
  expect(count).toBeGreaterThan(1);
  if (browserName === 'chromium') await checkPdf(page, count * 2 + 1, 'Q10');
  await page.click('#printBtn');
  expect((await stored(page)).sheets[0].items).toEqual(set.items);
  await page.selectOption('#worksheetOutput', 'answers');
  await page.click('#printBtn');
  expect((await stored(page)).sheets).toHaveLength(1);
});

test('201 questions are visible but unnumbered, can be split without loss, and 200 can be reprinted', async ({
  page,
}) => {
  await page.goto('/?practiceMode=cloze&ageGroup=7-9&clozeCategory=all&pageCount=28');
  await expect(page.locator('#outputSummary')).toContainText('200問を超える');
  await expect(page.locator('.cloze-sheet-number')).toHaveCount(0);
  await page.click('#printBtn');
  expect(await stored(page)).toBeNull();
  await page.click('#editQuestions');
  await page.fill('#editorCount', '200');
  await page.click('#chooseQuestions');
  await expect(page.locator('#notePreview .cloze-item')).toHaveCount(200);
  await page.click('#addQuestion');
  const before = await questions(page);
  expect(before).toHaveLength(201);
  await expect(page.locator('.cloze-sheet-number')).toHaveCount(0);
  await page.click('#splitLesson');
  const { sets } = await stored(page, libraryKey);
  expect(sets.map((set) => set.items.length)).toEqual([200, 1]);
  await page.click('#printSavedLesson');
  expect(await questions(page)).toEqual(before.slice(0, 200));
  await page.click('#printBtn');
  expect((await stored(page)).sheets[0].items).toEqual(sets[0].items);
  await page.click('[data-view-link="review"]');
  await page.click('[data-action="reprint"]');
  expect(await questions(page)).toEqual(before.slice(0, 200));
});

test('new question types preserve prompts through editing, saving and reloading', async ({
  page,
}) => {
  await page.goto('/?practiceMode=cloze&questionFormat=spelling&testTheme=calendar');
  await expect(page.locator('#testTheme')).toHaveValue('calendar');
  await page.click('#editQuestions');
  await expect(page.locator('#candidateCount')).toContainText('候補 5問');
  await page.click('#repeatQuestions');
  await expect(page.locator('.cloze-item')).toHaveCount(10);
  await page.click('#releaseWorksheet');
  await page.click('.lesson-library summary');
  const originals = [];
  for (const format of ['spelling', 'order', 'writing', 'grammar']) {
    await page.selectOption('#questionFormat', format);
    const text = await questions(page);
    expect(text.length).toBeGreaterThan(1);
    originals.push(text);
    await page.click('#saveLesson');
  }
  const sets = (await stored(page, libraryKey)).sets;
  await page.reload();
  await page.click('.lesson-library summary');
  for (const [index, set] of sets.entries()) {
    await page.selectOption('#savedLessonSelect', set.id);
    await page.click('#printSavedLesson');
    expect(await questions(page)).toEqual(originals[index]);
    await page.selectOption('#worksheetOutput', 'both');
    await expect(page.locator('.answer-english')).toHaveText(set.items.map((item) => item.english));
  }
});

async function checkPdf(page, expectedPages, lastQuestion) {
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const pages = page.locator('#notePreview .note-page');
  await expect(pages).toHaveCount(expectedPages);
  await expect(page.locator('.controls')).toBeHidden();
  await expect(page.locator('#printWarning')).toBeHidden();
  const sizes = await pages.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        height: element.offsetHeight,
        width: element.scrollWidth,
        margins: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(
          parseFloat
        ),
        content: element.childElementCount,
      };
    })
  );
  for (const size of sizes) {
    expect(size.width).toBeLessThanOrEqual(795);
    expect(size.height).toBeLessThanOrEqual(1124);
    for (const pad of size.margins) expect(pad).toBeCloseTo((10 * 96) / 25.4, 1);
    expect(size.content).toBeGreaterThan(0);
  }
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const boxes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  expect(boxes).toHaveLength(expectedPages);
  for (const [, width, height] of boxes) {
    expect(Math.abs((Number(width) * 25.4) / 72 - 210)).toBeLessThan(0.5);
    expect(Math.abs((Number(height) * 25.4) / 72 - 297)).toBeLessThan(0.5);
  }
  const extracted = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
  if (extracted.error?.code !== 'ENOENT') {
    expect(extracted.status).toBe(0);
    expect(extracted.stdout).not.toMatch(/プリント作成|プリントの設定|印刷プレビュー/);
    if (lastQuestion) expect(extracted.stdout).toContain(lastQuestion);
  }
  await page.emulateMedia({ media: 'screen' });
}

test('A4 PDF dimensions and page counts across the eight original modes', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Chromium PDF');
  await page.goto('/');
  await page.waitForSelector('.note-page');
  for (const [index, mode] of [
    'phrase',
    'normal',
    'sentence',
    'word',
    'phonics',
    'cloze',
    'sightWords',
    'alphabet',
  ].entries()) {
    await page.selectOption('#practiceMode', mode);
    await page.selectOption('#lineHeight', ['12', '8', '10'][index % 3]);
    await page.setChecked('#showHeader', index % 2 === 0);
    if (mode !== 'alphabet') await page.fill('#pageCount', '2');
    const count = Number(await page.locator('#previewPageCount').textContent());
    expect(count).toBeGreaterThanOrEqual(2);
    await checkPdf(page, count);
  }
});

test('after-school activity cards and a weekly pack can be printed together or by day', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Chromium PDF');
  await page.goto('/?practiceMode=activities&lineHeight=12&showHeader=true');
  await expect(page.locator('.activity .card')).toHaveCount(2);
  await checkPdf(page, 3, 'Friday');
  await page.selectOption('#activityPack', 'week');
  const friday = await page.locator('.activity.friday').innerText();
  await checkPdf(page, 4, 'Saturday');
  await page.selectOption('#activityPack', 'friday');
  expect(await page.locator('.activity.friday').innerText()).toBe(friday);
  await checkPdf(page, 1, 'Sora');
});

test('history keeps old solutions while a revised set is copied independently', async ({
  page,
}) => {
  await page.goto(weather);
  await page.click('.lesson-library summary');
  await page.click('#saveLesson');
  await page.click('#printBtn');
  const previous = (await stored(page)).sheets[0].items[0];
  await page.evaluate(
    ([log, library]) => {
      for (const key of [log, library]) {
        const state = JSON.parse(window.localStorage.getItem(key));
        const item = (state.sheets || state.sets)[0].items[0];
        item.english = 'It was raining yesterday.';
        item.japanese = 'きのうは雨がふっていました。';
        item.blanks = [{ start: 7, end: 14 }];
        window.localStorage.setItem(key, JSON.stringify(state));
      }
    },
    [logKey, libraryKey]
  );
  await page.reload();
  await page.click('[data-view-link="review"]');
  await page.click('[data-action="answers"]');
  await expect(page.locator('.answer-english').first()).toHaveText('It was raining yesterday.');
  await expect(page.locator('.answer-english strong').first()).toHaveText('raining');
  await page.click('.lesson-library summary');
  await page.click('#printSavedLesson');
  await expect(page.locator('#libraryNotice')).toContainText('改訂');
  await page.click('#updateLesson');
  const sets = (await stored(page, libraryKey)).sets;
  expect(sets).toHaveLength(2);
  expect(sets[0].items[0].english).toBe('It was raining yesterday.');
  expect(sets[1].items[0].english).toBe(previous.english);
  expect((await stored(page)).sheets[0].items[0].english).toBe('It was raining yesterday.');
});

test('short and long prompts reflow without dropping an item or a separate answer', async ({
  page,
  browserName,
}) => {
  await page.goto(weather);
  await page.click('.lesson-library summary');
  await page.click('#saveLesson');
  const set = (await stored(page, libraryKey)).sets[0];
  const long = {
    ...set.items[0],
    english: 'After school, ' + 'we read books and play tennis. '.repeat(14),
    japanese: '放課後の予定を読みましょう。'.repeat(9),
    blanks: [{ start: 0, end: 5 }],
  };
  const lesson = { ...set, items: [...set.items.slice(0, 3), long, ...set.items.slice(3), long] };
  await page.locator('#importLesson').setInputFiles({
    name: 'long.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'english-note-maker.lesson', version: 1, lesson })
    ),
  });
  await page.click('#printSavedLesson');
  await page.selectOption('#lineHeight', '12');
  await page.selectOption('#worksheetOutput', 'both');
  await expect(page.locator('.cloze-number')).toHaveCount(lesson.items.length);
  await expect(page.locator('.answer-english')).toHaveText(lesson.items.map((x) => x.english));
  const pages = await page.locator('#notePreview .note-page').count();
  expect(pages).toBeGreaterThan(2);
  if (browserName === 'chromium') await checkPdf(page, pages, 'Q' + lesson.items.length);
});

test('one range can be practiced in different formats, keeping its wording and paper options', async ({
  page,
}) => {
  await page.goto('/?practiceMode=cloze&questionFormat=order');
  await page.click('#editQuestions');
  await page.click('#chooseQuestions');
  const japanese = await page.locator('.cloze-japanese').allTextContents();
  const order = await questions(page);
  await page.click('#changeFormat [data-format="writing"]');
  await page.click('#changeFormat [data-format="order"]');
  expect(await questions(page)).toEqual(order);
  await page.click('#changeFormat [data-format="writing"]');
  expect(await page.locator('.cloze-japanese').allTextContents()).toEqual(japanese);
  await page.selectOption('#worksheetOutput', 'practice');
  await page.selectOption('#hintLevel', 'model');
  await page.click('#printBtn');
  await page.click('[data-view-link="review"]');
  await page.click('[data-action="reprint"]');
  await expect(page.locator('#worksheetOutput')).toHaveValue('practice');
  await expect(page.locator('#hintLevel')).toHaveValue('model');
  const first = (await stored(page)).sheets[0].items[0];
  expect(first.format).toBe('writing');
  await expect(page.locator('.fold-hints').first()).toContainText(first.english);
});

test('a separate writing sheet reserves two four-line groups per question and contains no solutions', async ({
  page,
  browserName,
}) => {
  await page.goto(weather + '&pageCount=2&lineHeight=12&showHeader=true');
  await expect(page.locator('#notePreview .cloze-practice')).toHaveCount(2);
  const original = await questions(page);
  await page.check('#separateWriting');
  await page.selectOption('#worksheetOutput', 'both');
  expect(await questions(page)).toEqual(original);
  await expect(page.locator('.cloze-item .baseline-group')).toHaveCount(0);
  await expect(page.locator('.writing-page .baseline-group')).toHaveCount(original.length * 2);
  await expect(page.locator('.writing-page .answer-english')).toHaveCount(0);
  const labels = await page.locator('.answer-position').allTextContents();
  expect(await page.locator('.writing-position').allTextContents()).toEqual(labels);
  if (browserName === 'chromium')
    await checkPdf(
      page,
      Number(await page.locator('#previewPageCount').innerText()),
      'Q' + original.length
    );
  await page.click('#printBtn');
  expect((await stored(page)).sheets[0].items).toHaveLength(original.length);
});

test('8mm lines pass the pre-print check while undersized lines still fail', async ({ page }) => {
  await page.goto(weather + '&lineHeight=8');
  await page.waitForSelector('.baseline-group');
  const inspect = () =>
    page.evaluate(() =>
      new window.LayoutValidator().generateReport().errors.map((error) => error.rule)
    );
  expect(await inspect()).toEqual([]);
  await page.click('#printBtn');
  expect(await page.evaluate(() => window.printCalls)).toBe(1);
  await page.addStyleTag({ content: '.baseline-group { height: 7.8mm !important; }' });
  expect(await inspect()).toContain('lineHeight');
});
