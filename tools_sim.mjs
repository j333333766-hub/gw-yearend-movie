// 자동 풀이 시험(사용법은 아래 첫 줄 주석). 준비: 빈 폴더에서 npm i puppeteer-core@23, 저장소 루트에서 python -m http.server 8765
// 활동지 자동 풀이 시험: node sim.mjs <repo> key:교과 [key:교과 ...]
// 로컬 서버(http://localhost:8765, 저장소 루트)가 떠 있어야 함. GAS 요청은 가짜 응답으로 막음(미리 보기 모드).
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [repo, ...jobs] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const results = [];
for (const job of jobs) {
  const [key, subj] = job.split(':');
  const d = JSON.parse(fs.readFileSync(`${repo}/act/data/${key}.json`, 'utf8'));
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 800 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console ' + m.text()); });
  await page.setRequestInterception(true);
  page.on('request', r => {
    if (/script\.google\.com/.test(r.url())) {
      const u = r.url(); const body = /action=open/.test(u) ? { ok: true, state: 'undecided' } : /action=chosen/.test(u) ? { ok: true, decided: [] } : { ok: true };
      return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    }
    r.continue();
  });
  const log = [];
  const clk = sel => page.$eval(sel, e => e.click());
  try {
    await page.goto(`http://localhost:8765/act/?m=${key}&s=${encodeURIComponent(subj)}`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#pv', { timeout: 10000 }); await clk('#pv');
    const stage = async k => { await page.waitForSelector(`.stage[data-k="${k}"]`); await clk(`.stage[data-k="${k}"]`); await sleep(300); };
    const txt = sel => page.$eval(sel, e => e.textContent.trim());
    // ① 퀴즈
    await stage('quiz');
    for (let i = 0; i < 10; i++) {
      await page.waitForSelector('.q');
      const q = await txt('.q'); let Q = d.quiz.find(x => x.q === q);
      if (d.quiz.filter(x => x.q === q).length > 1) { const pool = await page.$$eval('#pool .chipc', es => es.map(e => e.textContent.trim()).sort().join('|')); Q = d.quiz.find(x => x.q === q && x.items && [...x.items].sort().join('|') === pool); }
      if (!Q) throw new Error('퀴즈 문제 못 찾음: ' + q);
      if (Q.t === 'ox') await clk(`.opt[data-v="${Q.a ? 1 : 0}"]`);
      else if (Q.t === 'mc') await clk(`.opt[data-v="${Q.a}"]`);
      else { for (const it of Q.items) { const bs = await page.$$('#pool .chipc'); for (const b of bs) { if ((await b.evaluate(e => e.textContent.trim())) === it && !(await b.evaluate(e => e.classList.contains('used')))) { await b.evaluate(e => e.click()); break; } } } await clk('#chk'); }
      await page.waitForSelector('#fb .fb'); const ok = await page.$('#fb .fb.ok'); if (!ok) throw new Error('퀴즈 정답 처리 안 됨: ' + q);
      await clk('#nx'); await sleep(150);
    }
    const qres = await page.$eval('h2', e => e.textContent); log.push('퀴즈 ' + qres);
    await clk('#bk'); await sleep(300);
    // ② 게임
    await stage('game'); const g = d.game;
    if (g.type === 'match') {
      const n = g.pairs.length * 2, seen = {};
      for (let i = 0; i < n; i += 2) { for (const j of [i, i + 1]) { await clk(`.card2[data-i="${j}"]`); await sleep(80); seen[j] = await page.$eval(`.card2[data-i="${j}"]`, e => e.textContent.trim()); } await sleep(1300); }
      const pairOf = t => g.pairs.findIndex(p => p.includes(t)); const done = new Set();
      for (let i = 0; i < n; i++) { if (done.has(i)) continue; const isDone = await page.$eval(`.card2[data-i="${i}"]`, e => e.classList.contains('done')); if (isDone) { done.add(i); continue; }
        const j = Object.keys(seen).map(Number).find(j => j !== i && !done.has(j) && pairOf(seen[j]) === pairOf(seen[i]));
        await clk(`.card2[data-i="${i}"]`); await sleep(80); await clk(`.card2[data-i="${j}"]`); await sleep(300); done.add(i); done.add(j); }
    } else if (g.type === 'cipher') {
      for (const L of g.locks) { await page.waitForSelector('#ans'); await page.type('#ans', L.answer); await clk('#try'); await page.waitForSelector('#nx', { timeout: 3000 }).catch(() => { throw new Error('자물쇠 안 열림: ' + L.answer); }); await clk('#nx'); await sleep(200); }
    } else if (g.type === 'sort') {
      for (let i = 0; i < g.items.length; i++) { await page.waitForSelector('#sc'); const t = await txt('#sc'); const it = g.items.find(x => x.text === t); if (!it) throw new Error('분류 카드 못 찾음 ' + t); await clk(`.bins .btn[data-b="${it.bin}"]`); await sleep(it.why ? 1700 : 900); }
    } else if (g.type === 'chain') {
      for (const p of g.parts) { const bs = await page.$$('.pool .chipc'); for (const b of bs) if ((await b.evaluate(e => e.textContent.trim())) === p) { await b.evaluate(e => e.click()); break; } await sleep(80); }
      await clk('#chk'); await sleep(900);
    } else if (g.type === 'adventure') {
      for (const sc of g.scenes) { await page.waitForSelector('.scene'); const right = sc.choices.find(c => c.ok).t; const bs = await page.$$('.opt'); for (const b of bs) if ((await b.evaluate(e => e.textContent.trim())) === right) { await b.evaluate(e => e.click()); break; } await page.waitForSelector('#nx'); const ok = await page.$('#fb .fb.ok'); if (!ok) throw new Error('모험 정답 처리 안 됨'); await clk('#nx'); await sleep(200); }
    } else if (g.type === 'rhythm') {
      for (let i = 0; i < g.patterns.length; i++) {
        await page.waitForSelector('#go'); await clk('#go'); await sleep(100);
        await page.evaluate(() => { const r = window.__rt; const pad = document.querySelector('#pad'); for (let b = 0; b < r.bars; b++) r.xs.forEach(k => { const t = r.start + (b * 16 + k) * r.step; setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), (t - r.ac.currentTime) * 1000); }); });
        await page.waitForSelector('#nx', { timeout: 20000 }); const ok = await page.$('#fb .fb.ok'); if (!ok) throw new Error('리듬 실패 ' + (await txt('#fb'))); await clk('#nx'); await sleep(200);
      }
    }
    await page.waitForSelector('#bk', { timeout: 8000 }); log.push('게임 ' + (await txt('#gp h2'))); await clk('#bk'); await sleep(300);
    // ③ 교과
    await stage('subj'); const sm = d.subject[subj];
    for (const q of sm.items || []) {
      await page.waitForSelector('.q'); const shown = await txt('.q'); if (shown !== q.q) throw new Error('교과 문제 다름 [' + shown + '] vs [' + q.q + ']');
      if (q.t === 'num') { await page.type('#v', String(q.a)); await clk('#ok'); }
      else if (q.t === 'ox') await clk(`.opt[data-v="${q.a ? 1 : 0}"]`); else await clk(`.opt[data-v="${q.a}"]`);
      await page.waitForSelector('#nx'); await clk('#nx'); await sleep(150);
    }
    const filler = '오늘 본 영화에서 가장 기억에 남는 것은 주인공이 포기하지 않고 끝까지 노력하는 모습이었다 그 모습을 보며 나도 힘든 일이 있을 때 쉽게 포기하지 말아야겠다고 생각했다 영화를 보며 주인공의 선택이 왜 중요했는지 생각했고 나도 비슷한 상황이라면 용기를 내어 끝까지 해 보겠다고 다짐했다 그리고 친구들과 이야기를 나누고 싶다';
    if (sm.write && sm.write.parts) { for (let k = 0; k < sm.write.parts.length; k++) await page.type('#w' + k, filler); }
    else await page.type('#w', filler);
    await clk('#sv'); await sleep(400);
    // ④ 감상
    await stage('ref'); await clk('#st button[data-k="5"]'); await page.type('#qt', '기억에 남는 장면이에요'); await page.type('#rv', filler); await clk('#sv'); await sleep(800);
    const cert = await page.$('.cert'); if (!cert) throw new Error('통과 인증서 안 나옴');
    const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 392) errs.push('가로 넘침 ' + w);
    log.push('통과');
  } catch (e) { errs.push('실패 ' + e.message); }
  results.push(`${key}:${subj} — ${log.join(' / ')}${errs.length ? ' ⚠ ' + errs.join(' | ') : ''}`);
  await page.close();
}
await browser.close();
console.log(results.join('\n'));
