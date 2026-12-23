import { createLessonItem, normalizeAnswer } from './exercises.js';
import { orderPhrases } from './scheduler.js';
import { MAX_WORKSHEET_ITEMS } from './worksheet-log.js';
import { formatLabel } from './formats.js';

const $ = (id) => document.getElementById(id);
const key = (item) => normalizeAnswer(item.english);

export function pickQuestions(current, pool, count, repeat, makeItem) {
  const fixed = current.filter((item) => item.locked);
  if (fixed.length > count) throw new Error('固定した問題の数以上を指定してください。');
  const used = new Set(fixed.map(key));
  const fresh = pool.filter((item) => !used.has(key(item)));
  const result = [...fixed];
  while (result.length < count) {
    const next = fresh.shift() || (repeat && pool[result.length % pool.length]);
    if (!next) break;
    result.push(makeItem(next));
  }
  // 固定した問題の位置を保つ。問題数を減らしたときは末尾に詰める。
  const free = result.slice(fixed.length);
  const ordered = [];
  for (const [index, item] of current.entries()) {
    if (item.locked) {
      while (ordered.length < index && free.length) ordered.push(free.shift());
      ordered.push(item);
    }
  }
  return ordered.concat(free);
}

export function initQuestionEditor({ getPool, getSettings, getHistory, getItems, apply, broaden }) {
  const excluded = new Set();
  let candidates = [];
  const count = () =>
    Math.min(MAX_WORKSHEET_ITEMS, Math.max(1, parseInt($('editorCount').value, 10) || 1));
  const makeItem = (phrase) => createLessonItem(phrase, getSettings());
  const message = (text) => {
    $('editorNotice').textContent = text;
  };
  function updateCandidates() {
    const query = normalizeAnswer($('editorSearch').value);
    const level = $('editorLevel').value;
    const current = getItems();
    const occupied = new Set(current.map(key));
    candidates = getPool().filter(
      (item) =>
        !excluded.has(key(item)) &&
        normalizeAnswer(item.english + ' ' + item.japanese).includes(query) &&
        (level === 'all' || (level === 'short') === item.english.trim().split(/\s+/).length <= 4)
    );
    const options = candidates.map((item, index) => {
      const option = document.createElement('option');
      option.textContent = item.english + '　' + item.japanese;
      option.value = String(index);
      option.disabled = occupied.has(key(item));
      return option;
    });
    $('candidate').replaceChildren(...options);
    $('addQuestion').disabled = !$('candidate').value;
    const locked = current.filter((x) => x.locked);
    const available = new Set([...candidates, ...locked].map(key)).size;
    const short = count() > available;
    $('candidateCount').textContent =
      '候補 ' +
      candidates.length +
      '問 ・ 固定 ' +
      locked.length +
      '問 ・ 除外 ' +
      excluded.size +
      '問' +
      (short ? '　希望の' + count() + '問に足りません。' : '');
    $('chooseQuestions').textContent = short
      ? '重複なしで' + available + '問'
      : 'おまかせで' + count() + '問';
    $('chooseQuestions').disabled = !available;
    $('repeatQuestions').hidden = !short || !candidates.length;
  }
  function select(repeat) {
    const settings = getSettings();
    const pool = orderPhrases(candidates, settings, getHistory());
    try {
      const next = pickQuestions(getItems(), pool, count(), repeat, makeItem);
      if (next.length) apply(next);
    } catch (error) {
      message(error.message);
    }
  }
  function change(index, action) {
    const items = [...getItems()];
    const item = items[index];
    const candidate = candidates[$('candidate').value];
    if (action === 'lock') items[index] = { ...item, locked: !item.locked };
    if (action === 'remove' || action === 'exclude') {
      if (items.length === 1) return message('最後の1問です。先に別の問題を追加してください。');
      if (action === 'exclude') excluded.add(key(item));
      items.splice(index, 1);
    }
    if (action === 'up' || action === 'down') {
      const other = index + (action === 'up' ? -1 : 1);
      [items[index], items[other]] = [items[other], items[index]];
    }
    if (action === 'swap' || action === 'add') {
      if (!candidate) return message('未選択の候補がありません。条件を広げてください。');
      if (action === 'add') items.push(makeItem(candidate));
      else items[index] = makeItem(candidate);
    }
    apply(items);
    const target = $('questionList').children[Math.min(index, items.length - 1)];
    target?.querySelector('button[data-action="' + action + '"]')?.focus({ preventScroll: true });
  }
  function refresh() {
    if (!$('questionEditor').open) return;
    updateCandidates();
    message('');
    const items = getItems();
    $('questionList').replaceChildren(
      ...items.map((item, index) => {
        const row = document.createElement('li');
        const text = document.createElement('span');
        text.textContent = 'Q' + (index + 1) + '　' + item.english + '　' + item.japanese;
        text.title = formatLabel(item);
        row.append(text);
        const actions = document.createElement('div');
        for (const [action, label] of Object.entries({
          lock: item.locked ? '固定解除' : '固定',
          up: '↑',
          down: '↓',
          swap: '交換',
          remove: '外す',
          exclude: '除外',
        })) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.dataset.action = action;
          button.setAttribute(
            'aria-label',
            'Q' + (index + 1) + ' ' + ({ up: '上へ', down: '下へ' }[action] || label)
          );
          button.disabled =
            action !== 'lock' &&
            (item.locked ||
              (action === 'up' && (!index || items[index - 1].locked)) ||
              (action === 'down' && (index === items.length - 1 || items[index + 1].locked)));
          button.addEventListener('click', () => change(index, action));
          actions.append(button);
        }
        row.append(actions);
        return row;
      })
    );
  }
  $('editQuestions').addEventListener('click', () => {
    $('questionEditor').open = true;
    $('questionEditor').scrollIntoView({ block: 'start' });
    $('editorSearch').focus({ preventScroll: true });
  });
  $('questionEditor').addEventListener('toggle', refresh);
  for (const id of ['editorSearch', 'editorCount', 'editorLevel'])
    $(id).addEventListener('input', updateCandidates);
  $('chooseQuestions').addEventListener('click', () => select(false));
  $('repeatQuestions').addEventListener('click', () => select(true));
  $('addQuestion').addEventListener('click', () => change(getItems().length, 'add'));
  $('clearFilters').addEventListener('click', () => {
    $('editorSearch').value = '';
    $('editorLevel').value = 'all';
    excluded.clear();
    broaden();
    updateCandidates();
  });
  return { refresh, reset: () => excluded.clear() };
}
