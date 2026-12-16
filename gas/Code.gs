/**
 * 구월중 학년말 영화 감상 미션 — 기록 서버 (스프레드시트에 붙은 Apps Script)
 * 학생 화면(GitHub Pages act/) → doPost 로 진행 상황 저장 (학생·영화·교과마다 한 줄, 다시 보내면 그 줄을 갱신)
 * 대시보드(act/dashboard.html) → doGet?action=list&code=교사코드 로 읽기
 * 영화 선정(act/choose.html) → doPost action=pick(교과 선생님 희망)·decide(결정), doGet action=choose(현황)·chosen(결정 목록, 공개)
 *   시트: [후보 영화] 교과별 후보와 희망 수·결정 표시 / [영화 선정(희망)] 선생님별 희망 / [결정된 영화] 교과·학년별 결정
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
  if (!cf.getRange('B4').getValue()) cf.getRange('A4:B5').setValues([['선정 결정 코드', 'gwplan2026'], ['설명', '영화 선정 페이지에서 이 코드를 넣어야 [결정] 단추가 보입니다. 교과 선생님 희망 제출은 B1 교사 코드로 합니다.']]);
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
    if (d.action !== 'save') return out_({ ok: false, error: 'action' });
    const g = num_(d.grade, 1, 3), c = num_(d.cls, 1, 20), n = num_(d.no, 1, 50);
    const movie = safe_(d.movie, 40), subj = safe_(d.subject, 20);
    if (!g || !c || !n || !movie) return out_({ ok: false, error: 'who' });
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
      const vals = [now, movie, safe_(d.title, 60), subj, g, c, n, safe_(d.name, 12), safe_(d.stage, 10), num_(d.quiz, 0, 10), num_(d.quizTries, 0, 999),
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

function codes_() {
  const cf = SpreadsheetApp.getActive().getSheetByName('설정');
  return { teacher: String(cf.getRange('B1').getValue()), admin: String(cf.getRange('B4').getValue() || '') };
}
const SUBJECTS = ['체육', '과학', '음악', '영어', '사회·역사', '수학', '국어', '미술', '진로·도덕'];
function grades_(v) { const g = String(v || '').split(/[^1-3]+/).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).sort(); return g.length && g.length < 3 ? g.join('·') + '학년' : '전체'; }
function film_(subj, key) { if (!key) return ''; const t = titleOf_(key); return t ? t + ' (' + key + ')' : ''; }

function choosePost_(d) {
  const cd = codes_(), subj = String(d.subject || '');
  if (SUBJECTS.indexOf(subj) < 0) return { ok: false, error: 'subject' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    if (d.action === 'pick') {
      if (String(d.code || '') !== cd.teacher && String(d.code || '') !== cd.admin) return { ok: false, error: 'code' };
      const teacher = safe_(d.teacher, 12).trim();
      if (teacher.length < 2) return { ok: false, error: 'teacher' };
      const first = film_(subj, d.first), other = safe_(d.other, 60);
      if (!first && !other) return { ok: false, error: 'film' };
      const key = subj + '|' + teacher;
      const sh = sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c');
      const vals = [new Date(), subj, teacher, grades_(d.grades), first, film_(subj, d.second), other, safe_(d.dates, 120), safe_(d.question, 500), safe_(d.memo, 300), key];
      upsert_(sh, PICK_HEAD.length, key, vals);
    } else {
      if (!cd.admin || String(d.code || '') !== cd.admin) return { ok: false, error: 'admin' };
      const g = grades_(d.grades), key = subj + '|' + g;
      const sh = sheet_(ss, DEC_SHEET, DEC_HEAD, '#1a64b7');
      if (d.action === 'undecide') { const r = find_(sh, DEC_HEAD.length, key); if (r) sh.deleteRow(r); }
      else {
        const mk = safe_(d.key, 40), title = titleOf_(mk) || safe_(d.title, 60);
        if (!title) return { ok: false, error: 'film' };
        upsert_(sh, DEC_HEAD.length, key, [subj, g, titleOf_(mk) ? mk : '', title, safe_(d.date, 60), safe_(d.memo, 200), new Date(), key]);
      }
    }
    refreshCandidates_(ss);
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
  const cd = codes_(), code = String(p.code || '');
  const admin = !!cd.admin && code === cd.admin;
  if (code !== cd.teacher && !admin) return { ok: false, error: 'code' };
  const picks = rows_(sheet_(ss, PICK_SHEET, PICK_HEAD, '#f4731c'), PICK_HEAD.length - 1).map(r => ({ at: f(r[0]), subject: r[1], teacher: r[2], grades: r[3], first: r[4], second: r[5], other: r[6], dates: r[7], question: r[8], memo: r[9] }));
  return { ok: true, admin, picks, decided: decs };
}
