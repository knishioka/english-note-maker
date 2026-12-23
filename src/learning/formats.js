export const FORMATS = {
  cloze: '穴埋め',
  spelling: '単語テスト',
  order: '語順',
  writing: '英作文',
  grammar: '文の書きかえ',
};

export function formatLabel(item) {
  return item.format
    ? FORMATS[item.format]
    : item.blankType === 'char'
      ? '文字の穴埋め'
      : '単語の穴埋め';
}

// 区切りは各例文に合わせて指定する。文末の記号は自分で補う。
const segments = [
  'I|like|apples',
  'The cat|is|cute',
  'Good|morning',
  'Thank|you|very much',
  'My name|is|Tom',
  'I|can|jump|high',
  "Let's|play|together",
  'I|love|my mom',
  'The sun|is|bright',
  'Happy|birthday',
  'I|go|to school|every day',
  'My favorite color|is|blue',
  'Can|you|help|me,|please',
  'I|have|two brothers',
  "Let's|study|English|together",
  'The weather|is|nice|today',
  'I|want|to be|a teacher',
  'My hobby|is|reading books',
  'Summer vacation|is|fun',
  'I|can|ride|a bicycle',
  'Practice|makes|perfect',
  'I|enjoy|playing basketball|with my friends',
  'Science|is|my favorite subject',
  'We|should|protect|our environment',
  'Reading|helps|improve|vocabulary',
  "Time|flies|when|you're having fun",
  'I|want|to travel|around the world',
  'Technology|makes|our lives|easier',
  'Teamwork|is|important|for success',
  'Never|give up|on|your dreams',
];
const partsBySentence = new Map(
  segments.map((line) => [line.replaceAll('|', ' '), line.split('|')])
);

export function reviewedParts(english) {
  return partsBySentence.get(english.replace(/[.?!]$/, ''));
}

export function scramble(english) {
  const parts = reviewedParts(english);
  if (!parts) throw new Error('語順の区切りを確認できない例文です。');
  const result = [...parts];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  if (result.join(' ') === parts.join(' ')) result.push(result.shift());
  return result;
}

export const grammar = [
  [
    'subject',
    'I play tennis.',
    'I を Ken にかえよう。',
    'Ken plays tennis.',
    'ケンはテニスをします。',
  ],
  [
    'past',
    'I play soccer after school.',
    'きのうのことにして、文の最後に yesterday をつけよう。',
    'I played soccer after school yesterday.',
    'わたしはきのう放課後にサッカーをしました。',
  ],
  [
    'question',
    'You like soccer.',
    'すきかどうか、たずねよう。',
    'Do you like soccer?',
    'あなたはサッカーがすきですか。',
  ],
  [
    'negative',
    'I like baseball.',
    'すきではない、と言おう。',
    'I do not like baseball.',
    'わたしは野球がすきではありません。',
    "I don't like baseball.",
  ],
  [
    'free',
    'You are free on Friday.',
    'あいているか、たずねよう。',
    'Are you free on Friday?',
    '金曜日はあいていますか。',
  ],
  [
    'busy',
    'I am busy on Monday.',
    'いそがしくない、と言おう。',
    'I am not busy on Monday.',
    '月曜日はいそがしくありません。',
    "I'm not busy on Monday.",
  ],
].map(([key, base, task, english, japanese, alternative]) => ({
  id: 'grammar-sports-' + key,
  revision: 1,
  category: 'sports',
  english,
  japanese,
  prompt: base + '　' + task,
  acceptedEnglish: alternative ? [alternative] : [],
}));

export function questionInstruction(items) {
  const format = items[0].format;
  if (items.some((item) => item.format !== format)) return 'それぞれの問題に合う英語を書こう。';
  if (format === 'order') return '語句を並べ替えて、文の終わりに記号をつけよう。';
  if (format === 'spelling') return '日本語に合う単語を英語で書こう。';
  if (format === 'grammar') return '指示に合わせて英文を書きかえよう。';
  return '日本語に合う英文を書こう。文の終わりの記号も忘れずに。';
}

export function questionPrompt(item) {
  switch (item.format) {
    case 'spelling':
      return '英語で書こう';
    case 'order':
      return item.parts.join('  /  ');
    case 'writing':
      return '英文を書こう';
    case 'grammar':
      return item.prompt;
    default:
      return '';
  }
}

export function criterion(item) {
  switch (item.format) {
    case 'order':
      return '語句を全部使い、語順と文末の記号を確認。';
    case 'writing':
      return '意味が伝われば別の表現も可。大文字と文末の記号も確認。';
    case 'grammar':
      return '主語と動詞の形、語順を確認。';
    case 'spelling':
      return 'つづりと大文字を確認。';
    default:
      return '空欄に入る語句を文の中で確認。';
  }
}
