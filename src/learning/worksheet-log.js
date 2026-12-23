import { restoreItem, snapshotItem } from './exercises.js';

// 共有セットと分けて、紙面の出題位置と答え合わせの結果を保存する。
export const WORKSHEET_LOG_KEY = 'english-note-maker.worksheets.v1';
export const MAX_WORKSHEETS = 40;
export const MAX_WORKSHEET_ITEMS = 200;
export const RESULTS = {
  skipped: '未実施',
  correct: 'できた',
  hint: 'ヒントあり',
  wrong: 'もう一度',
};

export function paperSettings(value) {
  if (
    !value ||
    ![8, 10, 12].includes(value.lineHeight) ||
    !['gray', 'blue', 'green'].includes(value.lineColor) ||
    typeof value.showHeader !== 'boolean' ||
    typeof value.inline !== 'boolean' ||
    (value.separateWriting !== undefined && typeof value.separateWriting !== 'boolean') ||
    (value.output !== undefined &&
      !['questions', 'practice', 'bundle', 'both', 'answers'].includes(value.output)) ||
    (value.hint !== undefined && !['model', 'initial'].includes(value.hint))
  )
    return undefined;
  const { lineHeight, lineColor, showHeader, inline } = value;
  return {
    lineHeight,
    lineColor,
    showHeader,
    inline,
    ...(value.output ? { output: value.output } : {}),
    ...(value.separateWriting ? { separateWriting: true } : {}),
    ...(value.hint ? { hint: value.hint } : {}),
  };
}

export function questionLabel(position, index) {
  return position ? position.page + '枚目 Q' + position.number : 'Q' + (index + 1);
}

function validPositions(positions, count) {
  return (
    Array.isArray(positions) &&
    positions.length === count &&
    positions.every(
      (p) =>
        p &&
        Number.isSafeInteger(p.page) &&
        p.page > 0 &&
        Number.isSafeInteger(p.number) &&
        p.number > 0
    ) &&
    new Set(positions.map((p) => questionLabel(p))).size === count
  );
}

export function createWorksheet(
  items,
  number,
  title = '',
  now = Date.now(),
  { positions, paper } = {}
) {
  return {
    id: globalThis.crypto.randomUUID(),
    number,
    title,
    printedAt: now,
    items: items.map(snapshotItem),
    ...(positions ? { positions: positions.map(({ page, number }) => ({ page, number })) } : {}),
    ...(paper ? { paper: paperSettings(paper) } : {}),
    results: [],
  };
}

export function validWorksheet(value) {
  return Boolean(
    value &&
      typeof value.id === 'string' &&
      value.id.length > 0 &&
      value.id.length <= 100 &&
      Number.isInteger(value.number) &&
      value.number > 0 &&
      typeof value.title === 'string' &&
      value.title.length <= 100 &&
      Number.isFinite(value.printedAt) &&
      Array.isArray(value.items) &&
      value.items.length > 0 &&
      value.items.length <= MAX_WORKSHEET_ITEMS &&
      value.items.every(restoreItem) &&
      (value.positions === undefined || validPositions(value.positions, value.items.length)) &&
      (value.paper === undefined || paperSettings(value.paper)) &&
      Array.isArray(value.results) &&
      (value.results.length === 0 ||
        (value.results.length === value.items.length &&
          value.results.every(
            (result) => typeof result === 'string' && Object.hasOwn(RESULTS, result)
          ))) &&
      (value.gradedAt === undefined || Number.isFinite(value.gradedAt))
  );
}

export function isGraded(sheet) {
  return sheet.results.length === sheet.items.length;
}

export function recordResults(sheet, results, now = Date.now()) {
  if (
    results.length !== sheet.items.length ||
    !results.every((result) => Object.hasOwn(RESULTS, result))
  )
    throw new Error('採点結果を確認してください。');
  return { ...sheet, results: [...results], gradedAt: now };
}

export function gradeWorksheet(sheet, wrongIndexes, now = Date.now()) {
  const wrong = new Set(wrongIndexes);
  return recordResults(
    sheet,
    sheet.items.map((_, index) => (wrong.has(index) ? 'wrong' : 'correct')),
    now
  );
}

export function summarizeWorksheet(sheet) {
  const correct = sheet.results.filter((result) => result === 'correct').length;
  return {
    total: sheet.items.length,
    graded: isGraded(sheet),
    correct,
    wrong: sheet.results.filter((result) => result === 'wrong').length,
  };
}

// Oldest graded sheets go first: their outcomes already live in the learning
// records. Ungraded sheets are only dropped when nothing else is left.
export function appendWorksheet(sheets, sheet) {
  const next = [...sheets, sheet];
  while (next.length > MAX_WORKSHEETS) {
    const graded = next.findIndex(isGraded);
    next.splice(graded >= 0 ? graded : 0, 1);
  }
  return next;
}

export function readWorksheetLog(storage) {
  try {
    const raw = storage.getItem(WORKSHEET_LOG_KEY);
    if (!raw) return { sheets: [], nextNumber: 1, available: true };
    const value = JSON.parse(raw);
    if (
      value.version !== 1 ||
      !Array.isArray(value.sheets) ||
      value.sheets.length > MAX_WORKSHEETS ||
      !value.sheets.every(validWorksheet) ||
      !Number.isInteger(value.nextNumber) ||
      value.nextNumber < 1
    )
      throw new Error('Invalid worksheet log');
    return { sheets: value.sheets, nextNumber: value.nextNumber, available: true };
  } catch {
    return { sheets: [], nextNumber: 1, available: false };
  }
}

export function saveWorksheetLog(storage, sheets, nextNumber) {
  if (sheets.length > MAX_WORKSHEETS || !sheets.every(validWorksheet)) return false;
  try {
    storage.setItem(WORKSHEET_LOG_KEY, JSON.stringify({ version: 1, sheets, nextNumber }));
    return true;
  } catch {
    return false;
  }
}
