// 放課後の約束。解答と切り取りカードは片面印刷で同じ位置に置く。
const reading = `
<header><span class="brand">English Note</span><span class="tag">01&emsp;読んで書く&emsp;／&emsp;ひとりで</span>@NAME@</header>
<h1>放課後、いつ遊べる？</h1>
<p class="sub">レオからのメッセージを読んで、ふたりが遊べる日を見つけよう。下のヒントは後ろに折ってね。</p>
<h2><i>1</i>レオが遊べる曜日に、下線を引こう。</h2>
<div class="box letter"><b>Leo</b><div class="en">Hi! Let’s play soccer after school.<br>I’m free on Monday and Wednesday.<br>I’m busy on Tuesday.<br>When are you free?</div></div>
<p class="small"><b>free</b> は「予定が空いている」、<b>busy</b> は「予定がある」という意味だよ。</p>
<h2><i>2</i>予定をくらべよう。</h2>
<p class="sub">表の「レオ」の行に、遊べる日は ○、遊べない日は × を書こう。</p>
<table><tr><th class="jp">放課後の予定</th><th>Monday</th><th>Tuesday</th><th>Wednesday</th></tr>
<tr><td class="jp">あなた</td><td class="jp">×&emsp;ピアノ</td><td class="jp">○&emsp;空き</td><td class="jp">○&emsp;空き</td></tr>
<tr><td class="jp">レオ</td><td></td><td></td><td></td></tr></table>
<div class="row" style="margin-top:4mm"><span class="q">ふたりが遊べる曜日は？&emsp;<span class="gap"></span></span><span class="q">何をする？&emsp;<span class="gap"></span></span></div>
<h2><i>3</i>レオに英語で返事を書こう。</h2>
<p class="sub">空いている曜日を伝えて、レオがしたいスポーツにさそおう。１文にまとめてもいいよ。</p>
<div class="en" style="font-weight:bold">Hi, Leo!</div>
@RULE@@RULE@
<div class="row small" style="margin-top:4mm"><span><i class="check"></i>ふたりが遊べる曜日を書いた</span><span><i class="check"></i>何をするか伝えた</span><span><i class="check"></i>声に出して読んだ</span></div>
<div class="bottom"><div class="cut">ここで後ろに折る</div>
<div class="box wash"><div class="row"><b>困ったときのヒント</b><span class="small">空いている曜日やスポーツを入れてみよう。</span></div>
<p class="en" style="margin-top:1.5mm">I’m free on ________.&emsp;&emsp; Let’s play ________.</p></div></div>
<footer><span>AFTER SCHOOL&emsp; /&emsp; 放課後の約束</span><span>小学校高学年向け</span></footer>`;

function card(letter, days, sports, label) {
  const cells = (values) => [...values].map((value) => '<td>' + value + '</td>').join('');
  return `<div class="card">
<div class="lineTitle"><h2><i>${letter}</i>ふたりの約束を決めよう</h2><span class="tag">${label}&emsp;@NAME@</span></div>
<p class="sub">カードは相手に見せないでね。交代で質問して、相手の答えを ○ と × で記録しよう。</p>
<div class="prompt"><b class="en">Are you free on Monday?</b><span class="en">Yes, I am.&emsp;/&emsp;No, I’m not.</span></div>
<table>
<tr><th class="jp">放課後</th><th>Monday</th><th>Tuesday</th><th>Wednesday</th><th>Thursday</th><th>Friday</th></tr>
<tr><td class="jp">あなた</td>${cells(days)}</tr>
<tr><td class="jp">相手</td><td></td><td></td><td></td><td></td><td></td></tr></table>
<div class="prompt"><b class="en">Do you like soccer?</b><span class="en">Yes, I do.&emsp;/&emsp;No, I don’t.</span></div>
<table>
<tr><th class="jp">好きなスポーツ</th><th>soccer</th><th>tennis</th><th>basketball</th></tr>
<tr><td class="jp">あなた</td>${cells(sports)}</tr>
<tr><td class="jp">相手</td><td></td><td></td><td></td></tr></table>
<p class="small" style="margin:3.6mm 0 1mm"><b>ふたりとも ○ のスポーツと曜日を見つけて、さそってみよう。</b> 最後に答えを見せ合おう。</p>
<div class="en" style="font-size:15pt;margin-top:2mm;">Let’s play <span class="gap" style="width:58mm"></span> on <span class="gap" style="width:58mm"></span>.</div>
<p class="small" style="margin-top:3mm">できたらカードをふせて、決まった予定をだれかに伝えてみよう。</p>
</div>`;
}

function pair(label) {
  return (
    card('A', '○××○○', '○○×', label) +
    '<div class="cut">ここで切って１枚ずつ持つ&emsp;／&emsp;○ は Yes、× は No</div>' +
    card('B', '×○○○×', '×○○', label)
  );
}
const guide = `
<header><span class="brand">English Note</span><span class="tag">03&emsp;保護者・先生用&emsp;／&emsp;答えと読み上げ台本</span></header>
<h1>伝えたいことが相手に届いたかな？</h1>
<p class="sub">片面で印刷します。１枚目はひとりで、２枚目はふたりで。下のカードは切り取り、別の日に使います。</p>
<h2>１枚目&emsp;メッセージを読んで返事を書く</h2>
<p>レオの予定は月 ○・火 ×・水 ○。ふたりの予定が合うのは水曜日。遊びはサッカーです。</p>
<div class="box wash" style="margin:2.2mm 0"><div class="en"><b>例 1</b>&emsp;I’m free on Wednesday. Let’s play soccer!</div>
<div class="en"><b>例 2</b>&emsp;Let’s play soccer on Wednesday!</div></div>
<p>曜日と遊びが伝われば、表現は違っても大丈夫。次は曜日の大文字と文末の記号を確認します。</p>
<h2>２枚目&emsp;カードを見せず、相手に聞いて約束する</h2>
<p>ふたりとも ○ なのは木曜日とテニス。曜日やスポーツを変えて、交代で聞きましょう。</p>
<div class="box wash en" style="margin-top:2mm">さそう&emsp;Let’s play tennis on Thursday!<br>伝える&emsp;We’re playing tennis on Thursday.</div>
<h2>数日後&emsp;下のカードだけを渡して、聞き取りと返事に挑戦</h2>
<p>お手本と台本は見せません。下の英文を、初めは通して、次は文ごとに区切って読みます。</p>
<div class="box" style="margin:2.3mm 0"><div class="en">Hi, it’s Mia. Let’s play basketball after school.<br>I’m busy on Monday. I’m free on Friday.<br>Are you free on Friday?</div></div>
<p><b>答え</b>&emsp;Friday と basketball。返事の例は “Yes, I am. Let’s play basketball on Friday!”<br>聞き取れたか、口で返せたか、書けたかを別々に見ます。次は苦手だったところだけ練習します。</p>
<div class="bottom">
<div class="cut">ここで切り取る&emsp;／&emsp;子どもに渡すカード</div>
<h2>ミアからの伝言を聞こう@NAME@</h2>
<p>あなたは月曜日も金曜日も空いています。ミアが遊べる曜日と、したいスポーツに ○ をつけよう。</p>
<div class="row box" style="margin:3mm 0"><span class="q">曜日&emsp; 月 ・ 水 ・ 金</span><span class="q">スポーツ&emsp; テニス ・ サッカー ・ バスケットボール</span></div>
<p><b>ミアに英語で返事をしよう。</b> 先に声に出して、遊ぶ内容と曜日が伝わるように書こう。</p>
@RULE@@RULE@
<div class="row small" style="margin-top:3mm"><span><i class="check"></i>聞き取れた</span><span><i class="check"></i>口で返せた</span><span><i class="check"></i>見ずに書けた</span><span><i class="check"></i>ヒントを使った</span></div>
</div>`;

const monday = `
<header><span class="brand">English Note</span><span class="tag">月曜&emsp;／&emsp;表現の練習</span>@NAME@</header>
<h1>遊びにさそう言い方を覚えよう</h1>
<p class="sub">声に出してから、うすい文字をなぞろう。次の行には自分で書こう。</p>
<h2><i>1</i>放課後、サッカーをしよう。</h2>
@TRACE@@RULE@
<h2><i>2</i>水曜日はあいているよ。</h2>
<div class="en box">I’m free on Wednesday.</div>
@RULE@
<h2><i>3</i>相手の予定を聞いてみよう。</h2>
<p class="en">Are you free on Friday?&emsp;—&emsp;Yes, I am. / No, I’m not.</p>
<p>金曜日を月曜日にかえて、質問を書こう。</p>
@RULE@
<h2><i>4</i>お手本をかくして、テニスにさそおう。</h2>
<p>「木曜日にテニスをしよう」と伝えてね。書けたら声に出して読もう。</p>
@RULE@
<div class="bottom"><div class="cut">ここで後ろに折る</div>
<div class="box wash en">Monday&emsp; /&emsp; Thursday&emsp; /&emsp; tennis&emsp; /&emsp; Let’s play … on … .</div></div>`;

const friday = `
<header><span class="brand">English Note</span><span class="tag">金曜&emsp;／&emsp;総合テスト</span>@NAME@</header>
<h1>新しい友だちと約束しよう</h1>
<p class="sub">お手本を見ずにやってみよう。最後に、書いた英文を声に出して読もう。</p>
<h2><i>1</i>単語&emsp;「土曜日」を英語で書こう。</h2>
@RULE@
<h2><i>2</i>語順&emsp;「月曜日はあいていますか」になるように並べよう。</h2>
<div class="en box">you&emsp; /&emsp; on Monday&emsp; /&emsp; Are&emsp; /&emsp; free&emsp; /&emsp; ?</div>
@RULE@
<h2><i>3</i>文の書きかえ&emsp;「火曜日はいそがしくない」と言おう。</h2>
<p class="en">I am busy on Tuesday.</p>
@RULE@
<h2><i>4</i>読解と返信&emsp;ソラの手紙を読んで、返事を書こう。</h2>
<div class="box letter"><b>Sora</b><div class="en">Let’s play basketball after school!<br>I’m free on Tuesday and Friday. When are you free?</div></div>
<p>あなたは火曜日にピアノの予定があります。金曜日は空いています。ふたりが遊べる曜日と、何をするかをソラに伝えよう。</p>
@RULE@@RULE@
<h2>まちがい直し</h2>
@RULE@
<div class="row small"><span>□ 曜日の大文字</span><span>□ 文末の記号</span><span>□ 曜日と遊びを伝えた</span></div>`;

const key = `
<header><span class="brand">English Note</span><span class="tag">週間セット&emsp;／&emsp;保護者・先生用</span></header>
<h1>放課後の約束&emsp;答えと見取り方</h1>
<p class="sub">言いたいことが伝わるかを先に確認します。別の表現も認め、最後に大文字と文末の記号を確認しましょう。</p>
<h2>月曜&emsp;表現の練習</h2>
<div class="box en">1&emsp;Let’s play soccer after school.<br>2&emsp;I’m free on Wednesday.<br>3&emsp;Are you free on Monday?<br>4&emsp;Let’s play tennis on Thursday!</div>
<h2>水曜&emsp;カードを使って会話</h2>
<p>ふたりとも空いているのは木曜日、共通して好きなのはテニスです。相手の情報を聞き取れたか、自分から質問したか、決まったことを伝えられたかを確認します。</p>
<div class="box wash en" style="margin-top:3mm">Let’s play tennis on Thursday!<br>We’re playing tennis on Thursday.</div>
<h2>金曜&emsp;総合テスト</h2>
<div class="box en">1&emsp;Saturday<br>2&emsp;Are you free on Monday?<br>3&emsp;I am not busy on Tuesday. / I’m not busy on Tuesday.<br>4&emsp;I’m free on Friday. Let’s play basketball!<br>&emsp;&emsp;または&emsp;Let’s play basketball on Friday!</div>
<p style="margin-top:4mm">火曜にピアノがあるので金曜を選びます。返事に金曜とバスケットボールの両方が入っているか確認しましょう。</p>
<h2>次に練習すること</h2>
<p>□ 曜日のつづり&emsp;&emsp;□ 疑問文の語順&emsp;&emsp;□ 否定文&emsp;&emsp;□ 予定を読んで答える</p>
<p style="margin-top:4mm">数日後、別の曜日と遊びでさそってみましょう。ヒントが必要だった表現を使って、自分で返事を作れるか確かめます。</p>`;

const activities = {
  reading,
  pair: pair('02&emsp;聞いて話す'),
  guide,
  monday,
  wednesday: pair('水曜&emsp;会話で応用'),
  friday,
  key,
};
export function activityPages(pack) {
  if (pack === 'week') return ['monday', 'wednesday', 'friday', 'key'];
  if (pack === 'all') return ['reading', 'pair', 'guide'];
  return [pack];
}

export function activityContent(id, showHeader, baseline) {
  const content = activities[id]
    .replaceAll('@RULE@', '<div class="activity-rule">' + baseline() + '</div>')
    .replaceAll(
      '@TRACE@',
      '<div class="activity-rule">' + baseline("Let's play soccer after school.") + '</div>'
    )
    .replaceAll(
      '@NAME@',
      showHeader
        ? '<span class="name">名前&emsp;&emsp;&emsp;&emsp;&emsp;&emsp;&emsp;日付&emsp;&emsp;／&emsp;&emsp;</span>'
        : ''
    );
  return '<div class="activity ' + id + '">' + content + '</div>';
}
