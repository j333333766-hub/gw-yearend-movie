// 활동지 데이터 검사 + list.json 만들기:  node tools_check.mjs
import fs from 'fs';
const dir = new URL('./act/data/', import.meta.url);
const ORDER = ['nyad','hustle','phoenix','icarus','windmill','attenborough','overmoon','jung_e','vivo','leo','tick','enola','klaus','sugar','seabeast','6888','dig','mogadishu','mitchells','infinity','prime','orion','matilda','girl20','wallace','chickenrun','social','nimona','august','hidden','ironman','finale'];
const errs = [], list = [];
for (const k of ORDER) {
  const f = new URL(k + '.json', dir);
  if (!fs.existsSync(f)) { errs.push(`${k}: 파일 없음`); continue; }
  let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { errs.push(`${k}: JSON 오류 ${e.message}`); continue; }
  const E = m => errs.push(`${k}: ${m}`);
  if (d.key !== k) E('key 다름');
  ['title','en','year','min','subjects','quiz','game','subject'].forEach(x => d[x] == null && E('없음 ' + x));
  if (!Array.isArray(d.quiz) || d.quiz.length !== 10) E('quiz 10개 아님');
  (d.quiz || []).forEach((q, i) => {
    if (!q.q && q.t !== 'order') E(`quiz${i+1} 질문 없음`);
    if (q.t === 'ox' && typeof q.a !== 'boolean') E(`quiz${i+1} ox a`);
    if (q.t === 'mc' && (!Array.isArray(q.o) || q.o.length !== 4 || !(q.a >= 0 && q.a < 4))) E(`quiz${i+1} mc`);
    if (q.t === 'order' && (!Array.isArray(q.items) || q.items.length < 3 || new Set(q.items).size !== q.items.length)) E(`quiz${i+1} order`);
    if (!['ox','mc','order'].includes(q.t)) E(`quiz${i+1} 종류 ${q.t}`);
  });
  const g = d.game || {};
  const G = {
    match: () => g.pairs?.length === 6 && new Set(g.pairs.flat()).size === 12,
    cipher: () => g.locks?.length >= 3 && g.locks.every(l => l.clue && l.answer),
    sort: () => g.bins?.length >= 2 && g.items?.length >= 6 && g.items.every(it => it.bin >= 0 && it.bin < g.bins.length),
    chain: () => g.slots?.length >= 3 && g.parts?.length === g.slots.length && new Set([...g.parts, ...(g.decoys||[])]).size === g.parts.length + (g.decoys||[]).length,
    adventure: () => g.scenes?.length >= 4 && g.scenes.every(s => s.choices?.filter(c => c.ok).length === 1),
    rhythm: () => g.patterns?.length >= 1 && g.patterns.every(p => /^[x.]{16}$/.test(p.steps)),
  };
  if (!G[g.type]) E('game type ' + g.type); else if (!G[g.type]()) E('game 규격 어긋남 ' + g.type);
  for (const s of d.subjects || []) {
    const sm = d.subject?.[s]; if (!sm) { E('교과 미션 없음 ' + s); continue; }
    (sm.items || []).forEach((q, i) => { if (q.t === 'num' && typeof q.a !== 'number') E(`${s} item${i+1} num a`); if (q.t === 'mc' && (q.o?.length < 2 || q.a == null)) E(`${s} item${i+1} mc`); });
    if (!sm.write?.q && !(sm.write?.parts?.length && sm.write.parts.every(x => x.q))) E(s + ' write 없음');
  }
  if (!fs.existsSync(new URL('../../posters/' + k + '.jpg', dir))) E('포스터 없음');
  list.push({ key: k, title: d.title, en: d.en, year: d.year, min: d.min, subjects: d.subjects, game: g.type });
}
fs.writeFileSync(new URL('list.json', dir), JSON.stringify(list, null, 1));
console.log('영화', list.length, '편 · 오류', errs.length); errs.forEach(e => console.log(' -', e));

// 영화 선정용 후보 목록 → Apps Script(gas/Candidates.gs)
const cand = JSON.parse(fs.readFileSync(new URL('candidates.json', dir), 'utf8'));
cand.forEach(c => { if (!list.some(m => m.key === c.key)) console.log(' - 후보에 활동지 없는 영화:', c.key); });
fs.writeFileSync(new URL('../../gas/Candidates.gs', dir), '/** 자동 생성(tools_check.mjs) — 손으로 고치지 말고 추천표 생성기(gen.py)를 고친 뒤 다시 만들기 */\nconst CANDIDATES = ' + JSON.stringify(cand.map(c => [c.subject, c.order, c.star ? '★' : '', c.key, c.title, c.en, c.min, c.why, c.note])) + ';\n');
console.log('후보', cand.length, '건 → gas/Candidates.gs');
