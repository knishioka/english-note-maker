import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initLearningStudio } from '../src/learning/studio.js';
import { LIBRARY_KEY } from '../src/learning/lesson-library.js';
import { createLessonItem } from '../src/learning/exercises.js';
import { WORKSHEET_LOG_KEY } from '../src/learning/worksheet-log.js';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../index.html'), 'utf8');
const $ = (id) => document.getElementById(id);
const pool = Array.from({ length: 5 }, (_, i) => ({
  id: 'phrase-' + i,
  revision: 1,
  english: 'Have a good day!',
  japanese: 'よい一日を！',
  category: 'greetings',
  focusWords: ['good'],
  acceptedEnglish: ['Have a nice day!'],
}));
const settings = { category: 'greetings', age: '7-9', blankType: 'word', difficulty: 'easy' };
const items = pool.map((phrase) => createLessonItem(phrase, settings));

beforeEach(() => {
  document.body.innerHTML = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('learning studio interactions', () => {
  it.each(['/', '/?view=learn', '/?view=other'])('opens the worksheet at %s', (path) => {
    window.history.replaceState(null, '', path);
    initLearningStudio({
      getPhrasePool: () => pool,
      categoryNames: {},
      onWorksheetOpen: vi.fn(),
    });
    expect($('worksheetPanel').hidden).toBe(false);
    expect($('reviewPanel').hidden).toBe(true);
    expect(document.querySelector('[aria-current="page"]').dataset.viewLink).toBe('worksheet');
    expect(new URL(window.location.href).searchParams.get('view')).toBe('worksheet');
  });

  it('saves the displayed worksheet, restores its questions for printing and confirms deletion', () => {
    const print = vi.fn();
    initLearningStudio({
      getPhrasePool: () => pool,
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      getWorksheetItems: () => items,
      onPrintLesson: print,
    });
    expect($('printSavedLesson').disabled).toBe(true);
    $('saveLesson').click();
    expect($('savedLessonSelect').options.length).toBe(1);
    expect($('libraryNotice').textContent).toContain('保存しました');
    $('printSavedLesson').click();
    const [printed] = print.mock.calls[0];
    expect(printed.map((item) => item.phraseId)).toEqual(items.map((item) => item.phraseId));
    expect(printed.map((item) => item.exercise)).toEqual(items.map((item) => item.exercise));
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    $('removeLesson').click();
    expect($('savedLessonSelect').options.length).toBe(1);
    vi.mocked(window.confirm).mockReturnValue(true);
    $('removeLesson').click();
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_KEY)).sets).toEqual([]);
  });

  it('prints a previously saved v1 set with its original blanks without rewriting storage', () => {
    const { exercise, ...item } = items[0];
    const legacyItem = { ...item, blanks: [{ start: 0, end: 4 }] };
    const stored = JSON.stringify({
      version: 1,
      sets: [{ id: 'old', title: 'あいさつ', createdAt: 1, items: [legacyItem] }],
    });
    window.localStorage.setItem(LIBRARY_KEY, stored);
    const print = vi.fn();
    initLearningStudio({
      getPhrasePool: () => pool,
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      onPrintLesson: print,
    });
    $('printSavedLesson').click();
    const [printed] = print.mock.calls[0];
    expect(printed[0].exercise.blanks).toEqual(legacyItem.blanks);
    expect(printed[0].exercise.answers).toEqual(['Have']);
    expect(printed[0].exercise.answers).not.toEqual(exercise.answers);
    expect(window.localStorage.getItem(LIBRARY_KEY)).toBe(stored);
  });

  it('keeps old English history, excludes missing content and shows revision notices', () => {
    const record = {
      english: 'Earlier sentence.',
      category: 'greetings',
      age: '7-9',
      difficulty: 'easy',
      blankType: 'char',
      attempts: 3,
      streak: 0,
      updatedAt: 1,
      dueAt: 1,
    };
    window.localStorage.setItem(
      'english-note-maker.learning.v1',
      JSON.stringify({ version: 1, records: [record, { ...record, english: 'Unavailable.' }] })
    );
    const print = vi.fn();
    initLearningStudio({
      getPhrasePool: () => [{ ...pool[0], revision: 2, legacyEnglish: [record.english] }],
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      onPrintLesson: print,
    });
    document.querySelector('[data-view-link="review"]').click();
    expect($('reviewSummary').textContent).toContain('1問');
    expect($('reviewUnavailable').textContent).toContain('1件');
    $('printReview').click();
    expect(print).toHaveBeenCalledWith(
      [expect.objectContaining({ revised: true, blankType: 'char', english: pool[0].english })],
      '復習プリント'
    );
  });

  it('logs printed worksheets, records paper results into review and reprints or removes them', () => {
    const print = vi.fn();
    const historyChanged = vi.fn();
    const studio = initLearningStudio({
      getPhrasePool: () => pool,
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      onPrintLesson: print,
      onHistoryChange: historyChanged,
    });
    expect($('worksheetEmpty').hidden).toBe(false);
    expect(studio.getHistory().nextNumber).toBe(1);
    const sheet = studio.logWorksheet(items.slice(0, 3));
    expect(sheet.number).toBe(1);
    expect(studio.getHistory()).toMatchObject({ nextNumber: 2, sheets: [{ number: 1 }] });
    expect(JSON.parse(window.localStorage.getItem(WORKSHEET_LOG_KEY)).nextNumber).toBe(2);
    expect(studio.logWorksheet([])).toBeNull();
    document.querySelector('[data-view-link="review"]').click();
    expect($('worksheetEmpty').hidden).toBe(true);
    expect($('worksheetList').textContent).toContain('No.1 · あいさつ · 単語の穴埋め');
    expect($('worksheetList').textContent).toContain('答え合わせ待ち');
    expect($('printReview').disabled).toBe(true);
    $('worksheetList').querySelector('[data-action="grade"]').click();
    const form = $('worksheetList').querySelector('form');
    expect(form.querySelectorAll('.sheet-question').length).toBe(3);
    expect(form.querySelector('mark').textContent).toBe('good');
    form.querySelector('[data-action="all-correct"]').click();
    form.querySelectorAll('select')[1].value = 'wrong';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect($('worksheetNotice').textContent).toContain('No.1 の結果を記録しました');
    expect($('worksheetList').textContent).toContain('できた 2 / 3');
    expect($('worksheetList').querySelector('[data-action="grade"]')).toBeNull();
    expect(historyChanged).toHaveBeenCalled();
    expect($('reviewCount').textContent).toBe('1');
    expect($('learnedCount').textContent).toBe('2');
    expect($('attemptCount').textContent).toBe('3');
    expect($('printReview').disabled).toBe(false);
    $('printReview').click();
    expect(print).toHaveBeenCalledWith(
      [expect.objectContaining({ phraseId: 'phrase-1' })],
      '復習プリント'
    );
    document.querySelector('[data-view-link="review"]').click();
    $('worksheetList').querySelector('[data-action="reprint"]').click();
    expect(print).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ phraseId: 'phrase-0' })]),
      'No.1 をもう一度'
    );
    document.querySelector('[data-view-link="review"]').click();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    $('worksheetList').querySelector('[data-action="remove"]').click();
    expect($('worksheetEmpty').hidden).toBe(false);
    expect(studio.getHistory().sheets).toEqual([]);
    expect(studio.getHistory().records.length).toBe(3);
  });

  it('keeps logging worksheets in memory when the stored log cannot be read', () => {
    window.localStorage.setItem(WORKSHEET_LOG_KEY, '{"version":99}');
    const studio = initLearningStudio({
      getPhrasePool: () => pool,
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      onPrintLesson: vi.fn(),
    });
    expect($('worksheetNotice').textContent).toContain('読み込めませんでした');
    const settings = { category: 'greetings', age: '7-9', blankType: 'char', difficulty: 'hard' };
    studio.logWorksheet([createLessonItem(pool[0], settings)]);
    expect(studio.getHistory().sheets.length).toBe(1);
    expect(window.localStorage.getItem(WORKSHEET_LOG_KEY)).toBe('{"version":99}');
  });

  it('handles empty pools and preserves unreadable storage rather than overwriting it', () => {
    window.localStorage.setItem(LIBRARY_KEY, '{"version":99}');
    window.localStorage.setItem('english-note-maker.learning.v1', '{"version":99}');
    let current = [];
    const studio = initLearningStudio({
      getPhrasePool: () => pool,
      getWorksheetItems: () => current,
      categoryNames: { greetings: 'あいさつ' },
      onWorksheetOpen: vi.fn(),
      onPrintLesson: vi.fn(),
    });
    $('saveLesson').click();
    expect($('libraryNotice').textContent).toContain('問題がありません');
    current = items;
    $('saveLesson').click();
    expect($('libraryNotice').textContent).toContain('上書きせず');
    studio.logWorksheet(items);
    document.querySelector('[data-view-link="review"]').click();
    $('worksheetList').querySelector('[data-action="grade"]').click();
    $('worksheetList')
      .querySelector('form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    expect($('storageNotice').textContent).toContain('保存・読み込みできません');
    expect(window.localStorage.getItem(LIBRARY_KEY)).toBe('{"version":99}');
    expect(window.localStorage.getItem('english-note-maker.learning.v1')).toBe('{"version":99}');
  });
});
