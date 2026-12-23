import { formatLabel, criterion } from './formats.js';
import { changeFormat, refreshItem, restoreItem } from './exercises.js';
import {
  createSet,
  exportSet,
  importSet,
  MAX_IMPORT_BYTES,
  MAX_SETS,
  readLibrary,
  saveLibrary,
} from './lesson-library.js';
import {
  dueRecords,
  readProgress,
  recordAttempt,
  saveProgress,
  migrateRecords,
} from './progress.js';
import {
  appendWorksheet,
  createWorksheet,
  recordResults,
  RESULTS,
  questionLabel,
  MAX_WORKSHEET_ITEMS,
  readWorksheetLog,
  saveWorksheetLog,
  summarizeWorksheet,
} from './worksheet-log.js';

const $ = (id) => document.getElementById(id);

function node(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function initLearningStudio({
  getPhrasePool,
  categoryNames,
  onWorksheetOpen,
  getWorksheetItems,
  getPaper = () => undefined,
  onPrintLesson,
  onHistoryChange,
}) {
  let storage;
  try {
    storage = window.localStorage;
  } catch {
    /* Printing also works without storage. */
  }
  const saved = readProgress(storage);
  let records = migrateRecords(saved.records, getPhrasePool);
  if (saved.available && JSON.stringify(records) !== JSON.stringify(saved.records)) {
    saved.available = saveProgress(storage, records);
  }
  const library = readLibrary(storage);
  let sets = library.sets;
  const log = readWorksheetLog(storage);
  let sheets = log.sheets;
  let nextNumber = log.nextNumber;
  let expandedSheet = null;
  let available = saved.available;

  function setView(view) {
    const selected = view === 'review' ? 'review' : 'worksheet';
    const previousView = document.body.dataset.view;
    document.body.dataset.view = selected;
    for (const name of ['worksheet', 'review']) {
      $(name + 'Panel').hidden = name !== selected;
      document
        .querySelector('[data-view-link="' + name + '"]')
        .setAttribute('aria-current', name === selected ? 'page' : 'false');
    }
    const url = new URL(window.location.href);
    url.searchParams.set('view', selected);
    window.history.replaceState(null, '', url);
    if (selected === 'review') renderReview();
    if (selected === 'worksheet') {
      if (previousView && previousView !== 'worksheet') onWorksheetOpen();
      window.dispatchEvent(new Event('resize'));
    }
  }

  document.querySelectorAll('[data-view-link]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.viewLink));
  });
  window.addEventListener('popstate', () => {
    setView(new URL(window.location.href).searchParams.get('view'));
  });

  function reviewItems() {
    return dueRecords(records).flatMap((record) => {
      const item = refreshItem(
        record.snapshot ? restoreItem(record.snapshot) : record,
        getPhrasePool
      );
      if (item) item.revised = Boolean(record.revised || item.revised);
      return item ? [item] : [];
    });
  }
  function renderReview() {
    const due = reviewItems();
    const unavailable = records.filter(
      (record) =>
        !refreshItem(record.snapshot ? restoreItem(record.snapshot) : record, getPhrasePool)
    ).length;
    $('reviewUnavailable').textContent = unavailable
      ? unavailable + '件は現在の教材にありません。記録を保持し、復習の件数には含めていません。'
      : '';
    $('reviewCount').textContent = due.length;
    $('learnedCount').textContent = records.filter((item) => item.streak > 0).length;
    $('attemptCount').textContent = records.reduce((sum, item) => sum + item.attempts, 0);
    $('storageNotice').textContent = available
      ? '記録はこのブラウザに自動保存されます。端末間の同期はありません。'
      : '学習記録を保存・読み込みできません。この画面を開いている間は答え合わせができます。';
    $('reviewSummary').textContent = due.length
      ? '復習の時期になった' + due.length + '問をまとめて印刷できます。'
      : '今は復習する問題がありません。正解した問題も、1・3・7・14日後に復習できます。';
    $('printReview').disabled = !due.length;
    const list = $('reviewList');
    list.replaceChildren();
    [...records]
      .sort((a, b) => a.dueAt - b.dueAt)
      .forEach((record) => {
        const phrase = refreshItem(
          record.snapshot ? restoreItem(record.snapshot) : record,
          getPhrasePool
        );
        const row = node('li', 'review-row');
        const text = node('div', '');
        text.append(
          node('strong', '', phrase?.japanese || categoryNames[record.category] || 'フレーズ'),
          node('p', 'muted', record.age + '歳 · ' + formatLabel(record))
        );
        const nextDate = new Date(record.dueAt).toLocaleDateString('ja-JP', {
          month: 'short',
          day: 'numeric',
        });
        row.append(
          text,
          node(
            'span',
            'due-label',
            !phrase ? '教材なし' : record.dueAt <= Date.now() ? '復習しよう' : nextDate + ' ごろ'
          )
        );
        list.append(row);
      });
    renderWorksheets();
  }
  $('printReview').addEventListener('click', () => {
    const format = $('reviewFormat').value;
    const items = reviewItems().map((item) => changeFormat(item, format));
    printItems(items, '復習プリント');
  });

  function printItems(items, title = '', options) {
    if (!items.length) return;
    setView('worksheet');
    if (options) onPrintLesson(items, title, options);
    else onPrintLesson(items, title);
    $('fixedWorksheetNotice').scrollIntoView?.({ block: 'nearest' });
  }

  function notifyHistory() {
    if (typeof onHistoryChange === 'function') onHistoryChange();
  }

  // --- 印刷したプリントの記録 ---
  // 印刷のたびに問題を控え、紙で答え合わせした結果を学習記録に反映する。
  function sheetTitle(sheet) {
    const categories = [...new Set(sheet.items.map((item) => item.category))];
    const theme =
      categories.length === 1 ? categoryNames[categories[0]] || categories[0] : 'いろいろなテーマ';
    const types = [...new Set(sheet.items.map(formatLabel))];
    const type = types.length === 1 ? types[0] : '';
    return sheet.title || theme + (type ? ' · ' + type : '');
  }
  function persistSheets(next, number = nextNumber) {
    if (log.available && !saveWorksheetLog(storage, next, number)) return false;
    sheets = next;
    nextNumber = number;
    return true;
  }
  function logWorksheet(items, title = '', positions) {
    if (!items.length || items.length > MAX_WORKSHEET_ITEMS) return null;
    const sheet = createWorksheet(items, nextNumber, title, Date.now(), {
      positions,
      paper: getPaper(),
    });
    const next = appendWorksheet(sheets, sheet);
    if (!persistSheets(next, nextNumber + 1)) {
      // 保存できなくても、この画面を開いている間は記録して答え合わせできるようにする
      sheets = next;
      nextNumber += 1;
      $('worksheetNotice').textContent =
        'プリントの記録を保存できませんでした。ブラウザの保存設定や空き容量を確認してください。';
    }
    renderWorksheets();
    return sheet;
  }
  function markedEnglish(item) {
    const text = node('p', 'sheet-english');
    let cursor = 0;
    for (const { start, end } of item.exercise.blanks) {
      text.append(
        item.english.slice(cursor, start),
        node('mark', '', item.english.slice(start, end))
      );
      cursor = end;
    }
    text.append(item.english.slice(cursor));
    return text;
  }
  function gradeForm(sheet) {
    const items = sheet.items.map(restoreItem);
    const form = node('form', 'sheet-grade');
    form.setAttribute('aria-label', 'No.' + sheet.number + ' の答え合わせ');
    form.append(
      node('p', 'muted', '解いた問題だけ記録します。「ヒントあり」と「もう一度」は復習に入ります。')
    );
    const all = node('button', 'btn btn--secondary', '全問を「できた」にする');
    all.type = 'button';
    all.dataset.action = 'all-correct';
    const list = node('ol', 'sheet-questions');
    const controls = items.map((item, index) => {
      const row = node('li', 'sheet-question');
      const body = node('div', 'sheet-question-body');
      const label = questionLabel(sheet.positions?.[index], index);
      body.append(
        node('span', 'sheet-q', label),
        markedEnglish(item),
        node('p', 'muted', item.japanese)
      );
      if (item.format || item.acceptedEnglish.length)
        body.append(
          node('p', 'sheet-criterion', [...item.acceptedEnglish, criterion(item)].join('　'))
        );
      const select = node('select', 'sheet-check');
      select.setAttribute('aria-label', label + ' の結果');
      for (const [value, text] of Object.entries(RESULTS)) {
        const option = node('option', '', text);
        option.value = value;
        select.append(option);
      }
      row.append(body, select);
      list.append(row);
      return select;
    });
    all.addEventListener('click', () =>
      controls.forEach((control) => {
        control.value = 'correct';
      })
    );
    const submit = node('button', 'btn btn--primary', '結果を記録する');
    submit.type = 'submit';
    const warning = node('p', 'storage-notice');
    warning.setAttribute('role', 'status');
    form.append(all, list, warning, submit);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const results = controls.map((control) => control.value);
      if (results.every((result) => result === 'skipped')) {
        warning.textContent = '解いた問題の結果を選んでください。';
        return;
      }
      recordSheet(sheet, items, results);
    });
    return form;
  }
  function recordSheet(sheet, items, results) {
    const now = Date.now();
    items.forEach((item, index) => {
      if (results[index] !== 'skipped')
        records = recordAttempt(records, item, results[index] === 'correct', now);
    });
    available = saved.available && saveProgress(storage, records);
    const next = sheets.map((entry) =>
      entry.id === sheet.id ? recordResults(entry, results, now) : entry
    );
    if (persistSheets(next)) {
      $('worksheetNotice').textContent =
        'No.' +
        sheet.number +
        ' の結果を記録しました。' +
        Object.entries(RESULTS)
          .map(
            ([key, label]) => label + ' ' + results.filter((result) => result === key).length + '問'
          )
          .join(' ・ ');
    } else {
      sheets = next;
      $('worksheetNotice').textContent =
        '学習記録は更新しましたが、プリントの記録を保存できませんでした。';
    }
    expandedSheet = null;
    renderReview();
    notifyHistory();
  }
  function reprintSheet(sheet, answers = false) {
    const options = answers
      ? { answers: true, positions: sheet.positions, number: sheet.number, paper: sheet.paper }
      : sheet.paper
        ? { paper: sheet.paper }
        : undefined;
    printItems(
      sheet.items.map(restoreItem),
      'No.' + sheet.number + (answers ? ' の解答' : ' をもう一度'),
      options
    );
  }
  function removeSheet(sheet) {
    if (!window.confirm('No.' + sheet.number + ' の記録を消しますか？学習記録は残ります。')) return;
    if (!persistSheets(sheets.filter((entry) => entry.id !== sheet.id))) {
      $('worksheetNotice').textContent = '記録の削除を保存できませんでした。';
      return;
    }
    $('worksheetNotice').textContent = 'No.' + sheet.number + ' の記録を消しました。';
    renderWorksheets();
    notifyHistory();
  }
  function renderWorksheets() {
    const list = $('worksheetList');
    list.replaceChildren();
    $('worksheetEmpty').hidden = sheets.length > 0;
    [...sheets].reverse().forEach((sheet) => {
      const summary = summarizeWorksheet(sheet);
      const row = node('li', 'sheet-row');
      row.dataset.sheetId = sheet.id;
      const head = node('div', 'sheet-head');
      const text = node('div', '');
      text.append(
        node('strong', '', 'No.' + sheet.number + ' · ' + sheetTitle(sheet)),
        node(
          'p',
          'muted',
          new Date(sheet.printedAt).toLocaleDateString('ja-JP', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          }) +
            ' · ' +
            summary.total +
            '問'
        )
      );
      head.append(
        text,
        node(
          'span',
          'due-label',
          summary.graded
            ? 'できた ' +
                summary.correct +
                ' / ' +
                summary.total +
                (sheet.results.includes('skipped')
                  ? '（未実施 ' +
                    sheet.results.filter((result) => result === 'skipped').length +
                    '問）'
                  : '')
            : '答え合わせ待ち'
        )
      );
      const actions = node('div', 'sheet-actions');
      if (!summary.graded) {
        const grade = node(
          'button',
          'btn btn--primary',
          expandedSheet === sheet.id ? '閉じる' : '答え合わせを記録'
        );
        grade.type = 'button';
        grade.dataset.action = 'grade';
        grade.addEventListener('click', () => {
          expandedSheet = expandedSheet === sheet.id ? null : sheet.id;
          renderWorksheets();
        });
        actions.append(grade);
      }
      const reprint = node('button', 'btn btn--secondary', 'もう一度印刷');
      reprint.type = 'button';
      reprint.dataset.action = 'reprint';
      reprint.addEventListener('click', () => reprintSheet(sheet));
      const remove = node('button', 'text-button', '記録を消す');
      remove.type = 'button';
      remove.dataset.action = 'remove';
      remove.addEventListener('click', () => removeSheet(sheet));
      const key = node('button', 'btn btn--secondary', '解答だけ印刷');
      key.type = 'button';
      key.dataset.action = 'answers';
      key.addEventListener('click', () => reprintSheet(sheet, true));
      actions.append(reprint, key);
      const retry = sheet.items.filter((_, i) => ['hint', 'wrong'].includes(sheet.results[i]));
      if (retry.length) {
        const button = node('button', 'btn btn--secondary', 'ヒント・まちがいだけ復習');
        button.type = 'button';
        button.dataset.action = 'retry';
        button.addEventListener('click', () =>
          printItems(retry.map(restoreItem), 'No.' + sheet.number + ' の復習')
        );
        actions.append(button);
      }
      actions.append(remove);
      row.append(head, actions);
      if (expandedSheet === sheet.id && !summary.graded) row.append(gradeForm(sheet));
      list.append(row);
    });
  }

  function renderLibrary() {
    const selected = $('savedLessonSelect').value;
    $('savedLessonSelect').replaceChildren();
    for (const set of sets) {
      const option = node('option', '', set.title);
      option.value = set.id;
      $('savedLessonSelect').append(option);
    }
    if (sets.some((set) => set.id === selected)) $('savedLessonSelect').value = selected;
    for (const id of [
      'printSavedLesson',
      'exportLesson',
      'removeLesson',
      'savedLessonSelect',
      'renameLesson',
      'copyLesson',
      'updateLesson',
    ]) {
      $(id).disabled = !sets.length;
    }
  }
  function saveSets(next, selected) {
    if (!library.available)
      throw new Error('既存の保存データを読めないため、上書きせずに保存を止めました。');
    if (next.length > MAX_SETS)
      throw new Error('保存は20セットまでです。不要なセットを書き出してから削除してください。');
    if (!saveLibrary(storage, next))
      throw new Error('保存できませんでした。ブラウザの保存設定や空き容量を確認してください。');
    sets = next;
    renderLibrary();
    $('savedLessonSelect').value = selected.id;
  }
  function addSet(...additions) {
    additions.forEach(exportSet);
    saveSets([...sets, ...additions], additions[0]);
  }
  const selectedSet = () => sets.find((set) => set.id === $('savedLessonSelect').value);
  function libraryAction(id, action) {
    $(id).addEventListener('click', () => {
      try {
        $('libraryNotice').textContent = action(selectedSet()) || '';
      } catch (error) {
        $('libraryNotice').textContent = error.message;
      }
    });
  }
  function saveCurrent(split = false) {
    const items = getWorksheetItems();
    if (!items.length) throw new Error('保存できる問題がありません。');
    if (items.length > MAX_WORKSHEET_ITEMS && !split)
      throw new Error('200問を超えています。「200問ずつに分けて保存」を選んでください。');
    const title =
      $('lessonTitle').value.trim() ||
      sheetTitle({ items }) + ' · ' + items.length + '問 · ' + new Date().toLocaleString('ja-JP');
    const additions = [];
    for (let i = 0; i < items.length; i += MAX_WORKSHEET_ITEMS) {
      const part = items.slice(i, i + MAX_WORKSHEET_ITEMS);
      additions.push(
        createSet(
          part,
          title.slice(0, 90) + (split ? ' (' + (additions.length + 1) + ')' : ''),
          Date.now(),
          getPaper()
        )
      );
    }
    addSet(...additions);
    return split
      ? additions.length + 'セットに分けて保存しました。'
      : '表示中の問題を保存しました。';
  }
  libraryAction('saveLesson', () => saveCurrent());
  libraryAction('splitLesson', () => {
    const details = $('saveLesson').closest('details');
    details.open = true;
    $('libraryNotice').scrollIntoView?.({ block: 'center' });
    return saveCurrent(true);
  });
  libraryAction('renameLesson', (set) => {
    const title = window.prompt('新しいセット名', set.title)?.trim();
    if (!title) return;
    if (title.length > 100) throw new Error('名前は100文字以内で入力してください。');
    const renamed = { ...set, title };
    exportSet(renamed);
    saveSets(
      sets.map((entry) => (entry === set ? renamed : entry)),
      renamed
    );
    return '名前を変更しました。';
  });
  libraryAction('copyLesson', (set) => {
    addSet(
      createSet(
        set.items.map(restoreItem),
        set.title.slice(0, 90) + ' のコピー',
        Date.now(),
        set.paper
      )
    );
    return '複製しました。';
  });
  libraryAction('updateLesson', (set) => {
    const current = set.items.map((item) => refreshItem(restoreItem(item), getPhrasePool));
    if (current.some((item) => !item))
      throw new Error('現在の教材にない問題があります。元のセットはそのまま印刷できます。');
    if (!current.some((item) => item.revised)) return 'すでに最新の教材です。';
    addSet(createSet(current, set.title.slice(0, 90) + '（改訂版）', Date.now(), set.paper));
    return '改訂版を別のセットとして保存しました。元の問題は残っています。';
  });
  libraryAction('printSavedLesson', (set) => {
    const items = set.items.map(restoreItem);
    printItems(items, set.title, { paper: set.paper });
    if (items.some((item) => refreshItem(item, getPhrasePool)?.revised))
      return '改訂された問題があります。元の問題を表示しています。「改訂版で複製」で最新版を使えます。';
  });
  libraryAction('exportLesson', (set) => {
    const url = URL.createObjectURL(new Blob([exportSet(set)], { type: 'application/json' }));
    const link = node('a', '');
    link.href = url;
    link.download = 'english-note-lesson.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return '問題だけを書き出しました。学習記録や入力した答えは含みません。';
  });
  $('importLesson').addEventListener('change', async (event) => {
    try {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > MAX_IMPORT_BYTES) throw new Error('ファイルは250KB以下にしてください。');
      addSet(importSet(await file.text()));
      $('libraryNotice').textContent = '問題セットを読み込みました。';
    } catch (error) {
      $('libraryNotice').textContent = error.message;
    } finally {
      event.target.value = '';
    }
  });
  $('removeLesson').addEventListener('click', () => {
    const set = selectedSet();
    if (!set || !window.confirm('「' + set.title + '」を削除しますか？学習記録は残ります。'))
      return;
    const next = sets.filter((entry) => entry.id !== set.id);
    if (!saveLibrary(storage, next)) {
      $('libraryNotice').textContent = '削除を保存できませんでした。';
      return;
    }
    sets = next;
    renderLibrary();
    $('libraryNotice').textContent =
      'セットを削除しました。書き出したファイルがあれば読み込み直せます。';
  });
  renderLibrary();
  if (!library.available)
    $('libraryNotice').textContent =
      '保存した問題セットを読み込めませんでした。ブラウザの保存設定を確認してください。';
  if (!log.available)
    $('worksheetNotice').textContent =
      '印刷したプリントの記録を読み込めませんでした。上書きせず、この画面を開いている間だけ記録します。';
  setView(new URL(window.location.href).searchParams.get('view'));

  return {
    getHistory: () => ({ records, sheets, nextNumber }),
    logWorksheet,
  };
}
