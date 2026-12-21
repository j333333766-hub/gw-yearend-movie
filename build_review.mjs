// 교과 선생님 검토용 사이트 만들기:  node build_review.mjs
//  → review/index.html (교과별 목록) + review/files/<key>.html (내려받아 AI로 고치는 단독 HTML)
// 고친 파일 반영: node import_review.mjs <받은 html 파일들>
import fs from 'fs';
const R = new URL('./review/', import.meta.url), F = new URL('./review/files/', import.meta.url);
fs.mkdirSync(F, { recursive: true });
export const DAYS = [
  { s: '체육', k: 'phoenix', d: '12. 22.(화)', file: '체육' },
  { s: '영어', k: 'enola', d: '12. 23.(수)', file: '영어' },
  { s: '국어', k: 'orion', d: '12. 28.(월)', file: '국어' },
  { s: '수학', k: 'hidden', d: '12. 29.(화) · 1학년만', file: '수학' },
  { s: '음악', k: 'vivo', d: '12. 30.(수) · 음악·미술', file: '음악미술', label: '음악·미술' },
  { s: '사회·역사', k: 'finale', d: '12. 31.(목)', file: '사회역사' },
  { s: '과학', k: 'ironman', d: '1. 4.(월)', file: '과학' },
  { s: '진로·도덕', k: 'mitchells', d: '1. 5.(화)', file: '진로도덕' },
  { s: '교양', k: 'august', d: '1. 6.(수)', file: '교양' },
];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SITE = 'https://j333333766-hub.github.io/gw-yearend-movie/';

// 단독 HTML 안에서 도는 화면 그리기·검사 코드(문자열로 넣음)
const RENDER = String.raw`
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GN = { match: '🃏 카드 짝 맞추기', cipher: '🔐 방탈출 자물쇠', sort: '🗂️ 분류하기', chain: '🔗 빈칸 사슬 잇기', adventure: '🧭 주인공이 되어 선택하기', rhythm: '🥁 리듬 따라 치기' };
function check(d, subj) {
  const E = [];
  if (!Array.isArray(d.quiz) || d.quiz.length !== 10) E.push('퀴즈는 정확히 10문제여야 해요 (지금 ' + ((d.quiz || []).length) + '문제)');
  (d.quiz || []).forEach((q, i) => {
    const n = '퀴즈 ' + (i + 1) + '번: ';
    if (!['ox', 'mc', 'order'].includes(q.t)) E.push(n + '종류(t)는 ox, mc, order 중 하나');
    if (!q.q) E.push(n + '질문(q)이 비었어요');
    if (q.t === 'ox' && typeof q.a !== 'boolean') E.push(n + 'O/X 정답(a)은 true 또는 false');
    if (q.t === 'mc' && (!Array.isArray(q.o) || q.o.length !== 4 || !(q.a >= 0 && q.a <= 3))) E.push(n + '보기(o)는 4개, 정답(a)은 0~3 번호');
    if (q.t === 'order' && (!Array.isArray(q.items) || q.items.length < 3 || new Set(q.items).size !== q.items.length)) E.push(n + '순서 카드(items)는 서로 다른 3개 이상');
  });
  const g = d.game || {};
  const G = {
    match: () => g.pairs?.length === 6 && new Set(g.pairs.flat()).size === 12 || '짝(pairs)은 정확히 6쌍, 12개 글자가 모두 달라야 해요',
    cipher: () => g.locks?.length >= 3 && g.locks.every(l => l.clue && l.answer) || '자물쇠(locks)는 3개 이상, 단서(clue)와 정답(answer) 필요',
    sort: () => g.bins?.length >= 2 && g.bins.length <= 3 && g.items?.length >= 6 && g.items.every(it => it.bin >= 0 && it.bin < g.bins.length) || '칸(bins) 2~3개, 카드(items) 6개 이상, 각 카드의 bin은 칸 번호(0부터)',
    chain: () => g.slots?.length >= 3 && g.parts?.length === g.slots.length && new Set([...g.parts, ...(g.decoys || [])]).size === g.parts.length + (g.decoys || []).length || '빈칸(slots)과 정답 카드(parts) 수가 같고, 함정(decoys)과 겹치면 안 돼요',
    adventure: () => g.scenes?.length >= 4 && g.scenes.every(s => s.choices?.filter(c => c.ok).length === 1) || '장면(scenes) 4개 이상, 장면마다 정답(ok:true) 선택지는 딱 1개',
    rhythm: () => g.patterns?.length >= 1 && g.patterns.every(p => /^[x.]{16}$/.test(p.steps)) || '리듬(steps)은 x와 . 으로 된 16칸',
  };
  if (!G[g.type]) E.push('게임 종류(type)를 알 수 없어요: ' + g.type); else { const r = G[g.type](); if (r !== true) E.push('게임: ' + r); }
  const sm = (d.subject || {})[subj];
  if (!sm) E.push(subj + ' 교과 미션이 없어요');
  else {
    (sm.items || []).forEach((q, i) => { const n = '교과 문제 ' + (i + 1) + '번: ';
      if (!['ox', 'mc', 'num'].includes(q.t)) E.push(n + '종류(t)는 ox, mc, num 중 하나');
      if (q.t === 'num' && typeof q.a !== 'number') E.push(n + '숫자 정답(a)은 따옴표 없는 숫자');
      if (q.t === 'mc' && (!Array.isArray(q.o) || q.o.length < 2 || !(q.a >= 0 && q.a < q.o.length))) E.push(n + '보기(o)와 정답 번호(a) 확인');
      if (q.t === 'ox' && typeof q.a !== 'boolean') E.push(n + 'O/X 정답(a)은 true 또는 false'); });
    const w = sm.write || {}; if (!w.q && !(w.parts?.length && w.parts.every(x => x.q))) E.push('생각 쓰기 질문(write)이 없어요');
  }
  return E;
}
function render(d, subj) {
  const qz = (d.quiz || []).map((q, i) => {
    let a = '';
    if (q.t === 'ox') a = '<div class="ans">정답: ' + (q.a ? '⭕ 맞다' : '❌ 틀리다') + '</div>';
    else if (q.t === 'mc') a = '<ol class="opts">' + (q.o || []).map((o, k) => '<li class="' + (k === q.a ? 'ok' : '') + '">' + esc(o) + (k === q.a ? ' ✔' : '') + '</li>').join('') + '</ol>';
    else a = '<div class="small">바른 순서:</div><ol class="opts">' + (q.items || []).map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>';
    return '<div class="item"><div class="qn">' + (i + 1) + '. <span class="tag">' + ({ ox: 'O/X', mc: '4지선다', order: '순서 맞추기' }[q.t] || q.t) + '</span> ' + esc(q.q) + '</div>' + a + (q.ex ? '<div class="ex">해설: ' + esc(q.ex) + '</div>' : '') + '</div>';
  }).join('');
  const g = d.game || {}; let gm = '';
  if (g.type === 'match') gm = '<table><tr><th>카드 1</th><th>짝 카드</th></tr>' + (g.pairs || []).map(p => '<tr><td>' + esc(p[0]) + '</td><td>' + esc(p[1]) + '</td></tr>').join('') + '</table>';
  if (g.type === 'cipher') gm = (g.locks || []).map((l, i) => '<div class="item"><div class="qn">🔒 자물쇠 ' + (i + 1) + '</div><div>' + esc(l.clue) + '</div><div class="ans">정답: ' + esc(l.answer) + ((l.accept || []).length ? ' <span class="small">(이것도 정답: ' + l.accept.map(esc).join(', ') + ')</span>' : '') + '</div>' + (l.hint ? '<div class="ex">💡 힌트: ' + esc(l.hint) + '</div>' : '') + (l.ok ? '<div class="ex">열렸을 때: ' + esc(l.ok) + '</div>' : '') + '</div>').join('');
  if (g.type === 'sort') gm = '<div class="small">칸: ' + (g.bins || []).map((b, k) => k + '=' + esc(b)).join(' · ') + '</div><table><tr><th>카드</th><th>들어갈 칸</th><th>까닭</th></tr>' + (g.items || []).map(it => '<tr><td>' + esc(it.text) + '</td><td>' + esc((g.bins || [])[it.bin]) + '</td><td>' + esc(it.why || '') + '</td></tr>').join('') + '</table>';
  if (g.type === 'chain') gm = '<table><tr><th>빈칸 이름</th><th>들어갈 카드</th></tr>' + (g.slots || []).map((s, k) => '<tr><td>' + esc(s) + '</td><td>' + esc((g.parts || [])[k]) + '</td></tr>').join('') + '</table><div class="small">함정 카드: ' + (g.decoys || []).map(esc).join(', ') + '</div>';
  if (g.type === 'adventure') gm = (g.scenes || []).map((s, i) => '<div class="item"><div class="qn">장면 ' + (i + 1) + '</div><div>' + esc(s.text) + '</div><ul class="opts">' + (s.choices || []).map(c => '<li class="' + (c.ok ? 'ok' : '') + '">' + esc(c.t) + (c.ok ? ' ✔' : '') + (c.fb ? '<div class="ex">→ ' + esc(c.fb) + '</div>' : '') + '</li>').join('') + '</ul></div>').join('');
  if (g.type === 'rhythm') gm = '<div class="small">빠르기 ' + (g.bpm || 90) + ' BPM · 16칸 중 x 칸에서 두드림</div>' + (g.patterns || []).map((p, i) => '<div class="item"><div class="qn">리듬 ' + (i + 1) + ' · ' + esc(p.name) + '</div><div class="steps">' + [...(p.steps || '')].map((c, k) => '<i class="' + (c === 'x' ? 'x' : '') + (k % 4 === 0 ? ' b' : '') + '"></i>').join('') + '</div><div class="small">' + esc(p.about || '') + '</div></div>').join('');
  const sm = (d.subject || {})[subj] || {};
  const si = (sm.items || []).map((q, i) => {
    let a = q.t === 'num' ? '<div class="ans">정답: ' + esc(q.a) + ' ' + esc(q.unit || '') + (q.tol ? ' (±' + q.tol + ' 허용)' : '') + '</div>'
      : q.t === 'ox' ? '<div class="ans">정답: ' + (q.a ? '⭕' : '❌') + '</div>'
      : '<ol class="opts">' + (q.o || []).map((o, k) => '<li class="' + (k === q.a ? 'ok' : '') + '">' + esc(o) + (k === q.a ? ' ✔' : '') + '</li>').join('') + '</ol>';
    return '<div class="item"><div class="qn">' + (i + 1) + '. <span class="tag">' + ({ ox: 'O/X', mc: '선택', num: '숫자 입력' }[q.t] || q.t) + '</span> ' + esc(q.q) + '</div>' + a + (q.hint ? '<div class="ex">💡 틀렸을 때 힌트: ' + esc(q.hint) + '</div>' : '') + (q.ex ? '<div class="ex">풀이: ' + esc(q.ex) + '</div>' : '') + '</div>';
  }).join('');
  const w = sm.write || {};
  const guide = gs => (gs || []).length ? '<ul class="guide">' + gs.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
  const wr = w.parts ? (w.q ? '<div>' + esc(w.q) + '</div>' : '') + w.parts.map((p, k) => '<div class="item"><div class="qn">' + (k + 1) + '. ' + esc(p.q) + '</div>' + guide(p.guide) + '</div>').join('') + '<div class="small">질문마다 ' + (w.min || 20) + '자 이상</div>'
    : '<div class="item"><div class="qn">' + esc(w.q) + '</div>' + guide(w.guide) + '<div class="small">' + (w.min || 50) + '자 이상</div></div>';
  const A = k => typeof ART === 'string' ? '<img class="art" src="' + ART + k + '.svg" alt="" onerror="this.remove()">' : '';
  return A('hero') + '<section><h2>① 영화 이해 퀴즈 <span class="small">10문제 중 7개 이상 맞히면 통과 · 문제 순서와 4지선다 보기는 학생 화면에서 섞여요</span></h2>' + qz + '</section>'
    + '<section><h2>② 게임 미션 · ' + esc(GN[g.type] || g.type) + '</h2>' + A('game') + '<div class="item"><div class="qn">' + esc(g.title) + '</div><div>' + esc(g.intro || '') + '</div></div>' + gm + '</section>'
    + '<section><h2>③ ' + esc(subj) + ' 미션 · ' + esc(sm.title || '') + '</h2>' + A('subj') + si + '<h3>✍️ 생각 쓰기</h3>' + wr + '</section>'
    + '<section><h2>④ 나의 감상 <span class="small">(모든 영화 공통)</span></h2><div class="item">별점 · 기억에 남는 대사나 장면 · 소감 30자 이상</div></section>';
}
`;
const CSS = `.art{width:100%;border-radius:14px;margin:8px 0;display:block}body{font-family:'Pretendard','맑은 고딕','Malgun Gothic',sans-serif;max-width:860px;margin:0 auto;padding:16px;color:#222;line-height:1.6;background:#fafafa}
h1{font-size:1.5rem;margin:.2em 0}h2{font-size:1.15rem;margin:0 0 .6em;color:#1a64b7}h3{font-size:1rem;margin:1em 0 .4em}
section,.box{background:#fff;border:1px solid #e3e3e3;border-radius:12px;padding:14px 16px;margin:14px 0}
.item{border-top:1px dashed #ddd;padding:8px 0}.qn{font-weight:700}.tag{display:inline-block;font-size:.75rem;background:#eef4fb;color:#1a64b7;border-radius:6px;padding:0 6px;margin-right:4px;vertical-align:1px}
.opts{margin:4px 0;padding-left:22px}.opts li.ok{color:#00843f;font-weight:700}.ans{color:#00843f;font-weight:700}.ex{color:#666;font-size:.92rem}.small{color:#777;font-size:.85rem;font-weight:400}
table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #ddd;padding:5px 8px;text-align:left;font-size:.95rem}th{background:#f3f6fa}
.steps{display:flex;gap:3px;margin:4px 0}.steps i{width:18px;height:18px;border:1px solid #ccc;border-radius:3px}.steps i.x{background:#f4731c}.steps i.b{border:2px solid #555}
.guide{margin:4px 0;padding-left:20px;color:#555;font-size:.92rem}.how{background:#fff8ec;border-color:#f8c37a}.how ol{padding-left:20px;margin:6px 0}
.ok-msg{background:#e9f8ef;border:1px solid #8fd3a8;color:#0b6b33;border-radius:10px;padding:10px 14px;font-weight:700}.bad{background:#fdecec;border:1px solid #f0a3a3;color:#a11;border-radius:10px;padding:10px 14px}
textarea{width:100%;box-sizing:border-box;height:200px;font-size:.9rem}button,.btn{display:inline-block;background:#1a64b7;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;text-decoration:none;font-size:.95rem}
.btn.g{background:#00a363}.btn.o{background:#f4731c}.btn.w{background:#fff;color:#1a64b7;border:1px solid #1a64b7}
@media print{.how,.noprint{display:none}}`;

function promptFor(t, subj, title) {
  return `첨부한 HTML 파일은 중학교 1·2학년이 영화 「${title}」를 본 뒤 휴대폰으로 하는 활동지예요. 저는 ${subj} 교사입니다.
아래 요청대로 고친 뒤, 고친 파일 전체를 HTML 파일로 다시 주세요.

[요청] (여기에 고치고 싶은 점을 써 주세요. 예: ③ 교과 문제 2번을 ○○ 내용으로 바꿔 주세요 / 생각 쓰기 질문을 ○○로 바꿔 주세요)

[지킬 규칙]
1. 고칠 곳은 <script type="application/json" id="activity-data"> 안의 JSON 데이터뿐이에요. 다른 HTML·CSS·자바스크립트는 그대로 두세요.
2. JSON 형식(키 이름, 따옴표, 쉼표)을 지켜 주세요. 퀴즈(quiz)는 정확히 10문제, 4지선다(mc)는 보기 4개, 정답 번호 a는 0부터 셉니다(첫 번째 보기 = 0).
3. O/X 정답은 true/false, 숫자 문제(num)의 정답 a는 따옴표 없는 숫자예요.
4. 중학교 1·2학년이 읽기 쉬운 말로, 영화에 실제로 나오는 내용만 써 주세요. 대사·가사는 아주 짧게만 인용해 주세요.
5. 고친 점은 JSON의 "review_memo"에 한두 문장으로 적어 주세요.`;
}

function fileHtml(day, d) {
  const title = d.title.replace(/\(.*\)/, '').trim();
  const data = { ...d, review_subject: day.s, review_memo: d.review_memo || '' };
  const json = JSON.stringify(data, null, 1).replace(/<\//g, '<\\/');
  const label = day.label || day.s;
  return `<!DOCTYPE html>
<!--
  [AI에게] 이 파일은 학생 웹 활동지의 내용 데이터입니다. 고칠 곳은 아래 id="activity-data" 인 script 태그 안의 JSON뿐입니다.
  화면은 그 JSON으로 저절로 그려지므로 HTML 본문이나 자바스크립트는 고치지 마세요. JSON 문법(따옴표·쉼표)을 꼭 지키고, 고친 점은 "review_memo"에 적으세요.
-->
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>[${esc(label)}] ${esc(title)} 활동지 검토</title><style>${CSS}</style></head><body>
<div class="small">구월중 2026 학년말 교과연계 프로그램 · 영화 활동지 검토용</div>
<h1>[${esc(label)}] 「${esc(d.title)}」 활동지</h1>
<div class="small">${esc(d.en)} · ${d.year} · ${d.min}분 · 상영 ${esc(day.d)} 4~6교시</div>
<div id="check"></div>
<div class="box how noprint"><b>✏️ 고치는 방법</b>
<ol>
<li><b>AI로 고치기(추천)</b>: 이 파일을 ChatGPT·Gemini·Claude 등에 올리고, 아래 [AI에게 보낼 글]을 복사해 [요청] 칸만 바꿔 보내요.</li>
<li>AI가 준 HTML 파일을 내려받아 <b>더블클릭해 열어 보세요.</b> 맨 위에 <b>✅ 형식 검사 통과</b>가 보이면 잘 고쳐진 거예요. ⚠가 보이면 그 문장을 AI에게 그대로 보여 주고 다시 고쳐 달라고 해요.</li>
<li>고친 파일을 <b>아이스톡 쪽지로 조창현에게 회신</b>해 주세요(파일 이름은 바꾸지 않아도 돼요). 받은 뒤 학생 사이트에 반영합니다.</li>
<li>AI 없이 고칠 점만 알려 주셔도 돼요: 쪽지에 "퀴즈 3번 ○○로 바꿔 주세요"처럼 적어 주세요.</li>
</ol>
<b>[AI에게 보낼 글]</b> <button onclick="navigator.clipboard.writeText(document.getElementById('pr').value).then(()=>this.textContent='복사됨 ✔')">복사하기</button>
<textarea id="pr" readonly>${esc(promptFor('', label, title))}</textarea>
<div class="small mt">학생 화면으로 직접 해 보기: <a href="${SITE}act/?m=${day.k}&amp;s=${encodeURIComponent(day.s)}" target="_blank">${SITE}act/?m=${day.k}</a> (상영일 전에는 '선생님 미리 보기'에 대시보드 비밀번호)</div>
</div>
<div class="box"><b>📌 한 줄 소개(영화 카드):</b> ${esc(d.hook || '')}${data.review_memo ? `<div class="mt"><b>📝 고친 점(review_memo):</b> <span id="memo"></span></div>` : ''}</div>
<div id="view"></div>
<script type="application/json" id="activity-data">
${json}
</script>
<script>
const ART = 'https://j333333766-hub.github.io/gw-yearend-movie/act/art/${day.k}-';
${RENDER}
(function () {
  const box = document.getElementById('check'); let d;
  try { d = JSON.parse(document.getElementById('activity-data').textContent); }
  catch (e) { box.innerHTML = '<div class="bad">⚠ 데이터(JSON) 문법 오류: ' + esc(e.message) + '<br>AI에게 "JSON 문법 오류를 고쳐 줘"라고 이 문장과 함께 보내 주세요.</div>'; return; }
  const subj = d.review_subject || ${JSON.stringify(day.s)};
  const E = check(d, subj);
  box.innerHTML = E.length ? '<div class="bad">⚠ 형식 검사에서 고칠 점 ' + E.length + '개<ul>' + E.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>이 목록을 AI에게 보여 주고 고쳐 달라고 해 주세요.</div>' : '<div class="ok-msg">✅ 형식 검사 통과 — 이대로 학생 사이트에 넣을 수 있어요</div>';
  const m = document.getElementById('memo'); if (m) m.textContent = d.review_memo;
  document.getElementById('view').innerHTML = render(d, subj);
})();
</script></body></html>`;
}

const cards = [];
for (const day of DAYS) {
  const d = JSON.parse(fs.readFileSync(new URL(`./act/data/${day.k}.json`, import.meta.url), 'utf8'));
  fs.writeFileSync(new URL(day.k + '.html', F), fileHtml(day, d));
  const title = d.title.replace(/\(.*\)/, '').trim();
  const dl = `활동지_${day.file}_${title.replace(/[\s:,]/g, '')}.html`;
  cards.push(`<div class="card"><img src="../posters/${day.k}.jpg" alt=""><div><div class="small">${esc(day.d)}</div><h2>${esc(day.label || day.s)}</h2><div><b>「${esc(d.title)}」</b> <span class="small">${d.min}분</span></div>
  <div class="row"><a class="btn w" href="files/${day.k}.html" target="_blank">👀 활동지 보기</a> <a class="btn g" href="files/${day.k}.html" download="${esc(dl)}">⬇ HTML 내려받기</a> <a class="btn o" href="../act/?m=${day.k}&amp;s=${encodeURIComponent(day.s)}" target="_blank">📱 학생 화면</a></div></div></div>`);
}
fs.writeFileSync(new URL('index.html', R), `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>교과별 영화 활동지 검토</title>
<style>${CSS}.card{display:flex;gap:14px;background:#fff;border:1px solid #e3e3e3;border-radius:12px;padding:12px;margin:10px 0}.card img{width:84px;height:120px;object-fit:cover;border-radius:8px}.card h2{margin:.1em 0}.row{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px}</style></head><body>
<h1>🎬 학년말 교과연계 영화 활동지 — 교과별 검토</h1>
<div class="box how"><b>선생님께</b>
<ol><li>우리 교과의 <b>[👀 활동지 보기]</b>로 퀴즈·게임·교과 미션을 정답과 함께 확인해요.</li>
<li>고치고 싶으면 <b>[⬇ HTML 내려받기]</b> → ChatGPT·Gemini·Claude 등 AI에 파일을 올리고, 파일 안 [AI에게 보낼 글]을 복사해 고칠 점을 적어 보내요.</li>
<li>AI가 준 파일을 열어 맨 위 <b>✅ 형식 검사 통과</b>를 확인한 뒤, <b>아이스톡 쪽지로 조창현에게 회신</b>해 주세요.</li>
<li>고칠 점을 쪽지 글로만 보내 주셔도 됩니다.</li></ol>
<div class="small">학생 화면은 상영 당일 14:00부터 열려요. 그 전에는 [📱 학생 화면]의 '선생님 미리 보기'로 해 볼 수 있어요.</div></div>
${cards.join('\n')}
<p class="small">구월중학교 교무기획부 · 2026 학년말 교과연계 프로그램</p></body></html>`);
console.log('검토 사이트', DAYS.length, '편 → review/');
