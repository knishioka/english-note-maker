import { MAX_WORKSHEET_ITEMS, questionLabel } from './worksheet-log.js';
import { criterion } from './formats.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function answerRow(item, label) {
  const row = element('div', 'answer-row');
  row.append(element('b', 'answer-position', label));
  const body = element('div', '');
  const english = element('div', 'answer-english');
  let offset = 0;
  for (const { start, end } of item.exercise.blanks) {
    english.append(
      item.english.slice(offset, start),
      element('strong', '', item.english.slice(start, end))
    );
    offset = end;
  }
  english.append(item.english.slice(offset));
  body.append(english);
  if (item.acceptedEnglish.length)
    body.append(element('div', '', '別解例　' + item.acceptedEnglish.join(' ／ ')));
  body.append(element('div', 'answer-japanese', item.japanese));
  row.append(body);
  return row;
}

function writingRow(label, baseline) {
  const row = element('div', 'answer-row writing-row');
  row.append(element('b', 'writing-position', label));
  const lines = element('div', '');
  lines.append(baseline.cloneNode(true), baseline.cloneNode(true));
  row.append(lines);
  return row;
}

// 記入欄と解答例は、問題の改ページとは独立に実寸で測る。
function appendRows(root, items, positions, title, maxHeight, writing) {
  const checks = writing
    ? '1行目に答えを書こう。2行目は書き直しや、まちがい直しに使おう。'
    : [...new Set(items.map(criterion))].join(' ');
  let page;
  let count = 0;
  function nextPage() {
    const frame = element('div', 'note-page-frame');
    page = writing ? writing.template.cloneNode(false) : element('div', 'note-page');
    page.classList.add(writing ? 'writing-page' : 'answer-page');
    if (writing?.header) page.append(writing.header.cloneNode(true));
    page.append(
      element('h3', 'practice-title', title + (writing ? '　記入用紙　' : '　解答例　') + ++count),
      element('p', 'answer-checks', checks)
    );
    frame.append(page);
    root.append(frame);
  }
  items.forEach((item, index) => {
    if (!page) nextPage();
    const label = questionLabel(positions?.[index], index);
    const row = writing ? writingRow(label, writing.baseline) : answerRow(item, label);
    page.append(row);
    if (page.offsetHeight > maxHeight && page.querySelectorAll('.answer-row').length > 1) {
      nextPage();
      page.append(row);
    }
  });
  return count;
}

export function composePages(
  root,
  { items, output, fixedCount, reissue, title, maxHeight, baseline }
) {
  const frames = [...root.querySelectorAll('.note-page-frame')];
  const positions = frames.flatMap((frame, index) =>
    [...frame.querySelectorAll('.cloze-number')].map((number) => ({
      page: index + 1,
      number: Number(number.textContent.slice(1)),
    }))
  );
  const tooMany = items.length > MAX_WORKSHEET_ITEMS;
  if (tooMany) root.querySelectorAll('.cloze-sheet-number').forEach((label) => label.remove());
  const serial = root.querySelector('.cloze-sheet-number')?.textContent;
  const parts = [];
  if (output === 'answers') root.replaceChildren();
  else {
    if (output === 'practice' || output === 'bundle') parts.push('練習' + frames.length + '枚');
    if (output === 'bundle') {
      for (const frame of frames) {
        const copy = frame.cloneNode(true);
        copy.querySelector('.fold-hints')?.remove();
        if (baseline) copy.querySelectorAll('.phrase-lines').forEach((lines) => lines.remove());
        copy.querySelector('.variant-label').textContent = 'テスト';
        root.append(copy);
      }
    }
    if (output !== 'practice')
      parts.push((output === 'bundle' ? 'テスト' : '問題') + frames.length + '枚');
  }
  if (baseline && output !== 'answers') {
    const template = root.querySelector('.note-page');
    const header = template.querySelector('.note-header');
    const count = appendRows(root, items, positions, serial || title, maxHeight, {
      template,
      header,
      baseline,
    });
    parts.push('記入用紙' + count + '枚');
  }
  if (['both', 'bundle', 'answers'].includes(output)) {
    const labels = reissue ? reissue.positions : positions;
    const heading = reissue
      ? 'プリント No.' + reissue.number
      : [title, output !== 'answers' && serial].filter(Boolean).join(' ・ ');
    const count = appendRows(root, items, labels, heading, maxHeight);
    parts.push('解答' + count + '枚');
  }
  const rest = fixedCount - items.length;
  let summary =
    rest > 0
      ? fixedCount +
        '問中' +
        items.length +
        '問を配置、残り' +
        rest +
        '問。チェックを外すと全問印刷できます。'
      : items.length + '問';
  summary += '　' + parts.join(' ＋ ');
  if (output === 'answers') summary += '　解答のみの印刷は履歴に残りません。';
  else if (tooMany)
    summary +=
      '　200問を超えるため履歴に残りません。そのまま印刷するか、分けて保存して各セットから印刷してください。';
  document.getElementById('outputSummary').textContent = summary;
  document.getElementById('splitLesson').hidden = !tooMany;
  return positions;
}
