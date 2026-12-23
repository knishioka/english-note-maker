import { FORMATS, scramble, reviewedParts } from './formats.js';
import { generateClozeText, renderClozeText, validBlanks } from './cloze.js';

export const AGES = ['4-6', '7-9', '10-12'];
export const DIFFICULTIES = ['easy', 'normal', 'hard'];
export const BLANK_TYPES = ['word', 'char'];

export function normalizeAnswer(value) {
  return String(value)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ');
}

export function phraseIdOf(phrase) {
  return phrase.id || phrase.phraseId || 'legacy:' + phrase.english;
}

// `exercise` lets a caller keep blanks that were already rendered (for example
// the worksheet that was just printed) instead of drawing new ones.
export function createLessonItem(phrase, settings, exercise) {
  const format = settings.format === 'cloze' ? undefined : settings.format;
  const extras = {};
  if (format === 'order') {
    extras.parts =
      settings.english === phrase.english && settings.parts
        ? [...settings.parts]
        : scramble(phrase.english);
  }
  return {
    ...(format ? { format } : {}),
    ...extras,
    ...(format === 'grammar' ? { prompt: phrase.prompt } : {}),
    phraseId: phraseIdOf(phrase),
    revision: phrase.revision || 1,
    english: phrase.english,
    japanese: phrase.japanese || '',
    situation: phrase.situation || '',
    category: phrase.category || settings.category,
    age: settings.age,
    blankType: settings.blankType,
    difficulty: settings.difficulty,
    focusWords: phrase.focusWords || [],
    acceptedEnglish: phrase.acceptedEnglish || [],
    exercise:
      exercise ||
      (format
        ? fullAnswer(phrase.english)
        : generateClozeText(phrase.english, settings.blankType, settings.difficulty, phrase)),
  };
}

export function changeFormat(item, format) {
  if (format === 'same' || format === (item.format || 'cloze')) return item;
  const next = format === 'writing' && item.phraseId.startsWith('word-') ? 'spelling' : format;
  const converted = createLessonItem(item, { ...item, format: next, blankType: 'word' });
  if (item.locked) converted.locked = true;
  return converted;
}

function fullAnswer(english) {
  return { display: '', answers: [english], blanks: [] };
}

const shortText = (value, max = 500) => typeof value === 'string' && value.length <= max;
const textList = (value) =>
  Array.isArray(value) && value.length <= 40 && value.every((v) => shortText(v));

export function snapshotItem(item) {
  return {
    ...(item.format ? { format: item.format } : {}),
    ...(item.format === 'order' ? { parts: [...item.parts] } : {}),
    ...(item.format === 'grammar' ? { prompt: item.prompt } : {}),
    phraseId: item.phraseId,
    revision: item.revision,
    english: item.english,
    japanese: item.japanese,
    situation: item.situation,
    category: item.category,
    age: item.age,
    blankType: item.blankType,
    difficulty: item.difficulty,
    focusWords: [...item.focusWords],
    acceptedEnglish: [...item.acceptedEnglish],
    blanks: item.exercise.blanks.map(({ start, end }) => ({ start, end })),
  };
}

function validQuestion(item) {
  if (item.format === undefined) return validBlanks(item.english, item.blanks);
  if (
    typeof item.format !== 'string' ||
    !Object.hasOwn(FORMATS, item.format) ||
    item.format === 'cloze' ||
    !item.english.trim() ||
    !Array.isArray(item.blanks) ||
    item.blanks.length
  )
    return false;
  if (item.format === 'grammar') return shortText(item.prompt) && Boolean(item.prompt.trim());
  if (item.format === 'order') {
    if (!textList(item.parts) || item.parts.length < 2 || item.parts.some((part) => !part.trim()))
      return false;
    const words = (text) => JSON.stringify(text.split(/\s+/).sort());
    return words(item.parts.join(' ')) === words(item.english.replace(/[.?!]$/, ''));
  }
  return true;
}

export function restoreItem(value) {
  if (
    !value ||
    !shortText(value.phraseId) ||
    !value.phraseId ||
    !Number.isInteger(value.revision) ||
    value.revision < 1 ||
    !shortText(value.english) ||
    /[<>]/.test(value.english) ||
    !shortText(value.japanese) ||
    !shortText(value.situation) ||
    !shortText(value.category, 80) ||
    !AGES.includes(value.age) ||
    !BLANK_TYPES.includes(value.blankType) ||
    !DIFFICULTIES.includes(value.difficulty) ||
    !textList(value.focusWords) ||
    !textList(value.acceptedEnglish) ||
    !validQuestion(value)
  )
    return null;
  const exercise = value.format
    ? fullAnswer(value.english)
    : renderClozeText(value.english, value.blanks, value.blankType);
  return { ...snapshotItem({ ...value, exercise }), exercise };
}

export function findCurrentPhrase(item, getPhrasePool) {
  const pool = getPhrasePool(item.category, item.age, item.format);
  const byId = pool.find((p) => p.id === item.phraseId);
  if (byId) return byId;
  // Only v1 records lack a fixed ID. Never reconnect an unknown v2 ID by text.
  if (item.phraseId && !item.phraseId.startsWith('legacy:')) return null;
  return pool.find(
    (p) =>
      normalizeAnswer(p.english) === normalizeAnswer(item.english) ||
      p.legacyEnglish?.some((english) => normalizeAnswer(english) === normalizeAnswer(item.english))
  );
}

export function refreshItem(item, getPhrasePool) {
  const phrase = findCurrentPhrase(item, getPhrasePool);
  if (
    !phrase ||
    (item.format === 'order' && !reviewedParts(phrase.english)) ||
    (item.format === 'grammar' && !phrase.prompt)
  )
    return null;
  const current = createLessonItem(phrase, item);
  if (!item.format && item.exercise && item.english === phrase.english) {
    current.exercise = renderClozeText(phrase.english, item.exercise.blanks, item.blankType);
  }
  current.revised = Boolean(item.english !== phrase.english || item.revision !== current.revision);
  return current;
}

export function fillAnswers(item, answers) {
  let cursor = 0;
  let text = '';
  item.exercise.blanks.forEach(({ start, end }, index) => {
    text += item.english.slice(cursor, start) + answers[index];
    cursor = end;
  });
  return text + item.english.slice(cursor);
}

// Alternatives are whole, reviewed sentences: independent substitutions must
// not accidentally accept a combination that was never reviewed.
export function gradeAnswers(item, answers) {
  if (answers.length !== item.exercise.answers.length) return false;
  const completed = normalizeAnswer(item.format ? answers[0] : fillAnswers(item, answers));
  return [item.english, ...item.acceptedEnglish].some(
    (sentence) => normalizeAnswer(sentence) === completed
  );
}

export function learningFocus(item) {
  return item.focusWords.length
    ? '練習する表現：' + item.focusWords.join(' / ')
    : item.blankType === 'char'
      ? '練習のねらい：ことばのつづり'
      : '練習のねらい：場面に合う英語の表現';
}
