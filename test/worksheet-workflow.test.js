import { describe, expect, it } from 'vitest';
import { loadPracticeData } from '../src/data/phrase-collections.js';
import { WORD_LISTS } from '../src/data/word-lists.js';
import { EXAMPLE_SENTENCES_BY_AGE } from '../src/data/example-sentences.js';
import {
  createLessonItem,
  restoreItem,
  snapshotItem,
  gradeAnswers,
  refreshItem,
} from '../src/learning/exercises.js';
import { grammar, reviewedParts, questionPrompt } from '../src/learning/formats.js';
import { recordAttempt } from '../src/learning/progress.js';
import { buildHistory, classifyPhrase } from '../src/learning/scheduler.js';
import { pickQuestions } from '../src/learning/question-editor.js';
import {
  createSet,
  importSet,
  exportSet,
  MAX_IMPORT_BYTES,
} from '../src/learning/lesson-library.js';
import {
  createWorksheet,
  recordResults,
  validWorksheet,
  questionLabel,
  summarizeWorksheet,
} from '../src/learning/worksheet-log.js';

const modules = import.meta.glob('../src/data/collections/{words,sentences,phrases}/*.json', {
  eager: true,
});
const settings = { age: '7-9', blankType: 'word', difficulty: 'normal' };
const paper = { lineHeight: 12, lineColor: 'blue', showHeader: true, inline: false };
const phrase = {
  id: 'old',
  category: 'school',
  english: 'I go to school every day.',
  japanese: 'わたしは毎日学校に行きます。',
};
const item = createLessonItem(phrase, settings);
const make = (format, source = phrase) => createLessonItem(source, { ...settings, format });

describe('worksheet sources and print formats', () => {
  it('uses unique IDs and matching manifest counts for all three collections', () => {
    const ids = new Set();
    for (const type of ['words', 'sentences', 'phrases']) {
      const prefix = '../src/data/collections/' + type + '/';
      const manifest = modules[prefix + '_manifest.json'].default;
      let count = 0;
      for (const entry of manifest.files) {
        const { metadata, items } = modules[prefix + entry.name + '.json'].default;
        expect(items).toHaveLength(entry.itemCount);
        expect(metadata.totalCount).toBe(items.length);
        for (const value of items) {
          expect(value.id).toBeTruthy();
          expect(ids.has(value.id), value.id).toBe(false);
          ids.add(value.id);
        }
        count += items.length;
      }
      expect(count).toBe(manifest.totalItems);
    }
  });
  it('preserves translations, categories, syllables and levels of legacy words and examples', async () => {
    const { words, sentences } = await loadPracticeData();
    for (const [category, group] of Object.entries(WORD_LISTS)) {
      for (const [age, list] of Object.entries(group)) {
        for (const word of list)
          expect(words[category][age]).toContainEqual(expect.objectContaining(word));
      }
    }
    for (const [age, list] of Object.entries(EXAMPLE_SENTENCES_BY_AGE)) {
      for (const sentence of list)
        expect(sentences[age]).toContainEqual(expect.objectContaining(sentence));
    }
    for (const sentence of Object.values(sentences).flat()) {
      expect(reviewedParts(sentence.english).join(' ')).toBe(sentence.english.slice(0, -1));
      const ordered = make('order', sentence);
      expect(ordered.parts.join(' ')).not.toBe(sentence.english.slice(0, -1));
      expect(restoreItem(snapshotItem(ordered)).parts).toEqual(ordered.parts);
      expect(refreshItem(ordered, () => [sentence]).parts).toEqual(ordered.parts);
    }
  });
  it('round-trips each prompt, paper settings and answer, excluding personal data and markup', () => {
    const items = [
      item,
      make('writing'),
      make('order'),
      make('spelling', { ...phrase, english: 'Friday' }),
      ...grammar.map((source) => make('grammar', source)),
    ];
    const set = createSet(items, '例文', 1234, { ...paper, name: 'PRIVATE' });
    const text = exportSet({
      ...set,
      records: ['PRIVATE'],
      positions: [123],
      results: ['wrong'],
      paper: { ...paper, date: 'PRIVATE' },
    });
    expect(text).not.toMatch(/PRIVATE|results|positions|records|display/);
    const result = importSet(text);
    expect(result.paper).toEqual(paper);
    result.items.forEach((snapshot, i) => {
      const restored = restoreItem(snapshot);
      expect(questionPrompt(restored)).toBe(questionPrompt(items[i]));
      expect(gradeAnswers(restored, items[i].exercise.answers)).toBe(true);
    });
    expect(restoreItem({ ...result.items[2], parts: ['extra'] })).toBeNull();
    expect(restoreItem({ ...result.items[1], format: 'unknown' })).toBeNull();
    expect(restoreItem({ ...result.items.at(-1), prompt: null })).toBeNull();
  });
  it('keeps review attempts and priorities separate for each exercise format', () => {
    const records = recordAttempt(
      recordAttempt([], make('order'), false, 10),
      make('writing'),
      true,
      11
    );
    expect(records).toHaveLength(2);
    const history = buildHistory(records);
    expect(classifyPhrase(phrase, 'order', history, 20)).toBe('due');
    expect(classifyPhrase(phrase, 'writing', history, 20)).toBe('seen');
    expect(classifyPhrase(phrase, 'word', history, 20)).toBe('fresh');
  });
  it('keeps locked questions, omits duplicates by default and repeats only when requested', () => {
    const pool = [...grammar];
    const current = [grammar[0], { ...grammar[2], locked: true }];
    const selected = pickQuestions(current, pool, 10, false, (x) => x);
    expect(selected[1]).toBe(current[1]);
    expect(new Set(selected.map((x) => x.id)).size).toBe(pool.length);
    expect(selected).toHaveLength(pool.length);
    expect(pickQuestions(current, pool, 10, true, (x) => x)).toHaveLength(10);
    expect(() => pickQuestions(current, pool, 0, true, (x) => x)).toThrow();
  });
  it('retains printed positions for repeated questions and never guesses legacy pages', () => {
    const items = [item, item, item, item];
    const positions = [
      { page: 1, number: 1 },
      { page: 1, number: 2 },
      { page: 2, number: 1 },
      { page: 2, number: 2 },
    ];
    const sheet = createWorksheet(items, 1, '例', 100, { positions, paper });
    expect(validWorksheet(sheet)).toBe(true);
    expect(validWorksheet({ ...sheet, positions: [...positions.slice(0, 3), positions[0]] })).toBe(
      false
    );
    expect(questionLabel(sheet.positions[2], 2)).toBe('2枚目 Q1');
    expect(questionLabel(undefined, 2)).toBe('Q3');
    const graded = recordResults(sheet, ['skipped', 'hint', 'wrong', 'correct'], 200);
    expect(validWorksheet(graded)).toBe(true);
    expect(summarizeWorksheet(graded)).toMatchObject({ correct: 1, wrong: 1 });
    expect(() => recordResults(sheet, ['wrong'])).toThrow();
  });
  it('accepts 200 questions and 250000 UTF-8 bytes, rejects overflow on both sides', () => {
    const items = Array(200).fill(item);
    expect(validWorksheet(createWorksheet(items, 1))).toBe(true);
    expect(validWorksheet(createWorksheet([...items, item], 1))).toBe(false);
    const text = exportSet(createSet(items, '限度'));
    const limit =
      text + ' '.repeat(MAX_IMPORT_BYTES - new globalThis.TextEncoder().encode(text).length);
    expect(importSet(limit).items).toHaveLength(200);
    expect(() => importSet(limit + ' ')).toThrow();
    expect(() =>
      exportSet(createSet(Array(200).fill({ ...item, situation: 'あ'.repeat(500) }), '大きい'))
    ).toThrow(/250KB/);
  });
});
