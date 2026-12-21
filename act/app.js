/* 구월중 학년말 영화 감상 미션 — 학생 화면 엔진
   데이터: data/list.json, data/<key>.json  /  기록: config.js 의 GAS_URL 로 보냄 */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const P = window.PASS || { quiz: 7, writeMin: 50, quoteMin: 5, reviewMin: 30 };
const SUBJ_ORDER = ['체육', '과학', '음악', '영어', '사회·역사', '수학', '국어', '미술', '진로·도덕', '교양'];
const STORE = 'gwm1';
const qs = new URLSearchParams(location.search);
const S = { list: [], m: null, key: '', subj: '', who: null, p: null, token: '', preview: false, closeT: [] };

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => String(s || '').toLowerCase().replace(/[\s\-.,·'"!?~()[\]{}:;/]/g, '');
const chars = s => String(s || '').replace(/\s/g, '').length;
const uniq = s => new Set(String(s || '').replace(/\s/g, '')).size;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

function toast(msg, ms = 1800) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
function xpFly(n, el) {
  const r = (el || app).getBoundingClientRect(); const d = document.createElement('div');
  d.className = 'xpfly'; d.textContent = '+' + n + ' XP'; d.style.left = (r.left + r.width / 2 - 30) + 'px'; d.style.top = (r.top + 10) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
}
function guide(ch, text) { const img = { read: 'ch-read', walk: 'ch-walk', write: 'ch-write' }[ch] || 'ch-read'; const c = { read: 't-read', walk: 't-walk', write: 't-write' }[ch]; return `<div class="guide ${c}"><img src="img/${img}.png" alt=""><div class="bub">${text}</div></div>`; }
/* 영화별 일러스트(art/<key>-<kind>.svg). 파일이 없으면 저절로 숨김 */
function art(kind, cls) { return S.m ? `<figure class="art ${cls || ''}"><img src="art/${esc(S.m.key)}-${kind}.svg" alt="" loading="lazy" onerror="this.parentNode.remove()"></figure>` : ''; }
function top(title, sub) { $('#hTitle').textContent = title; $('#hSub').textContent = sub; document.title = title + ' — 영화 감상 미션'; }
window.scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

/* ---------- 효과음·글자 크기 ---------- */
let sfxAc = null, muted = !!load('gwm1:mute', false);
function sfx(kind) {
  if (muted) return;
  try {
    const a = sfxAc || (sfxAc = new (window.AudioContext || window.webkitAudioContext)()); a.resume();
    const notes = { ok: [[660, 0], [990, .09]], no: [[220, 0], [180, .12]], win: [[523, 0], [659, .1], [784, .2], [1047, .3]], tap: [[880, 0]] }[kind] || [];
    notes.forEach(([f, d]) => { const t = a.currentTime + d, o = a.createOscillator(), g = a.createGain(); o.type = kind === 'no' ? 'square' : 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(kind === 'no' ? .05 : .12, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .2); });
  } catch (e) {}
}
function setupTools() {
  const fz = $('#fsz'), sd = $('#snd');
  if (load('gwm1:big', false)) document.documentElement.classList.add('big');
  if (fz) fz.onclick = () => { const on = document.documentElement.classList.toggle('big'); save('gwm1:big', on); fz.textContent = on ? '가-' : '가+'; };
  if (fz && document.documentElement.classList.contains('big')) fz.textContent = '가-';
  if (sd) { sd.textContent = muted ? '🔇' : '🔊'; sd.onclick = () => { muted = !muted; save('gwm1:mute', muted); sd.textContent = muted ? '🔇' : '🔊'; if (!muted) sfx('ok'); }; }
}

/* ---------- 진행 저장 ---------- */
const pkey = () => `${STORE}:${S.key}:${S.subj}:${S.who.g}-${S.who.c}-${S.who.n}`;
function newProgress() { return { quiz: { best: 0, tries: 0 }, game: { done: false, mistakes: 0 }, subj: { done: false, items: 0, write: '' }, ref: { done: false, stars: 0, quote: '', review: '' }, xp: 0, badges: [], passed: false, at: Date.now() }; }
function persist() { if (!S.preview) save(pkey(), S.p); }
function addXp(n, el) { S.p.xp += n; persist(); xpFly(n, el); }
function badge(id) { if (!S.p.badges.includes(id)) { S.p.badges.push(id); S.p.xp += 10; persist(); const b = BADGES.find(x => x.id === id); if (b) { toast('배지 획득! ' + b.i + ' ' + b.t + ' +10 XP', 2200); sfx('win'); } } }
const BADGES = [
  { id: 'perfect', i: '🎯', t: '만점 관객', d: '이해 퀴즈 10개 모두 정답' },
  { id: 'oneshot', i: '⚡', t: '한 번에 클리어', d: '게임 미션을 실수 없이' },
  { id: 'brain', i: '🧠', t: '교과 박사', d: '교과 문제를 한 번에 모두 정답' },
  { id: 'writer', i: '✍️', t: '꼼꼼한 글쓴이', d: '교과 생각 쓰기 100자 이상' },
  { id: 'critic', i: '⭐', t: '영화 평론가', d: '감상 소감 80자 이상' },
  { id: 'pass', i: '🏆', t: '미션 완료', d: '네 단계 모두 통과' }
];
const LEVELS = [[0, '새내기 관객'], [60, '열혈 관객'], [130, '영화 탐정'], [210, '영화 평론가'], [300, '명예 감독']];
function level(xp) { let i = 0; LEVELS.forEach((l, k) => { if (xp >= l[0]) i = k; }); const next = LEVELS[i + 1]; return { name: LEVELS[i][1], i, pct: next ? Math.round((xp - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) * 100) : 100, next: next ? next[0] - xp : 0 }; }

/* ---------- 기록 보내기 (Apps Script) ---------- */
const QKEY = STORE + ':queue';
function summary(stage) {
  const p = S.p, m = S.m;
  return { action: 'save', token: S.token, movie: S.key, title: m.title, subject: S.subj, grade: S.who.g, cls: S.who.c, no: S.who.n, name: S.who.name,
    stage, quiz: p.quiz.best, quizTries: p.quiz.tries, game: p.game.done ? 1 : 0, gameMistakes: p.game.mistakes, subj: p.subj.done ? 1 : 0,
    write: p.subj.write, stars: p.ref.stars, quote: p.ref.quote, review: p.ref.review, xp: p.xp, badges: p.badges.join(' '), pass: p.passed ? 1 : 0, client: Date.now() };
}
function send(stage) {
  if (!S.who || S.preview) return;
  const q = load(QKEY, []).filter(x => !(x.movie === S.key && x.subject === S.subj && x.grade === S.who.g && x.cls === S.who.c && x.no === S.who.n));
  q.push(summary(stage)); save(QKEY, q); flush();
}
let flushing = false;
async function flush() {
  const net = $('#net');
  if (!window.GAS_URL) { if (net) net.textContent = '(시험 모드: 기록 서버 미연결)'; return; }
  if (flushing) return; flushing = true;
  let q = load(QKEY, []);
  try {
    while (q.length) {
      const r = await fetch(window.GAS_URL, { method: 'POST', body: JSON.stringify(q[0]) });
      const j = await r.json();
      if (!j.ok && !['auth', 'closed', 'who'].includes(j.error)) throw new Error(j.error || 'fail');
      if (!j.ok) toast(j.error === 'closed' ? '작성 시간이 끝나 저장되지 않았어요.' : '비밀번호 확인이 풀려 저장되지 않았어요. 처음 화면에서 다시 들어와 주세요.', 4000);
      const sent = q[0]; q = load(QKEY, []).filter(x => JSON.stringify(x) !== JSON.stringify(sent)); save(QKEY, q); // 보내는 사이 새로 들어온 기록은 남김
    }
    if (net) net.textContent = '기록 저장됨 ✔';
  } catch (e) {
    if (net) net.textContent = '기록 전송 대기(' + load(QKEY, []).length + ') — 인터넷이 되면 자동으로 보내요';
    setTimeout(() => { flushing = false; flush(); }, 15000); return;
  }
  flushing = false;
}
window.addEventListener('online', flush);

/* ---------- 화면 1: 영화 고르기 ---------- */
/* 선생님들이 정한 영화(결정된 영화)만 상영 날짜 순으로 보여 줌. 서버에 못 닿으면 전체 목록 */
let chosenCache = null;
const KST = () => { const d = new Date(Date.now() + 9 * 3600000); return [d.getUTCMonth() + 1, d.getUTCDate()]; };
const md = s => { const x = String(s || '').match(/(\d{1,2})\s*[./월]\s*(\d{1,2})/); return x ? [+x[1], +x[2]] : null; };
const ord = a => a ? (a[0] >= 3 ? a[0] : a[0] + 12) * 100 + a[1] : 9999;
async function home() {
  top('영화 감상 미션', '구월중 학년말 교과연계 프로그램 · 우리 반이 본 영화를 골라요');
  app.innerHTML = '<p class="center small mt2">영화 목록을 불러오는 중…</p>';
  let list = [];
  try {
    if (!chosenCache) { const j = await (await fetch(window.GAS_URL + '?action=chosen')).json(); chosenCache = (j.ok ? j.decided || [] : []).map(d => d.key ? d : { ...d, key: (S.list.find(m => m.title === d.title) || {}).key || '' }); } // 서버 후보 목록에 없는 영화는 키가 비어 오므로 제목으로 찾는다
    list = chosenCache.filter(d => d.key && S.list.some(m => m.key === d.key)).sort((a, b) => ord(md(a.date)) - ord(md(b.date)));
  } catch (e) {}
  const today = KST(), isToday = d => { const x = md(d.date); return x && x[0] === today[0] && x[1] === today[1]; };
  const card = (m, d) => `<a class="mcard${d && isToday(d) ? ' today' : ''}" href="?m=${encodeURIComponent(m.key)}${d ? '&s=' + encodeURIComponent(d.subject) : ''}">${d && isToday(d) ? '<div class="todaytag">오늘 상영</div>' : ''}<img src="../posters/${esc(m.key)}.jpg" alt="" loading="lazy"><div class="mt-t">${esc(m.title)}</div><div class="mt-s">${d ? `<b>${esc(d.date || '')}</b> · ${esc(d.subject)}` : `${esc(m.subjects.join(' · '))} · ${m.min}분`}</div></a>`;
  const rows = list.length ? list.map(d => card(S.list.find(m => m.key === d.key), d)) : S.list.map(m => card(m, null));
  app.innerHTML = guide('read', '오늘 <b>우리 반이 본 영화</b>를 골라 주세요! 영화를 <b>다 본 뒤에</b> 시작해요.') +
    `<style>.mcard.today{outline:4px solid #f4731c;position:relative}.todaytag{position:absolute;top:6px;left:6px;background:#f4731c;color:#fff;font-weight:800;font-size:.8rem;padding:2px 8px;border-radius:999px;z-index:1}</style>
    <div class="mgrid">${rows.join('')}</div>`;
}

/* ---------- 화면 2: 시작(학생 정보) ---------- */
/* 서버에 묻기. 14시에 한꺼번에 몰리면 잠깐 실패할 수 있어 시간 간격을 두고 다시 시도 */
async function ask(body, onWait) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(window.GAS_URL + (body.action === 'open' ? '?action=open&m=' + encodeURIComponent(body.movie) : ''), body.action === 'open' ? { cache: 'no-store' } : { method: 'POST', body: JSON.stringify(body) });
      const j = await r.json(); if (!j.ok && /^(Error|Exception)/.test(j.error || '')) throw new Error(j.error); return j;
    } catch (e) {
      if (k >= 7) throw e;
      if (onWait) onWait();
      await new Promise(z => setTimeout(z, 800 + Math.random() * 1500 * (k + 1)));
    }
  }
}
const hh = h => h >= 24 ? '자정(24:00)' : String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round(h % 1 * 60)).padStart(2, '0');
const filmHead = m => `<div class="row" style="align-items:flex-start;gap:16px">
      <img src="../posters/${esc(m.key)}.jpg" alt="" style="flex:0 0 110px;max-width:110px;border-radius:10px;box-shadow:0 3px 10px rgba(0,0,0,.15)">
      <div><h2>${esc(m.title)}</h2><div class="small">${esc(m.en)} · ${m.year} · ${m.min}분</div>
      <p style="font-weight:800;font-size:1.05rem;margin:10px 0 0">${esc(m.hook || '')}</p></div>
    </div>`;
function stopClock() { S.closeT.forEach(clearTimeout); S.closeT = []; }

async function start() {
  const m = S.m; stopClock(); S.who = null; S.token = ''; S.preview = false;
  top(m.title, m.subjects.join(' · ') + ' 연계 영화 감상 미션');
  app.innerHTML = '<p class="center small mt2">작성 시간을 확인하는 중…</p>';
  let op;
  try { op = await ask({ action: 'open', movie: S.key }, () => { app.innerHTML = '<p class="center small mt2">접속이 많아 기다리는 중이에요. 화면을 닫지 마세요…</p>'; }); }
  catch (e) { app.innerHTML = '<div class="err mt2">서버에 연결하지 못했어요. 인터넷을 확인하고 새로 고침해 주세요.</div>'; return; }
  if (op.state !== 'undecided' || qs.get('test')) return form(op); // 등록·로그인은 언제든. 작성 시간이 아니면 로그인 뒤 안내
  closed(op);
}
/* 작성 시간이 아닐 때. 아직 정해지지 않은 영화는 선생님이 고를 수 있게 기록 없는 미리 보기를 열어 둠 */
function closed(op, note) {
  const m = S.m, und = op.state === 'undecided'; stopClock(); S.who = null; S.token = '';
  top(m.title, und ? '미리 보기' : '작성 시간이 아니에요');
  const msg = und ? '아직 상영 날짜가 정해지지 않은 영화예요.<br><span class="small">미리 보기로 해 볼 수 있지만 기록은 남지 않아요.</span>'
    : op.state === 'before' ? `이 활동지는 <b>${esc(op.date)} ${hh(op.from)}</b>에 열려요.<br><span class="small">상영 당일 ${hh(op.from)}부터 ${hh(op.to)}까지 쓸 수 있어요.</span>`
    : `작성 시간이 끝났어요.<br><span class="small">이 활동지는 ${esc(op.date)} ${hh(op.from)}부터 ${hh(op.to)}까지 쓸 수 있었어요.</span>`;
  app.innerHTML = art('hero', 'hero') + `<div class="panel peek t-read mt">${filmHead(m)}
    ${note ? `<div class="guidebox mt2" style="text-align:center;font-weight:800">${esc(note)}</div>` : ''}<div class="guidebox mt2" id="closed" style="text-align:center;font-size:1.1rem">${und ? '🎬' : '⏰'} ${msg}</div>
    ${und ? '<button class="btn block mt2" id="pv">미리 보기 ▶</button>' : `<details class="mt2"><summary class="small" style="cursor:pointer">선생님 미리 보기</summary><div class="row mt"><input class="field" id="tc" type="password" placeholder="대시보드 비밀번호" autocomplete="off"><button class="btn" id="pv" style="flex:0 0 auto">열기</button></div></details>`}
    <div id="err"></div><div class="center mt"><a href="./" class="small">← 다른 영화 고르기</a></div></div>`;
  $('#pv').onclick = async () => {
    if (!und) {
      $('#pv').disabled = true; let j; try { j = await ask({ action: 'preview', code: $('#tc').value.trim() }); } catch (e) { j = {}; }
      $('#pv').disabled = false;
      if (!j.ok) { $('#err').innerHTML = `<div class="err">${j.error === 'code' ? '비밀번호가 맞지 않아요.' : '서버에 연결하지 못했어요.'}</div>`; return; }
    }
    S.preview = true; S.who = { g: 0, c: 0, n: 0, name: '미리 보기' };
    S.subj = m.subjects.includes(op.subject) ? op.subject : m.subjects.includes(qs.get('s')) ? qs.get('s') : m.subjects[0];
    S.p = newProgress(); map();
  };
  if (op.state === 'before' && op.wait < 6 * 3600000) S.closeT.push(setTimeout(start, op.wait + 500 + Math.random() * 8000)); // 열리는 시각에 저절로 열림(한꺼번에 몰리지 않게 조금씩 다르게)
}
function startClock(left) {
  stopClock();
  if (left > 600000) S.closeT.push(setTimeout(() => toast('⏰ 작성 시간이 10분 남았어요. 쓰던 글을 제출해 주세요.', 6000), left - 600000));
  S.closeT.push(setTimeout(start, left + 1000));
}

function form(op) {
  const m = S.m, last = load(STORE + ':who', {});
  const fixedSubj = m.subjects.includes(op.subject) ? op.subject : qs.get('s') && m.subjects.includes(qs.get('s')) ? qs.get('s') : (m.subjects.length === 1 ? m.subjects[0] : '');
  const cls = window.CLASSES || 12;
  app.innerHTML = art('hero', 'hero') + `<div class="panel peek t-read mt">${filmHead(m)}
    <div class="guidebox mt"><b>이렇게 해요</b><ol style="margin:6px 0 0;padding-left:20px">
      <li>① <b>영화 이해 퀴즈</b> 10문제 — ${P.quiz}개 이상 맞히면 통과</li>
      <li>② <b>게임 미션</b> — 끝까지 해결하면 통과</li>
      <li>③ <b>교과 미션</b> — 문제를 풀고 ${fixedSubj && ((m.subject[fixedSubj] || {}).write || {}).parts ? `질문 ${m.subject[fixedSubj].write.parts.length}가지에 내 생각을 ${m.subject[fixedSubj].write.min || 20}자 이상씩 쓰기` : `내 생각을 ${P.writeMin}자 이상 쓰기`}</li>
      <li>④ <b>나의 감상</b> — 별점, 기억에 남는 대사, 소감</li></ol>
      <div class="small" style="margin-top:6px">네 단계를 다 하면 <b>🏆 통과</b>! ${op.state === 'open' ? `<b>오늘 ${hh(op.to)}까지</b> 쓸 수 있고` : `<b>${esc(op.date || '')} ${hh(op.from)}~${hh(op.to)}</b>에 쓸 수 있어요(지금은 등록·로그인만 돼요). 그때`}, 중간에 꺼져도 비밀번호를 넣으면 이어서 할 수 있어요.</div></div>
    <div id="w1"><span class="lbl">나는 누구인가요?</span>
    <div class="who">
      <select class="field" id="g" aria-label="학년"><option value="">학년</option>${[1, 2, 3].map(i => `<option ${last.g == i ? 'selected' : ''}>${i}</option>`).join('')}</select>
      <select class="field" id="c" aria-label="반"><option value="">반</option><option ${last.c === 0 ? 'selected' : ''} value="0">0</option>${Array.from({ length: cls }, (_, i) => `<option ${last.c == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
      <select class="field" id="n" aria-label="번호"><option value="">번호</option><option ${last.n === 0 ? 'selected' : ''} value="0">0</option>${Array.from({ length: 40 }, (_, i) => `<option ${last.n == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
    </div>
    <div id="nmbox" class="mt" style="font-size:1.15rem;font-weight:800;min-height:1.6em"></div>
    <input class="field mt" id="name" placeholder="이름" maxlength="10" autocomplete="off" value="${esc(last.name || '')}" style="display:none">
    ${fixedSubj ? '' : `<span class="lbl">어느 교과 시간에 봤나요?</span><div class="row" id="subjs">${m.subjects.map(s => `<button class="btn ghost" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}</div>
    <div id="w2"></div>
    <div id="err"></div>
    <button class="btn block orange mt2" id="go" style="font-size:1.15rem;padding:16px">다음 ▶</button>
    <div class="center mt"><a href="./" class="small">← 다른 영화 고르기</a></div></div>`;
  let subj = fixedSubj, w = null, reg = false, rosterName = '', rosterOn = null;
  /* 학년·반·번호를 고르면 명렬표에서 이름을 찾아 보여 줌(명렬표가 비어 있으면 이름 칸) */
  const lookup = async () => {
    const g = $('#g').value, c = $('#c').value, n = $('#n').value, box = $('#nmbox'); rosterName = '';
    if (!g || c === '' || n === '') { box.textContent = ''; return; }
    box.innerHTML = '<span class="small">이름을 찾는 중…</span>';
    let j; try { j = await (await fetch(window.GAS_URL + '?action=name&grade=' + g + '&cls=' + c + '&no=' + n, { cache: 'no-store' })).json(); } catch (e) { j = { ok: false }; }
    if (g !== $('#g').value || c !== $('#c').value || n !== $('#n').value) return;
    if (!j.ok) { box.innerHTML = '<span class="small">이름을 불러오지 못했어요. 이름을 직접 써 주세요.</span>'; rosterOn = false; $('#name').style.display = ''; return; }
    rosterOn = j.roster || !!j.name;
    if (j.name) { rosterName = j.name; box.innerHTML = `👤 ${esc(j.name)} <span class="small" style="font-weight:400">맞으면 다음을 눌러요</span>`; $('#name').style.display = 'none'; }
    else if (rosterOn) { box.innerHTML = '<span class="small">명렬표에 없는 번호예요. 번호가 맞다면 이름을 직접 써 주세요.</span>'; $('#name').style.display = ''; $('#name').value = ''; }
    else { box.textContent = ''; $('#name').style.display = ''; }
  };
  ['#g', '#c', '#n'].forEach(id => $(id).onchange = lookup); lookup();
  const go = $('#go'), er = t => { $('#err').innerHTML = t ? `<div class="err">${t}</div>` : ''; };
  const busy = on => { go.disabled = on; if (on) { go.dataset.t = go.textContent; go.textContent = '확인하는 중…'; } else if (go.dataset.t) go.textContent = go.dataset.t; };
  const call = async b => { busy(true); er(''); try { return await ask(b, () => { go.textContent = '접속이 많아 기다리는 중…'; }); } catch (e) { return { ok: false, error: 'net' }; } finally { busy(false); } };
  const why = j => ({ othername: '이 번호는 다른 이름으로 이미 쓰고 있어요. 학년·반·번호와 이름을 다시 확인하고, 맞다면 선생님께 말씀드리세요.', badpin: `비밀번호가 달라요. ${j.remain}번 더 해 볼 수 있어요. 잊었다면 선생님께 말씀드리세요.`, taken: '이 번호는 방금 비밀번호가 만들어졌어요. 처음부터 다시 해 주세요.', locked: '비밀번호를 5번 틀렸어요. 3분 뒤에 다시 해 주세요.', unregistered: '비밀번호가 초기화됐어요. 처음부터 다시 해 주세요.', pin: '비밀번호는 숫자 4자리예요.', noroster: '명렬표에 없는 번호예요. 학년·반·번호를 다시 확인해 주세요.', who: '학년·반·번호를 다시 골라 주세요.', name: '이름을 써 주세요.', net: '서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.' })[j.error] || '잠시 뒤 다시 해 주세요.';
  app.querySelectorAll('#subjs button').forEach(b => b.onclick = () => { subj = b.dataset.s; app.querySelectorAll('#subjs button').forEach(x => x.className = 'btn ' + (x === b ? 'green' : 'ghost')); });
  const step1 = () => { w = null; $('#w1').style.display = ''; $('#w2').innerHTML = ''; go.textContent = '다음 ▶'; er(''); };
  const step2 = () => {
    const pin = (id, t) => `<input class="field mt pin" id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="${t}" placeholder="${t}" style="text-align:center;font-size:1.3rem">`;
    $('#w1').style.display = 'none';
    $('#w2').innerHTML = `<span class="lbl">${w.g}학년 ${w.c}반 ${w.n}번 ${esc(w.name)} <a href="#" id="bk1" class="small">내가 아니에요</a></span>` + (reg
      ? `<div class="small">지난번에 만든 비밀번호 4자리를 넣어 주세요.</div>${pin('p1', '비밀번호 4자리')}`
      : `<div class="guidebox"><b>처음 왔네요! 비밀번호 4자리를 만들어요.</b><br>다음에 들어올 때, 다른 영화 활동지를 쓸 때도 이 비밀번호를 써요. 꼭 기억하고, 친구에게 알려 주지 마세요.</div>${pin('p1', '새 비밀번호 4자리')}${pin('p2', '한 번 더 넣기')}`);
    go.textContent = '미션 시작 ▶';
    app.querySelectorAll('.pin').forEach(x => { x.oninput = () => { x.value = x.value.replace(/\D/g, ''); }; x.onkeydown = e => { if (e.key === 'Enter' && !go.disabled) go.click(); }; });
    $('#bk1').onclick = e => { e.preventDefault(); step1(); }; $('#p1').focus();
  };
  go.onclick = async () => {
    if (!w) {
      const v = { g: +$('#g').value, c: $('#c').value === '' ? NaN : +$('#c').value, n: $('#n').value === '' ? NaN : +$('#n').value, name: rosterName || $('#name').value.replace(/\s/g, '') };
      const bad = !v.g || isNaN(v.c) || isNaN(v.n) ? '학년·반·번호를 골라 주세요.' : v.name.length < 2 ? '이름을 써 주세요.' : !subj ? '교과를 골라 주세요.' : '';
      if (bad) return er(bad);
      const j = await call({ action: 'who', movie: S.key, grade: v.g, cls: v.c, no: v.n, name: v.name });
      if (j.error === 'closed') return closed(j);
      if (!j.ok) return er(why(j));
      w = v; reg = j.registered; return step2();
    }
    const p1 = $('#p1').value;
    if (!/^\d{4}$/.test(p1)) return er('비밀번호는 숫자 4자리예요.');
    if (!reg && $('#p2').value !== p1) return er('두 비밀번호가 서로 달라요. 다시 넣어 주세요.');
    const j = await call({ action: 'login', create: !reg, movie: S.key, subject: subj, grade: w.g, cls: w.c, no: w.n, name: w.name, pin: p1 });
    if (j.error === 'closed') return closed(j);
    if (!j.ok) { if (j.error === 'unregistered' || j.error === 'taken') step1(); else $('#p1').value = ''; return er(why(j)); }
    save(STORE + ':who', w);
    if (j.open === false) { closed(j.op || op, j.created ? '✅ 등록됐어요! 만든 비밀번호를 꼭 기억하세요.' : '✅ 로그인됐어요.'); return; }
    S.who = w; S.subj = subj; S.token = j.token;
    const local = j.created ? null : load(pkey(), null); // 비밀번호를 새로 만든 학생은 기기에 남은 남의 기록을 이어받지 않음
    S.p = local || newProgress();
    if (j.saved && (!local || j.saved.xp > local.xp)) S.p = fromServer(j.saved);
    persist(); startClock(j.left); if (!checkPass()) map(); // 네 단계를 다 했는데 통과 기록 전에 끊긴 학생은 바로 통과
  };
}
/* 다른 기기에서 하던 기록 이어받기 */
function fromServer(v) {
  const p = newProgress();
  p.quiz = { best: v.quiz, tries: v.tries }; p.game = { done: v.game, mistakes: v.mistakes };
  p.subj = { done: v.subj, items: 0, write: v.write };
  const w = (S.m.subject[S.subj] || {}).write; if (w && w.parts && v.write) p.subj.parts = v.write.split(/(?:^|\n)\d\) /).slice(1);
  p.ref = { done: v.stars > 0 && !!v.review, stars: v.stars, quote: v.quote, review: v.review };
  p.xp = v.xp; p.badges = v.badges; p.passed = v.passed; return p;
}

/* ---------- 화면 3: 진행 지도 ---------- */
function map() {
  const p = S.p, m = S.m, lv = level(p.xp);
  top(m.title, S.preview ? `미리 보기(기록 안 됨) · ${S.subj} 연계` : `${S.who.g}학년 ${S.who.c}반 ${S.who.n}번 ${S.who.name} · ${S.subj} 연계`);
  const st = [
    { k: 'quiz', ch: 't-read', n: '1', t: '영화 이해 퀴즈', d: p.quiz.best ? `최고 ${p.quiz.best}/10 · ${P.quiz}개 이상이면 통과` : `10문제 · ${P.quiz}개 이상 맞히면 통과`, done: p.quiz.best >= P.quiz },
    { k: 'game', ch: 't-walk', n: '2', t: '게임 미션 · ' + (m.game.title || ''), d: GAME_NAME[m.game.type] || '', done: p.game.done },
    { k: 'subj', ch: 't-write', n: '3', t: '교과 미션 · ' + S.subj, d: (m.subject[S.subj] || {}).title || '', done: p.subj.done },
    { k: 'ref', ch: 't-read', n: '4', t: '나의 감상', d: '별점 · 기억에 남는 대사 · 소감', done: p.ref.done }
  ];
  const nextI = st.findIndex(s => !s.done);
  const lvUp = lv.i > (p.lvSeen || 0); if (lvUp) { p.lvSeen = lv.i; persist(); }
  const talk = p.passed ? '모든 미션 통과! 🏆 선생님 화면에 기록됐어요.' : nextI === 0 ? '먼저 <b>① 영화 이해 퀴즈</b>부터! 영화 내용을 잘 기억하나 볼까요?' : `좋아요! 이제 <b>${st[nextI].n}. ${st[nextI].t.split(' · ')[0]}</b> 차례예요.`;
  app.innerHTML = art('hero', 'hero') + guide(['read', 'walk', 'write', 'read'][Math.max(0, nextI)] || 'walk', talk) +
    `<div class="panel t-walk"><div class="lv"><span>Lv.${lv.i + 1} ${lv.name}</span><span>${p.xp} XP${lv.next ? ` · 다음 단계까지 ${lv.next}` : ''}</span></div><div class="xpbar"><i style="width:${lv.pct}%"></i></div>
    <div class="badges">${BADGES.map(b => `<span class="bdg ${p.badges.includes(b.id) ? '' : 'off'}" title="${esc(b.d)}">${b.i} ${b.t}</span>`).join('')}</div></div>
    <div class="stages">${st.map((s, i) => `<button class="stage ${s.ch} ${s.done ? 'done' : ''}" data-k="${s.k}" ${nextI >= 0 && i > nextI && !s.done ? 'disabled' : ''}>
      <span class="num">${s.done ? '✔' : s.n}</span><span><span class="st-t">${esc(s.t)}</span><br><span class="st-d">${esc(s.d)}</span></span><span class="go">${s.done ? '다시 보기' : i === nextI ? '시작 ▶' : ''}</span></button>`).join('')}</div>
    ${p.passed ? `<button class="btn block green mt2" id="cert">🏆 통과 인증서 보기</button>` : ''}
    <div class="center mt"><a href="./" class="small">← 다른 영화 고르기</a> · <a href="#" id="me" class="small">다른 학생으로 하기</a></div>`;
  app.querySelectorAll('.bdg').forEach((el, k) => el.onclick = () => toast(BADGES[k].i + ' ' + BADGES[k].t + ' — ' + BADGES[k].d + (p.badges.includes(BADGES[k].id) ? ' ✔' : ''), 2400));
  if (lvUp) setTimeout(() => { toast('⬆️ 레벨 업! Lv.' + (lv.i + 1) + ' ' + lv.name, 2600); sfx('win'); confetti(50); }, 300);
  app.querySelectorAll('.stage').forEach(b => b.onclick = () => ({ quiz, game, subj: subject, ref: reflect })[b.dataset.k]());
  if ($('#cert')) $('#cert').onclick = done;
  $('#me').onclick = e => { e.preventDefault(); start(); };
  scrollToTop();
}
function checkPass() {
  const p = S.p;
  const ok = p.quiz.best >= P.quiz && p.game.done && p.subj.done && p.ref.done;
  if (ok && !p.passed) { p.passed = true; badge('pass'); persist(); send('pass'); done(); return true; }
  return false;
}

/* ---------- ① 이해 퀴즈 ---------- */
function quiz() {
  const qs10 = shuffle(S.m.quiz).map(q => q.t === 'mc' ? Object.assign({}, q, { order: shuffle(q.o.map((_, i) => i)) }) : q);
  const res = []; let i = 0;
  S.p.quiz.tries++; persist();
  top(S.m.title, '① 영화 이해 퀴즈 · ' + P.quiz + '개 이상 맞히면 통과');
  function dots() { return `<div class="dots">${qs10.map((_, k) => `<i class="${k < res.length ? (res[k] ? 'ok' : 'no') : k === i ? 'cur' : ''}"></i>`).join('')}</div>`; }
  function show() {
    const q = qs10[i];
    let body = '';
    if (q.t === 'ox') body = `<div class="ox"><button class="opt" data-v="1">⭕</button><button class="opt" data-v="0">❌</button></div>`;
    else if (q.t === 'mc') body = `<div class="opts">${q.order.map(k => `<button class="opt" data-v="${k}">${esc(q.o[k])}</button>`).join('')}</div>`;
    else body = `<div class="small">카드를 <b>일어난 순서대로</b> 누르세요. 잘못 놓은 카드는 위 칸을 누르면 빠져요.</div><div class="picked" id="pk"></div><div class="pool" id="pool"></div><button class="btn block mt" id="chk" disabled>확인</button>`;
    let streak = 0; for (let k = res.length - 1; k >= 0 && res[k]; k--) streak++;
    app.innerHTML = (i === 0 ? art('hero', 'band') : '') + `<div class="panel t-read mt"><div class="qhead"><span>문제 ${i + 1} / ${qs10.length}${streak >= 2 ? ` <span class="combo">🔥 ${streak}연속 정답</span>` : ''}</span>${dots()}</div>
      <div class="q">${esc(q.q)}</div>${body}<div id="fb"></div></div>`;
    if (q.t === 'order') orderUI(q); else app.querySelectorAll('.opt').forEach(b => b.onclick = () => answer(q, b));
  }
  function orderUI(q) {
    const pool = shuffle(q.items.map((t, k) => ({ t, k }))); const pick = [];
    function draw() {
      $('#pk').innerHTML = q.items.map((_, k) => pick[k] ? `<div class="slot fill" data-k="${k}"><b class="n">${k + 1}</b>${esc(pick[k].t)}</div>` : `<div class="slot"><b class="n">${k + 1}</b><span class="small">여기에 놓여요</span></div>`).join('');
      $('#pool').innerHTML = pool.map((c, k) => `<button class="chipc ${pick.includes(c) ? 'used' : ''}" data-k="${k}">${esc(c.t)}</button>`).join('');
      $('#chk').disabled = pick.length < q.items.length;
      app.querySelectorAll('#pool .chipc').forEach(b => b.onclick = () => { const c = pool[+b.dataset.k]; if (!pick.includes(c)) { pick.push(c); draw(); } });
      app.querySelectorAll('#pk .slot.fill').forEach(s => s.onclick = () => { pick.splice(+s.dataset.k, 1); draw(); });
    }
    draw();
    $('#chk').onclick = () => {
      const ok = pick.every((c, k) => c.k === k);
      $('#pk').innerHTML = pick.map((c, k) => `<div class="slot ${c.k === k ? 'ok' : 'no'}"><b class="n">${k + 1}</b>${esc(c.t)}</div>`).join('') + (ok ? '' : `<div class="small mt"><b>바른 순서:</b> ${q.items.map((t, k) => (k + 1) + '. ' + esc(t)).join(' → ')}</div>`);
      $('#pool').innerHTML = ''; $('#chk').remove(); after(q, ok);
    };
  }
  function answer(q, b) {
    const v = +b.dataset.v; const ok = q.t === 'ox' ? (v === 1) === !!q.a : v === q.a;
    app.querySelectorAll('.opt').forEach(x => { x.disabled = true; const xv = +x.dataset.v; if (q.t === 'ox' ? (xv === 1) === !!q.a : xv === q.a) x.classList.add('ok'); });
    if (!ok) b.classList.add('no');
    after(q, ok);
  }
  function after(q, ok) {
    res.push(ok);
    $('#fb').innerHTML = `<div class="fb ${ok ? 'ok' : 'no'}">${ok ? '정답! 🎉' : '아쉬워요!'} ${esc(q.ex || '')}</div><button class="btn block mt" id="nx">${i + 1 < qs10.length ? '다음 문제 ▶' : '결과 보기 ▶'}</button>`;
    if (ok) xpFly(10, $('#fb'));
    sfx(ok ? 'ok' : 'no');
    $('#nx').onclick = () => { i++; if (i < qs10.length) { show(); scrollToTop(); } else end(); };
    $('#nx').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function end() {
    const sc = res.filter(Boolean).length, p = S.p, prev = p.quiz.best;
    if (sc > prev) { p.quiz.best = sc; p.xp += (sc - prev) * 10; persist(); }
    if (sc === 10) badge('perfect');
    if (sc >= P.quiz) { sfx('win'); confetti(sc === 10 ? 90 : 40); }
    const pass = p.quiz.best >= P.quiz;
    send('quiz');
    app.innerHTML = `<div class="panel t-read mt center"><div style="font-size:3rem">${sc >= P.quiz ? (sc === 10 ? '🎯' : '🎉') : '💪'}</div>
      <h2>${sc} / 10 맞았어요!</h2><p class="lead">${sc >= P.quiz ? '영화 이해 퀴즈 통과!' : `${P.quiz}개 이상이면 통과예요. 문제 순서와 보기가 바뀌니 한 번 더 도전해 봐요!`}</p>
      <div class="row mt2">${sc < 10 ? `<button class="btn ghost" id="re">다시 도전</button>` : ''}<button class="btn ${pass ? 'green' : 'ghost'}" id="bk">${pass ? '다음 단계로 ▶' : '미션 지도로'}</button></div></div>`;
    if ($('#re')) $('#re').onclick = quiz;
    $('#bk').onclick = () => { if (!checkPass()) map(); };
    scrollToTop();
  }
  show();
}

/* ---------- ② 게임 미션 ---------- */
const GAME_NAME = { match: '🃏 카드 짝 맞추기', cipher: '🔐 방탈출 자물쇠 풀기', sort: '🗂️ 알맞은 칸으로 분류하기', chain: '🔗 빈칸 사슬 잇기', adventure: '🧭 주인공이 되어 선택하기', rhythm: '🥁 리듬 따라 치기' };
function game() {
  const g = S.m.game;
  top(S.m.title, '② 게임 미션 · ' + (GAME_NAME[g.type] || ''));
  app.innerHTML = art('game', 'band') + guide('walk', `<b>${esc(g.title)}</b><br>${esc(g.intro || '')}`) + `<div class="panel t-walk" id="gp"></div>`;
  const box = $('#gp');
  const finish = (mistakes) => {
    const p = S.p; const first = !p.game.done;
    p.game.done = true; p.game.mistakes = first ? mistakes : Math.min(p.game.mistakes, mistakes);
    if (first) p.xp += 60; persist();
    if (mistakes === 0) badge('oneshot');
    send('game');
    box.innerHTML = `<div class="center"><div style="font-size:3rem">🏅</div><h2>게임 미션 성공!</h2><p class="lead">${mistakes === 0 ? '실수 없이 한 번에! 대단해요.' : '실수 ' + mistakes + '번을 딛고 끝까지 해냈어요.'}${first ? ' +60 XP' : ''}</p>
      <button class="btn green block mt2" id="bk">다음 단계로 ▶</button></div>`;
    $('#bk').onclick = () => { if (!checkPass()) map(); };
    confetti(60); sfx('win');
  };
  ({ match: gMatch, cipher: gCipher, sort: gSort, chain: gChain, adventure: gAdventure, rhythm: gRhythm }[g.type] || (() => box.innerHTML = '준비 중'))(g, box, finish);
}

function gMatch(g, box, finish) {
  const cards = shuffle(g.pairs.flatMap((p, k) => [{ t: p[0], k, s: 'a' }, { t: p[1], k, s: 'b' }]));
  let open = [], moves = 0, got = 0, lock = false;
  box.innerHTML = `<div class="qhead"><span>짝을 찾은 카드 <b id="got">0</b> / ${g.pairs.length}</span><span>뒤집은 횟수 <b id="mv">0</b></span></div><div class="mgame mt" id="mg">${cards.map((c, i) => `<button class="card2" data-i="${i}"><span class="back">?</span></button>`).join('')}</div>`;
  box.querySelectorAll('.card2').forEach(b => b.onclick = () => {
    const i = +b.dataset.i, c = cards[i];
    if (lock || c.done || open.includes(i)) return;
    b.classList.add('open', 'flip'); b.innerHTML = esc(c.t); open.push(i);
    if (open.length === 2) {
      moves++; $('#mv').textContent = moves;
      const [x, y] = open.map(j => cards[j]);
      if (x.k === y.k) { sfx('ok'); x.done = y.done = true; open.forEach(j => { const e = box.querySelector(`[data-i="${j}"]`); e.classList.remove('open'); e.classList.add('done'); }); open = []; got++; $('#got').textContent = got; if (got === g.pairs.length) setTimeout(() => finish(Math.max(0, moves - g.pairs.length * 2)), 600); }
      else { sfx('no'); lock = true; setTimeout(() => { open.forEach(j => { const e = box.querySelector(`[data-i="${j}"]`); e.classList.remove('open'); e.innerHTML = '<span class="back">?</span>'; }); open = []; lock = false; }, 1100); }
    }
  });
}

function gCipher(g, box, finish) {
  let i = 0, mistakes = 0, wrong = 0;
  function show() {
    const L = g.locks[i]; wrong = 0;
    box.innerHTML = `<div class="locks">${g.locks.map((_, k) => k < i ? '🔓' : '🔒').join('')}</div>
      <div class="qhead"><span>자물쇠 ${i + 1} / ${g.locks.length}</span></div>
      <div class="lockbox mt"><div class="lockicon" id="li">🔒</div><div class="clue">${esc(L.clue)}</div></div>
      <div class="row mt"><input class="field" id="ans" placeholder="정답을 입력하세요" autocomplete="off"><button class="btn" id="try" style="flex:0 0 auto">열기</button></div>
      <div id="fb"></div><div class="row mt"><button class="btn ghost hide" id="hint">💡 힌트 보기</button><button class="btn ghost hide" id="give">정답 보기</button></div>`;
    const tryIt = () => {
      const v = norm($('#ans').value); if (!v) return;
      const ok = [L.answer].concat(L.accept || []).some(a => norm(a) === v);
      if (ok) { sfx('ok'); $('#li').textContent = '🔓'; $('#li').classList.add('open'); $('#fb').innerHTML = `<div class="fb ok">철컥! 열렸어요. ${esc(L.ok || '')}</div><button class="btn green block mt" id="nx">${i + 1 < g.locks.length ? '다음 자물쇠 ▶' : '탈출! ▶'}</button>`; xpFly(15, $('#fb')); $('#try').disabled = true; $('#nx').onclick = () => { i++; i < g.locks.length ? show() : finish(mistakes); }; }
      else { sfx('no'); wrong++; mistakes++; $('#ans').classList.add('shake'); setTimeout(() => $('#ans').classList.remove('shake'), 400); $('#fb').innerHTML = `<div class="fb no">안 열려요. 다시 생각해 봐요!</div>`; $('#hint').classList.remove('hide'); if (wrong >= 5) $('#give').classList.remove('hide'); }
    };
    $('#try').onclick = tryIt; $('#ans').onkeydown = e => { if (e.key === 'Enter') tryIt(); };
    $('#hint').onclick = () => { $('#fb').innerHTML = `<div class="fb info">💡 ${esc(L.hint || '문제를 천천히 다시 읽어 봐요.')}</div>`; };
    $('#give').onclick = () => { mistakes += 3; $('#ans').value = L.answer; $('#fb').innerHTML = `<div class="fb info">정답은 <b>${esc(L.answer)}</b>예요. 입력칸에 넣어 두었으니 [열기]를 눌러요.</div>`; };
  }
  show();
}

function gSort(g, box, finish) {
  let q = shuffle(g.items), mistakes = 0, done = 0, combo = 0; const total = q.length;
  const cols = ['orange', 'green', ''];
  function show() {
    if (!q.length) return finish(mistakes);
    const it = q[0];
    box.innerHTML = `<div class="qhead"><span>분류한 카드 ${done} / ${total}</span><span>${combo >= 2 ? '🔥 ' + combo + '연속!' : ''}</span></div>
      <div class="sortcard mt" id="sc">${esc(it.text)}</div>
      <div class="bins" style="grid-template-columns:repeat(${g.bins.length},1fr)">${g.bins.map((b, k) => `<button class="btn ${cols[k]}" data-b="${k}">${esc(b)}</button>`).join('')}</div><div id="fb"></div>`;
    box.querySelectorAll('.bins .btn').forEach(b => b.onclick = () => {
      if (+b.dataset.b === it.bin) { sfx('ok'); q.shift(); done++; combo++; $('#fb').innerHTML = `<div class="fb ok">딩동댕! ${esc(it.why || '')}</div>`; box.querySelectorAll('.bins .btn').forEach(x => x.disabled = true); xpFly(5, $('#sc')); setTimeout(show, it.why ? 1500 : 700); }
      else { sfx('no'); mistakes++; combo = 0; $('#sc').classList.add('shake'); setTimeout(() => $('#sc').classList.remove('shake'), 400); $('#fb').innerHTML = `<div class="fb no">다른 칸이에요! ${esc(it.why || '')} — 이 카드는 맨 뒤로 가서 다시 나와요.</div>`; box.querySelectorAll('.bins .btn').forEach(x => x.disabled = true); setTimeout(() => { q.push(q.shift()); show(); }, 2600); }
    });
  }
  show();
}

function gChain(g, box, finish) {
  const pool = shuffle(g.parts.map((t, k) => ({ t, k })).concat((g.decoys || []).map(t => ({ t, k: -1 }))));
  const slot = g.slots.map(() => null), okd = g.slots.map(() => false); let mistakes = 0;
  function draw(msg) {
    box.innerHTML = `<div class="small">아래 카드를 누르면 <b>빈칸에 차례로</b> 들어가요. 잘못 넣은 카드는 칸을 누르면 빠져요. 함정 카드 ${(g.decoys || []).length}장이 숨어 있어요!</div>
      <div class="picked mt">${g.slots.map((s, k) => `<div class="slot ${okd[k] ? 'ok' : slot[k] ? 'fill' : ''}" data-k="${k}"><span class="lab">${esc(s)}</span>${slot[k] ? esc(slot[k].t) : '<span class="small">?</span>'}</div>`).join('')}</div>
      <div class="pool">${pool.map((c, k) => `<button class="chipc ${slot.includes(c) ? 'used' : ''}" data-k="${k}">${esc(c.t)}</button>`).join('')}</div>
      <button class="btn block mt" id="chk" ${slot.every(Boolean) ? '' : 'disabled'}>확인</button><div id="fb">${msg || ''}</div>`;
    box.querySelectorAll('.pool .chipc').forEach(b => b.onclick = () => { const c = pool[+b.dataset.k]; const e = slot.findIndex((x, k) => !x && !okd[k]); if (e >= 0 && !slot.includes(c)) { slot[e] = c; draw(); } });
    box.querySelectorAll('.slot').forEach(s => s.onclick = () => { const k = +s.dataset.k; if (!okd[k] && slot[k]) { slot[k] = null; draw(); } });
    $('#chk').onclick = () => {
      let bad = 0; slot.forEach((c, k) => { if (c && c.k === k) okd[k] = true; else { bad++; } });
      if (!bad) { sfx('ok'); draw(); return setTimeout(() => finish(mistakes), 500); }
      mistakes += bad; sfx('no');
      box.querySelectorAll('.slot').forEach((s, k) => { if (!okd[k]) s.classList.add('no'); });
      setTimeout(() => { slot.forEach((c, k) => { if (!okd[k]) slot[k] = null; }); draw(`<div class="fb no">초록 칸은 맞았어요! 빨간 ${bad}칸을 다시 채워 봐요.</div>`); }, 1200);
    };
  }
  draw();
}

function gAdventure(g, box, finish) {
  let i = 0, hearts = 3, mistakes = 0;
  function show(msg) {
    const sc = g.scenes[i];
    box.innerHTML = `<div class="qhead"><span>장면 ${i + 1} / ${g.scenes.length}</span><span class="hearts">${'❤️'.repeat(hearts)}${'🤍'.repeat(3 - hearts)}</span></div>
      ${msg || ''}<div class="scene mt">${esc(sc.text)}</div><div class="opts mt">${shuffle(sc.choices.map((c, k) => k)).map(k => `<button class="opt" data-k="${k}">${esc(sc.choices[k].t)}</button>`).join('')}</div><div id="fb"></div>`;
    box.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const c = sc.choices[+b.dataset.k]; box.querySelectorAll('.opt').forEach(x => x.disabled = true);
      if (c.ok) { sfx('ok'); b.classList.add('ok'); $('#fb').innerHTML = `<div class="fb ok">${esc(c.fb || '좋은 선택!')}</div><button class="btn green block mt" id="nx">${i + 1 < g.scenes.length ? '다음 장면 ▶' : '이야기 끝! ▶'}</button>`; xpFly(10, $('#fb')); $('#nx').onclick = () => { i++; i < g.scenes.length ? show() : finish(mistakes); }; }
      else {
        b.classList.add('no'); hearts--; mistakes++; sfx('no');
        if (hearts <= 0) { $('#fb').innerHTML = `<div class="fb no">${esc(c.fb || '')}<br>💔 하트를 모두 잃었어요. 처음 장면부터 다시!</div><button class="btn block mt" id="nx">다시 시작</button>`; $('#nx').onclick = () => { i = 0; hearts = 3; show(); }; }
        else { $('#fb').innerHTML = `<div class="fb no">${esc(c.fb || '다시 생각해 봐요.')}</div><button class="btn block mt" id="nx">다시 고르기</button>`; $('#nx').onclick = () => show(); }
      }
      $('#nx').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
  show();
}

function gRhythm(g, box, finish) {
  let i = 0, mistakes = 0, ac = null;
  const AC = () => ac || (ac = new (window.AudioContext || window.webkitAudioContext)());
  function click(t, f, v) { const a = AC(), o = a.createOscillator(), gn = a.createGain(); o.frequency.value = f; gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(gn).connect(a.destination); o.start(t); o.stop(t + 0.09); }
  function show(msg) {
    const pt = g.patterns[i], step = 60 / (g.bpm || 90) / 4;
    const xs = [...pt.steps].map((c, k) => c === 'x' ? k : -1).filter(k => k >= 0);
    box.innerHTML = `<div class="qhead"><span>리듬 ${i + 1} / ${g.patterns.length} · ${esc(pt.name)}</span><span>${g.bpm || 90} BPM</span></div>
      <div class="small mt">${esc(pt.about || '')}</div>
      <div class="rgrid" id="rg">${[...pt.steps].map((c, k) => `<i class="${c === 'x' ? 'x' : ''} ${k % 4 === 0 ? 'beat' : ''}"></i>`).join('')}</div>
      <div class="small">주황 칸에서 쳐요. 굵은 테두리 칸이 '쿵' 박자예요. 🔊 소리를 켜 주세요.</div>
      <div class="row mt"><button class="btn ghost" id="listen">👂 먼저 듣기</button><button class="btn orange" id="go">🥁 도전!</button></div>
      <button class="pad mt" id="pad" disabled>여기를 두드려요</button><div id="fb">${msg || ''}</div>`;
    const cells = [...box.querySelectorAll('#rg i')];
    function play(t0, bars, withPattern) {
      for (let b = 0; b < bars; b++) for (let k = 0; k < 16; k++) { const t = t0 + (b * 16 + k) * step; if (k % 4 === 0) click(t, 520, .25); if (withPattern && pt.steps[k] === 'x') click(t, 1300, .5); }
      const a = AC(); let raf;
      const tick = () => { const k = Math.floor((a.currentTime - t0) / step); cells.forEach((c, j) => c.classList.toggle('now', k >= 0 && k < bars * 16 && j === k % 16)); if (k < bars * 16) raf = requestAnimationFrame(tick); else cells.forEach(c => c.classList.remove('now')); };
      raf = requestAnimationFrame(tick);
    }
    $('#listen').onclick = () => { const a = AC(); a.resume(); play(a.currentTime + .2, 2, true); };
    $('#go').onclick = () => {
      const a = AC(); a.resume(); $('#go').disabled = $('#listen').disabled = true;
      const t0 = a.currentTime + .3; for (let k = 0; k < 4; k++) click(t0 + k * 4 * step, 880, .4);
      $('#fb').innerHTML = `<div class="fb info">하나, 둘, 셋, 넷! 다음부터 두드려요 (2번 반복)</div>`;
      const start = t0 + 16 * step, bars = 2, taps = []; play(start, bars, false);
      window.__rt = { ac: a, start, step, xs, bars }; // 자동 시험용
      const pad = $('#pad'); pad.disabled = false; pad.focus();
      const tap = e => { e.preventDefault(); taps.push(a.currentTime); pad.classList.add('hitfx'); setTimeout(() => pad.classList.remove('hitfx'), 80); };
      pad.onpointerdown = tap; const kd = e => { if (e.code === 'Space' || e.key === ' ') tap(e); }; document.addEventListener('keydown', kd);
      setTimeout(() => {
        pad.onpointerdown = null; document.removeEventListener('keydown', kd); pad.disabled = true;
        const win = Math.max(0.13, step * 0.55), exp = []; for (let b = 0; b < bars; b++) xs.forEach(k => exp.push({ t: start + (b * 16 + k) * step, k, hit: false }));
        let extra = 0; taps.forEach(t => { let best = null; exp.forEach(e => { if (!e.hit && Math.abs(e.t - t) <= win && (!best || Math.abs(e.t - t) < Math.abs(best.t - t))) best = e; }); if (best) best.hit = true; else extra++; });
        const hits = exp.filter(e => e.hit).length, acc = Math.max(0, Math.round(hits / (exp.length + extra * 0.5) * 100));
        cells.forEach((c, k) => { if (pt.steps[k] === 'x') { const last = exp.find(e => e.k === k && e.t >= start + 16 * step); c.classList.add(last && last.hit ? 'hit' : 'miss'); } });
        if (acc >= 70) { $('#fb').innerHTML = `<div class="fb ok">정확도 ${acc}%! 통과 🎉</div><button class="btn green block mt" id="nx">${i + 1 < g.patterns.length ? '다음 리듬 ▶' : '미션 완료 ▶'}</button>`; xpFly(15, $('#fb')); $('#nx').onclick = () => { i++; i < g.patterns.length ? show() : finish(mistakes); }; }
        else { mistakes++; $('#fb').innerHTML = `<div class="fb no">정확도 ${acc}% — 70%면 통과예요. 먼저 듣고 발로 '쿵' 박자를 세며 다시!</div><button class="btn block mt" id="nx">다시 도전</button>`; $('#nx').onclick = () => show(); }
      }, (start + bars * 16 * step - a.currentTime + .4) * 1000);
    };
  }
  show();
}

/* ---------- ③ 교과 미션 ---------- */
function subject() {
  const sm = S.m.subject[S.subj]; if (!sm) { toast('교과 미션이 없어요'); return map(); }
  top(S.m.title, '③ 교과 미션 · ' + S.subj);
  const items = sm.items || []; let i = 0, wrongAll = 0;
  app.innerHTML = art('subj', 'band') + guide('write', `<b>${esc(sm.title || S.subj + ' 미션')}</b><br>영화 속 장면을 ${esc(S.subj)} 눈으로 다시 봐요. 문제를 풀고 내 생각을 써요.`) + `<div class="panel t-write" id="sp"></div>`;
  const box = $('#sp');
  function showItem() {
    if (i >= items.length) return writeUI();
    const q = items[i]; let wrong = 0;
    let body = q.t === 'num' ? `<div class="row"><input class="field" id="v" inputmode="decimal" placeholder="숫자로 답하기"><span style="flex:0 0 auto;font-weight:800">${esc(q.unit || '')}</span><button class="btn" id="ok" style="flex:0 0 auto">확인</button></div>`
      : q.t === 'ox' ? `<div class="ox"><button class="opt" data-v="1">⭕</button><button class="opt" data-v="0">❌</button></div>`
      : `<div class="opts">${q.o.map((o, k) => `<button class="opt" data-v="${k}">${esc(o)}</button>`).join('')}</div>`;
    box.innerHTML = `<div class="qhead"><span>교과 문제 ${i + 1} / ${items.length}</span></div><div class="q">${esc(q.q)}</div>${body}<div id="fb"></div>`;
    const right = () => { sfx('ok'); $('#fb').innerHTML = `<div class="fb ok">정답! ${esc(q.ex || '')}</div><button class="btn green block mt" id="nx">다음 ▶</button>`; xpFly(20, $('#fb')); $('#nx').onclick = () => { i++; showItem(); }; };
    const miss = () => { sfx('no'); wrong++; wrongAll++; $('#fb').innerHTML = `<div class="fb no">다시 해 봐요! 💡 ${esc(q.hint || '문제를 천천히 다시 읽어 봐요.')}${wrong >= 3 && q.ex ? '<br>📘 풀이: ' + esc(q.ex) : ''}</div>`; };
    if (q.t === 'num') {
      const chk = () => { const v = parseFloat(String($('#v').value).replace(/,/g, '')); if (isNaN(v)) return; if (Math.abs(v - q.a) <= (q.tol || 0) + 1e-9) { $('#ok').disabled = true; right(); } else miss(); };
      $('#ok').onclick = chk; $('#v').onkeydown = e => { if (e.key === 'Enter') chk(); };
    } else box.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const v = +b.dataset.v, ok = q.t === 'ox' ? (v === 1) === !!q.a : v === q.a;
      if (ok) { box.querySelectorAll('.opt').forEach(x => x.disabled = true); b.classList.add('ok'); right(); } else { b.classList.add('no'); b.disabled = true; miss(); }
    });
  }
  // write.parts 가 있으면 질문마다 칸을 따로 두고, 저장할 때 '1) … 2) …'로 합친다(시트는 한 칸)
  function writeParts(w) {
    const ps = w.parts, min = w.min || 20, old = S.p.subj.parts || [];
    box.innerHTML = `<div class="qhead"><span>✍️ 생각 쓰기 ${ps.length}가지</span></div>${w.q ? `<div class="q">${esc(w.q)}</div>` : ''}` + ps.map((x, k) => `<div class="mt2"><div class="q">${k + 1}. ${esc(x.q)}</div>
      ${(x.guide || []).length ? `<div class="guidebox"><b>생각 도움말</b><ul style="margin:4px 0 0;padding-left:18px">${x.guide.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      <textarea class="field" id="w${k}" maxlength="400" aria-label="${k + 1}번 생각 쓰기" placeholder="여기에 써요">${esc(old[k] || '')}</textarea><div class="count" id="cn${k}"></div></div>`).join('') + `<button class="btn block mt" id="sv" disabled>제출하기</button>`;
    const upd = () => { let all = true; ps.forEach((_, k) => { const v = $('#w' + k).value, n = chars(v), ok = n >= min && uniq(v) >= 8; all = all && ok; $('#cn' + k).textContent = `${n}자 / ${min}자 이상`; $('#cn' + k).className = 'count' + (ok ? ' ok' : ''); }); $('#sv').disabled = !all; };
    ps.forEach((_, k) => { $('#w' + k).oninput = upd; }); upd();
    $('#sv').onclick = () => { const a = ps.map((_, k) => $('#w' + k).value.trim()); S.p.subj.parts = a; submitWrite(a.map((v, k) => `${k + 1}) ${v}`).join('\n')); };
  }
  function writeUI() {
    if (sm.write && sm.write.parts) return writeParts(sm.write);
    const w = sm.write || { q: '이 영화와 교과를 이어 생각을 써 보세요.', min: P.writeMin }, min = w.min || P.writeMin;
    box.innerHTML = `<div class="qhead"><span>✍️ 생각 쓰기</span></div><div class="q">${esc(w.q)}</div>
      ${(w.guide || []).length ? `<div class="guidebox"><b>생각 도움말</b><ul style="margin:4px 0 0;padding-left:18px">${w.guide.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <textarea class="field" id="w" placeholder="여기에 써요">${esc(S.p.subj.write || '')}</textarea><div class="count" id="cn"></div>
      <button class="btn block mt" id="sv" disabled>제출하기</button>`;
    const upd = () => { const v = $('#w').value, n = chars(v), ok = n >= min && uniq(v) >= 10; $('#cn').textContent = `${n}자 / ${min}자 이상`; $('#cn').className = 'count' + (ok ? ' ok' : ''); $('#sv').disabled = !ok; };
    $('#w').oninput = upd; upd();
    $('#sv').onclick = () => submitWrite($('#w').value.trim());
  }
  function submitWrite(v) {
      const p = S.p, first = !p.subj.done;
      p.subj.write = v; p.subj.done = true; p.subj.items = items.length; if (first) p.xp += items.length * 20 + 30; persist();
      if (first && wrongAll === 0 && items.length) badge('brain');
      if (chars(v) >= 100) badge('writer');
      send('subj');
      if (!checkPass()) { toast('교과 미션 완료! ' + (first ? '+' + (items.length * 20 + 30) + ' XP' : '고친 글을 저장했어요')); map(); }
  }
  showItem();
}

/* ---------- ④ 나의 감상 ---------- */
function reflect() {
  const r = S.p.ref;
  top(S.m.title, '④ 나의 감상');
  app.innerHTML = art('hero', 'band') + guide('read', '마지막 단계! 영화를 본 <b>나만의 생각</b>을 남겨요. 친구들의 별점이 모여 「우리 반 올해의 영화」를 뽑아요.') +
    `<div class="panel t-read"><span class="lbl">⭐ 이 영화에 별점을 준다면?</span><div class="stars" id="st">${[1, 2, 3, 4, 5].map(k => `<button data-k="${k}" class="${k <= r.stars ? 'on' : ''}" aria-label="별 ${k}개">⭐</button>`).join('')}</div>
    <span class="lbl">💬 기억에 남는 대사나 장면 (내 기억대로 써도 돼요)</span><input class="field" id="qt" maxlength="120" value="${esc(r.quote)}" placeholder="예) “…” 라고 말한 장면">
    <span class="lbl">📝 한 줄 넘는 소감 — 무엇을 느꼈고, 누구에게 추천하고 싶나요? (${P.reviewMin}자 이상)</span>
    <textarea class="field" id="rv" placeholder="이 영화를 보고 나는…">${esc(r.review)}</textarea><div class="count" id="cn"></div>
    <button class="btn block orange mt" id="sv" disabled>감상 제출하기</button></div>`;
  let stars = r.stars;
  app.querySelectorAll('#st button').forEach(b => b.onclick = () => { stars = +b.dataset.k; app.querySelectorAll('#st button').forEach(x => x.classList.toggle('on', +x.dataset.k <= stars)); upd(); });
  const upd = () => { const n = chars($('#rv').value), ok = stars > 0 && chars($('#qt').value) >= P.quoteMin && n >= P.reviewMin && uniq($('#rv').value) >= 8; $('#cn').textContent = `${n}자 / ${P.reviewMin}자 이상`; $('#cn').className = 'count' + (n >= P.reviewMin ? ' ok' : ''); $('#sv').disabled = !ok; };
  $('#rv').oninput = upd; $('#qt').oninput = upd; upd();
  $('#sv').onclick = () => {
    const first = !r.done; r.stars = stars; r.quote = $('#qt').value.trim(); r.review = $('#rv').value.trim(); r.done = true; if (first) S.p.xp += 40; persist();
    if (chars(r.review) >= 80) badge('critic');
    send('ref');
    if (!checkPass()) { toast('감상 저장!'); map(); }
  };
}

/* ---------- 통과 ---------- */
function done() {
  const p = S.p, lv = level(p.xp);
  top(S.m.title, '🏆 미션 통과');
  app.innerHTML = `<div class="cert mt2">${art('hero', 'cert-art')}<div class="big">🏆</div><div class="small">구월중학교 학년말 교과연계 프로그램</div>
    <h2>영화 감상 미션 통과</h2>
    <p style="font-size:1.1rem;font-weight:800">${S.preview ? '미리 보기(기록 안 됨)' : `${S.who.g}학년 ${S.who.c}반 ${S.who.n}번 ${esc(S.who.name)}`}</p>
    <p>「${esc(S.m.title)}」 · ${esc(S.subj)} 연계<br>이해 퀴즈 ${p.quiz.best}/10 · 게임 미션 성공 · 교과 미션 완료 · 별점 ${'⭐'.repeat(p.ref.stars)}</p>
    <p style="font-weight:900;color:var(--bl-d)">Lv.${lv.i + 1} ${lv.name} · ${p.xp} XP</p>
    <div class="badges" style="justify-content:center">${BADGES.filter(b => p.badges.includes(b.id)).map(b => `<span class="bdg">${b.i} ${b.t}</span>`).join('')}</div>
    <p class="small mt">${window.GAS_URL ? '선생님 화면에 통과가 기록돼요. 이 화면을 선생님께 보여 줘도 좋아요.' : '(시험 모드: 기록 서버가 아직 연결되지 않았어요)'}</p></div>
    <button class="btn block ghost mt" id="bk">미션 지도로</button>`;
  $('#bk').onclick = map;
  confetti(160); scrollToTop();
}

/* ---------- 색종이 ---------- */
function confetti(n) {
  const cv = $('#confetti'), cx = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#f4731c', '#00a363', '#1a64b7', '#40c1e6', '#f8b323'];
  const ps = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, r: 4 + Math.random() * 5, c: cols[Math.floor(Math.random() * 5)], vy: 2 + Math.random() * 3, vx: -1.5 + Math.random() * 3, a: Math.random() * 6 }));
  let f = 0; (function loop() { cx.clearRect(0, 0, cv.width, cv.height); ps.forEach(p => { p.y += p.vy; p.x += p.vx; p.a += .1; cx.fillStyle = p.c; cx.fillRect(p.x, p.y, p.r, p.r * .6 + Math.sin(p.a) * 2); }); if (++f < 180) requestAnimationFrame(loop); else cx.clearRect(0, 0, cv.width, cv.height); })();
}

/* ---------- 시작 ---------- */
async function boot() {
  setupTools();
  try {
    S.list = await (await fetch('data/list.json', { cache: 'no-cache' })).json();
    const key = qs.get('m');
    if (key && S.list.some(m => m.key === key)) { S.key = key; S.m = await (await fetch('data/' + encodeURIComponent(key) + '.json', { cache: 'no-cache' })).json(); start(); }
    else home();
  } catch (e) { app.innerHTML = `<div class="err mt2">불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침해 주세요.</div>`; console.error(e); }
  flush();
}
window.__GWM = { S, level, norm };
boot();
})();
