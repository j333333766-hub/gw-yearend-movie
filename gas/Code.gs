/**
 * 구월중 학년말 영화 감상 미션 — 기록 서버 (스프레드시트에 붙은 Apps Script)
 * 학생 화면(GitHub Pages act/) → doPost 로 진행 상황 저장 (학생·영화·교과마다 한 줄, 다시 보내면 그 줄을 갱신)
 * 대시보드(act/dashboard.html) → doGet?action=list&code=교사코드 로 읽기
 * 영화 선정(act/choose.html) → doPost action=pick(교과 선생님 희망)·decide(결정), doGet action=choose(현황)·chosen(결정 목록, 공개)
 *   시트: [후보 영화] 교과별 후보와 희망 수·결정 표시 / [영화 선정(희망)] 선생님별 희망 / [결정된 영화] 교과·학년별 결정
 * 접속(act/app.js) → doPost action=who(등록 여부)·login(비밀번호 4자리 만들기/확인)·preview(선생님 미리 보기)·resetpin(대시보드에서 초기화), doGet action=open(작성 시간)
 *   비밀번호는 알아볼 수 없게 바꿔(SHA-256) 스크립트 속성 u:학년-반-번호 에 둔다. 학년말에 지울 때는 편집기에서 clearPins 실행
 *   작성 시간: [결정된 영화]의 상영 날짜 당일, [설정] 시트 B5시 ~ B6시(기본 14~24)
 * 처음 한 번: 편집기에서 setup 실행(권한 승인) → 배포 > 새 배포 > 웹 앱(실행: 나, 액세스: 모든 사용자)
 */
const SHEET = '기록';
const HEAD = ['갱신 시각', '영화키', '영화', '교과', '학년', '반', '번호', '이름', '마지막 단계', '퀴즈 최고(10)', '퀴즈 시도', '게임', '게임 실수',
  '교과 미션', '교과 생각 쓰기', '별점', '기억에 남는 대사', '소감', 'XP', '배지', '통과', '통과 시각', '첫 기록', 'key'];

function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#1a64b7').setFontColor('#ffffff');
    sh.setFrozenRows(1); sh.hideColumns(HEAD.length);
  }
  let cf = ss.getSheetByName('설정') || ss.insertSheet('설정');
  if (!cf.getRange('B1').getValue()) {
    cf.getRange('A1:B3').setValues([['교사 확인 코드', 'gw2026'], ['설명', '대시보드에서 이 코드를 넣어야 학생 기록이 보입니다. 바꿔도 됩니다.'], ['기록 지우기', '2027. 2. 말에 [기록] 시트 2행부터 모두 지웁니다.']]);
  }
  setupChoose_(ss);
  ['Sheet1', '시트1'].forEach(n => { const s = ss.getSheetByName(n); if (s && ss.getSheets().length > 2 && s.getLastRow() === 0) ss.deleteSheet(s); });
  return 'ok';
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safe_(v, max) { let s = String(v == null ? '' : v).slice(0, max || 500); if (/^[=+\-@]/.test(s)) s = "'" + s; return s; }
function num_(v, lo, hi) { const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : ''; }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action === 'pick' || d.action === 'decide' || d.action === 'undecide') return out_(choosePost_(d));
    if (d.action !== 'save' && AUTH_ACTIONS.indexOf(d.action) < 0) return out_({ ok: false, error: 'action' });
    const g = num_(d.grade, 1, 3), c = num_(d.cls, 0, 20), n = num_(d.no, 0, 50);
    if ((c === 0 || n === 0) && !isTest_(g, c, n)) return out_({ ok: false, error: 'who' });
    if (AUTH_ACTIONS.indexOf(d.action) >= 0) return out_(auth_(d, g, c, n));
    const movie = safe_(d.movie, 40), subj = safe_(d.subject, 20);
    if (!g || c === '' || n === '' || !movie) return out_({ ok: false, error: 'who' });
    const user = user_(g, c, n);
    if (!user || String(d.token || '') !== token_(g, c, n, user)) return out_({ ok: false, error: 'auth' });
    const op = isTest_(g, c, n) ? { state: 'open' } : openState_(movie, new Date(), SAVE_GRACE_MIN);
    if (op.state !== 'open') return out_({ ok: false, error: 'closed' });
    const key = [movie, subj, g, c, n].join('|');
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const sh = SpreadsheetApp.getActive().getSheetByName(SHEET) || (setup(), SpreadsheetApp.getActive().getSheetByName(SHEET));
      const now = new Date();
      const last = sh.getLastRow();
      let row = 0, prev = null;
      if (last > 1) {
        const f = sh.getRange(2, HEAD.length, last - 1, 1).createTextFinder(key).matchEntireCell(true).findNext();
        if (f) { row = f.getRow(); prev = sh.getRange(row, 1, 1, HEAD.length).getValues()[0]; }
      }
      const pass = d.pass ? '통과' : '';
      const vals = [now, movie, safe_(d.title, 60), subj, g, c, n, safe_(user.n, 12), safe_(d.stage, 10), num_(d.quiz, 0, 10), num_(d.quizTries, 0, 999),
        d.game ? '성공' : '', num_(d.gameMistakes, 0, 9999), d.subj ? '완료' : '', safe_(d.write, 2000), num_(d.stars, 0, 5), safe_(d.quote, 200), safe_(d.review, 2000),
        num_(d.xp, 0, 9999), safe_(d.badges, 100), pass, prev && prev[21] ? prev[21] : (pass ? now : ''), prev ? prev[22] : now, key];
      if (row) sh.getRange(row, 1, 1, HEAD.length).setValues([vals]); else sh.appendRow(vals);
    } finally { lock.releaseLock(); }
    return out_({ ok: true });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'choose' || p.action === 'chosen') return out_(chooseGet_(p));
  if (p.action === 'open') return out_(Object.assign({ ok: true }, openState_(String(p.m || ''), new Date(), 0)));
  if (p.action === 'name') { const g = num_(p.grade, 1, 3), c = num_(p.cls, 0, 20), n = num_(p.no, 0, 50); if (!g || c === '' || n === '') return out_({ ok: false, error: 'who' }); const r = roster_(); return out_({ ok: true, roster: r.size > 0, name: r.map[g + '-' + c + '-' + n] || '' }); }
  if (p.action === 'ping') return out_({ ok: true, t: new Date().toISOString() });
  if (p.action === 'list') {
    const code = String(SpreadsheetApp.getActive().getSheetByName('설정').getRange('B1').getValue());
    if (String(p.code || '') !== code) return out_({ ok: false, error: 'code' });
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
    const last = sh.getLastRow();
    const rows = last > 1 ? sh.getRange(2, 1, last - 1, HEAD.length - 1).getValues() : [];
    const tz = Session.getScriptTimeZone();
    const f = v => v instanceof Date ? Utilities.formatDate(v, tz, 'MM.dd HH:mm') : v;
    return out_({ ok: true, head: HEAD.slice(0, -1), rows: rows.map(r => r.map(f)) });
  }
  return out_({ ok: true, msg: '구월중 영화 감상 미션 기록 서버' });
}

/* ================= 접속: 비밀번호 4자리 · 작성 시간 ================= */
const AUTH_ACTIONS = ['who', 'login', 'preview', 'resetpin'];
const SAVE_GRACE_MIN = 10;          // 마감 직전에 낸 글이 전송되는 동안의 여유(분)
const PIN_TRIES = 5, PIN_LOCK_SEC = 180; // 5번 틀리면 3분 잠금

function sha_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function secret_() {
  const P = PropertiesService.getScriptProperties(); let v = P.getProperty('secret'); if (v) return v;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { v = P.getProperty('secret'); if (!v) { v = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('secret', v); } return v; } finally { lock.releaseLock(); }
}
function ukey_(g, c, n) { return 'u:' + g + '-' + c + '-' + n; }
function user_(g, c, n) { const v = PropertiesService.getScriptProperties().getProperty(ukey_(g, c, n)); const u = v ? JSON.parse(v) : null; return u && u.h ? u : null; } // 초기화한 학생은 {reset:1}만 남음
function token_(g, c, n, u) { return sha_([secret_(), g, c, n, u.h].join('|')); }
function nm_(s) { return String(s || '').replace(/\s/g, ''); }
function teacherCode_() { return String(SpreadsheetApp.getActive().getSheetByName('설정').getRange('B1').getValue()); }

function auth_(d, g, c, n) {
  if (d.action === 'preview') return String(d.code || '') === teacherCode_() ? { ok: true } : { ok: false, error: 'code' };
  if (!g || c === '' || n === '' || ((c === 0 || n === 0) && !isTest_(g, c, n))) return { ok: false, error: 'who' };
  const P = PropertiesService.getScriptProperties(), k = ukey_(g, c, n);
  if (d.action === 'resetpin') {
    if (String(d.code || '') !== teacherCode_()) return { ok: false, error: 'code' };
    const had = !!user_(g, c, n); if (had) P.setProperty(k, '{"reset":1}'); CacheService.getScriptCache().remove('f' + k);
    return { ok: true, had: had };
  }
  const listed = roster_().map[g + '-' + c + '-' + n]; // 명렬표에 있으면 그 이름, 없으면 학생이 쓴 이름
  const name = safe_(nm_(listed || d.name), 12), movie = String(d.movie || '');
  if (name.length < 2) return { ok: false, error: 'name' };
  const op = isTest_(g, c, n) ? { state: 'open', left: TEST_LEFT } : openState_(movie, new Date(), 0);
  const isOpen = op.state === 'open'; // 등록·로그인은 언제든, 기록 저장(save)만 작성 시간에
  let u = user_(g, c, n);
  if (u && nm_(u.n) !== name) return { ok: false, error: 'othername' };
  if (d.action === 'who') return { ok: true, registered: !!u };
  const pin = String(d.pin || '');
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'pin' };
  if (!u) {
    if (!d.create) return { ok: false, error: 'unregistered' };
    const again = !!P.getProperty(k), salt = Utilities.getUuid();
    u = { n: name, s: salt, h: sha_(salt + '|' + pin), t: Date.now() };
    P.setProperty(k, JSON.stringify(u));
    return { ok: true, created: true, open: isOpen, op: op, token: token_(g, c, n, u), left: op.left, saved: again ? savedRow_([movie, safe_(d.subject, 20), g, c, n].join('|'), name) : null };
  }
  const C = CacheService.getScriptCache(), fails = Number(C.get('f' + k) || 0);
  if (fails >= PIN_TRIES) return { ok: false, error: 'locked' };
  if (sha_(u.s + '|' + pin) !== u.h) {
    C.put('f' + k, String(fails + 1), PIN_LOCK_SEC);
    return fails + 1 >= PIN_TRIES ? { ok: false, error: 'locked' } : { ok: false, error: d.create ? 'taken' : 'badpin', remain: PIN_TRIES - fails - 1 };
  }
  C.remove('f' + k);
  return { ok: true, open: isOpen, op: op, token: token_(g, c, n, u), left: op.left, saved: savedRow_([movie, safe_(d.subject, 20), g, c, n].join('|')) };
}

/* ================= 명렬표 · 시험 계정 ================= */
const ROSTER_SHEET = '명렬표', TEST_LEFT = 3 * 3600000;
/** 1학년 0반 0번 = 시험 계정(이름은 직접 등록). 작성 시간과 상관없이 늘 열림 */
function isTest_(g, c, n) { return g === 1 && c === 0 && n === 0; }
/** [명렬표] 시트(학년·반·번호·이름) → {map:{'1-3-12':'이름'}, size}. 10분 기억, 시트를 고치면 편집기에서 clearRosterCache 실행 */
function roster_() {
  const C = CacheService.getScriptCache(), hit = C.get('roster'); if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.getActive().getSheetByName(ROSTER_SHEET), map = {}; let size = 0;
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(r => {
    const g = num_(r[0], 1, 3), c = num_(r[1], 1, 20), n = num_(r[2], 1, 50), nm = nm_(r[3]);
    if (g && c && n && nm) { map[g + '-' + c + '-' + n] = nm; size++; }
  });
  const o = { map: map, size: size }; C.put('roster', JSON.stringify(o), 600); return o;
}
function clearRosterCache() { CacheService.getScriptCache().remove('roster'); }

/** 다른 기기에서 이어 하도록 [기록]에 남은 진행 상황을 돌려줌 */
function savedRow_(key, name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET), last = sh ? sh.getLastRow() : 0; if (last < 2) return null;
  const f = sh.getRange(2, HEAD.length, last - 1, 1).createTextFinder(key).matchEntireCell(true).findNext(); if (!f) return null;
  const v = sh.getRange(f.getRow(), 1, 1, HEAD.length).getValues()[0];
  if (name && nm_(v[7]) !== name) return null;
  return { quiz: Number(v[9]) || 0, tries: Number(v[10]) || 0, game: !!v[11], mistakes: Number(v[12]) || 0, subj: !!v[13], write: String(v[14]), stars: Number(v[15]) || 0, quote: String(v[16]), review: String(v[17]), xp: Number(v[18]) || 0, badges: String(v[19]).split(' ').filter(Boolean), passed: !!v[20] };
}

/** 상영 날짜 글자('12/22(화)', '1월 5일')나 날짜 값 → [연, 월, 일]. 3월 이후는 2026년, 1·2월은 2027년 */
function ymd_(v) {
  let m, d;
  if (v instanceof Date) { const a = Utilities.formatDate(v, 'Asia/Seoul', 'M/d').split('/'); m = +a[0]; d = +a[1]; }
  else { const x = String(v || '').replace(/20\d\d\s*[.\-\/년]\s*/, '').match(/(\d{1,2})\s*[.\/월\-]\s*(\d{1,2})/); if (!x) return null; m = +x[1]; d = +x[2]; }
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? [m >= 3 ? 2026 : 2027, m, d] : null;
}
/** 결정된 영화 일정과 작성 시간(1분 동안 기억) */
function sched_() {
  const C = CacheService.getScriptCache(), hit = C.get('sched'); if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.getActive(), cf = ss.getSheetByName('설정');
  const hv = cf.getRange('B5:B7').getValues(), h = (v, d) => v === '' || !isFinite(Number(v)) || Number(v) < 0 || Number(v) > 24 ? d : Number(v);
  const o = { all: hv[2][0] === true || /^(1|예|열기|true|o)$/i.test(String(hv[2][0]).trim()), from: h(hv[0][0], 14), to: h(hv[1][0], 24), films: rows_(sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7'), DEC_HEAD.length).map(r => ({ subject: r[0], key: r[2], ymd: ymd_(r[4]) })).filter(x => x.key) };
  C.put('sched', JSON.stringify(o), 60); return o;
}
/** state: undecided(결정 전) | before | open | after. 시각은 모두 한국 시간 */
function openState_(movie, now, graceMin) {
  const s = sched_(), list = s.films.filter(f => f.key === movie && f.ymd).map(f => {
    const base = Date.UTC(f.ymd[0], f.ymd[1] - 1, f.ymd[2]) - 9 * 3600000;
    return { subject: f.subject, m: f.ymd[1], d: f.ymd[2], a: base + s.from * 3600000, b: base + s.to * 3600000 };
  }).sort((x, y) => x.a - y.a);
  if (!list.length) return { state: 'undecided' };
  if (s.all) return { state: 'open', subject: list[0].subject, date: list[0].m + '/' + list[0].d, from: s.from, to: s.to, wait: 0, left: TEST_LEFT }; // [설정] B7 '열기': 시험용으로 모든 확정 영화를 엶
  const t = now.getTime(), grace = (graceMin || 0) * 60000;
  const f = list.find(x => t < x.b + grace) || list[list.length - 1];
  const state = t < f.a ? 'before' : t < f.b + grace ? 'open' : 'after';
  return { state: state, subject: f.subject, date: f.m + '/' + f.d, from: s.from, to: s.to, wait: Math.max(0, f.a - t), left: Math.max(0, f.b - t) };
}
/** 2027. 2. 말에 편집기에서 실행: 학생 비밀번호를 모두 지움 */
function clearPins() { const P = PropertiesService.getScriptProperties(); Object.keys(P.getProperties()).filter(k => k.indexOf('u:') === 0).forEach(k => P.deleteProperty(k)); }

/* ================= 영화 선정 ================= */
const CAND_SHEET = '후보 영화', PICK_SHEET = '영화 선정(희망)', DEC_SHEET = '결정된 영화';
const CAND_HEAD = ['교과', '순서', '1순위', '작품', '원제', '분', '활동 요약', '주의', '활동지 주소', '1지망', '2지망', '결정'];
const PICK_HEAD = ['제출 시각', '교과', '선생님', '대상 학년', '1지망', '2지망', '목록 밖 작품', '희망 날짜', '더 넣고 싶은 질문', '메모', 'key'];
const DEC_HEAD = ['교과', '대상 학년', '작품키', '작품', '상영 날짜', '비고', '결정 시각', 'key'];
const SITE = 'https://j333333766-hub.github.io/gw-yearend-movie/act/';

function sheet_(ss, name, head, color) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground(color).setFontColor('#ffffff');
    sh.setFrozenRows(1); if (head[head.length - 1] === 'key') sh.hideColumns(head.length);
  }
  return sh;
}
function setupChoose_(ss) {
  sheet_(ss, CAND_SHEET, CAND_HEAD, '#00a363'); sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c'); sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7');
  refreshCandidates_(ss);
}
function rows_(sh, n) { const last = sh.getLastRow(); return last > 1 ? sh.getRange(2, 1, last - 1, n).getValues() : []; }
function titleOf_(key) { const c = CANDIDATES.find(x => x[3] === key); return c ? c[4] : ''; }

/** [후보 영화]를 후보 목록 + 희망 수 + 결정으로 다시 씀 */
function refreshCandidates_(ss) {
  ss = ss || SpreadsheetApp.getActive();
  const sh = sheet_(ss, CAND_SHEET, CAND_HEAD, '#00a363');
  const picks = rows_(sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c'), PICK_HEAD.length);
  const decs = rows_(sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7'), DEC_HEAD.length);
  const cnt = (subj, key, col) => picks.filter(r => r[1] === subj && String(r[col]).indexOf('(' + key + ')') >= 0).length;
  const vals = CANDIDATES.map(c => {
    const d = decs.filter(r => r[0] === c[0] && r[2] === c[3]).map(r => '결정 ' + r[1] + (r[4] ? ' · ' + r[4] : ''));
    return [c[0], c[1], c[2], c[4], c[5], c[6], c[7], c[8], SITE + '?m=' + encodeURIComponent(c[3]) + '&s=' + encodeURIComponent(c[0]), cnt(c[0], c[3], 4), cnt(c[0], c[3], 5), d.join(' / ')];
  });
  const old = sh.getLastRow(); if (old > 1) sh.getRange(2, 1, old - 1, CAND_HEAD.length).setValues(Array.from({ length: old - 1 }, () => CAND_HEAD.map(() => '')));
  if (vals.length) sh.getRange(2, 1, vals.length, CAND_HEAD.length).setValues(vals);
}

const SUBJECTS = ['체육', '과학', '음악', '영어', '사회·역사', '수학', '국어', '미술', '진로·도덕', '교양'];
function grades_(v) { const g = String(v || '').split(/[^1-3]+/).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).sort(); return g.length && g.length < 3 ? g.join('·') + '학년' : '전체'; }
function film_(subj, key) { if (!key) return ''; const t = titleOf_(key); return t ? t + ' (' + key + ')' : ''; }

function choosePost_(d) {
  const subj = String(d.subject || '');
  if (SUBJECTS.indexOf(subj) < 0) return { ok: false, error: 'subject' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    if (d.action === 'pick') {
      const teacher = safe_(d.teacher, 12).trim();
      if (teacher.length < 2) return { ok: false, error: 'teacher' };
      const first = film_(subj, d.first), other = safe_(d.other, 60);
      if (!first && !other) return { ok: false, error: 'film' };
      const key = subj + '|' + teacher;
      const sh = sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c');
      const vals = [new Date(), subj, teacher, grades_(d.grades), first, film_(subj, d.second), other, safe_(d.dates, 120), safe_(d.question, 500), safe_(d.memo, 300), key];
      upsert_(sh, PICK_HEAD.length, key, vals);
    } else {
      const g = grades_(d.grades), key = subj + '|' + g;
      const sh = sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7');
      if (d.action === 'undecide') { const r = find_(sh, DEC_HEAD.length, key); if (r) sh.deleteRow(r); }
      else {
        const mk = safe_(d.key, 40), title = titleOf_(mk) || safe_(d.title, 60);
        if (!title) return { ok: false, error: 'film' };
        upsert_(sh, DEC_HEAD.length, key, [subj, g, titleOf_(mk) || /^[a-z0-9_]{2,40}$/.test(mk) ? mk : '', title, safe_(d.date, 60), safe_(d.memo, 200), new Date(), key]);
      }
    }
    refreshCandidates_(ss); CacheService.getScriptCache().remove('sched');
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function find_(sh, keyCol, key) {
  const last = sh.getLastRow(); if (last < 2) return 0;
  const f = sh.getRange(2, keyCol, last - 1, 1).createTextFinder(key).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}
function upsert_(sh, n, key, vals) { const r = find_(sh, n, key); if (r) sh.getRange(r, 1, 1, n).setValues([vals]); else sh.appendRow(vals); }

function chooseGet_(p) {
  const ss = SpreadsheetApp.getActive(), tz = Session.getScriptTimeZone();
  const f = v => v instanceof Date ? Utilities.formatDate(v, tz, 'MM.dd HH:mm') : v;
  const decs = rows_(sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7'), DEC_HEAD.length - 1).map(r => ({ subject: r[0], grades: r[1], key: r[2], title: r[3], date: r[4], memo: r[5], at: f(r[6]) }));
  if (p.action === 'chosen') return { ok: true, decided: decs.map(d => ({ subject: d.subject, grades: d.grades, key: d.key, title: d.title, date: d.date })) };
  const picks = rows_(sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c'), PICK_HEAD.length - 1).map(r => ({ at: f(r[0]), subject: r[1], teacher: r[2], grades: r[3], first: r[4], second: r[5], other: r[6], dates: r[7], question: r[8], memo: r[9] }));
  return { ok: true, admin: true, picks, decided: decs };
}
