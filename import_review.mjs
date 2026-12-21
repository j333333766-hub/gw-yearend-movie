// 선생님이 고쳐 보낸 활동지 HTML을 학생 사이트 데이터에 반영:
//   node import_review.mjs <받은.html> [...]        → 바뀐 곳만 보여 줌(반영 안 함)
//   node import_review.mjs --write <받은.html> [...] → act/data/<key>.json 에 반영(원본은 act/data/_backup/ 에 보관)
// 반영 뒤: node tools_check.mjs → node build_review.mjs → 자동 풀이 시험 → commit·push
import fs from 'fs';
const args = process.argv.slice(2), write = args.includes('--write');
const files = args.filter(a => a !== '--write');
const show = v => typeof v === 'string' ? v : JSON.stringify(v);
function diff(a, b, path, out) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], path + (Array.isArray(a) ? `[${+k + 1}]` : '.' + k), out);
  } else out.push(`${path}\n    전: ${String(show(a)).slice(0, 160)}\n    후: ${String(show(b)).slice(0, 160)}`);
}
let bad = 0;
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const m = [...html.matchAll(/<script[^>]*id="activity-data"[^>]*>([\s\S]*?)<\/script>/g)].pop();
  if (!m) { console.log(`✗ ${f}: 데이터 칸(activity-data)을 찾지 못함`); bad++; continue; }
  let d; try { d = JSON.parse(m[1].replace(/<\\\//g, '</')); } catch (e) { console.log(`✗ ${f}: JSON 오류 ${e.message}`); bad++; continue; }
  const p = new URL(`./act/data/${d.key}.json`, import.meta.url);
  if (!d.key || !fs.existsSync(p)) { console.log(`✗ ${f}: 영화 키 ${d.key} 없음`); bad++; continue; }
  const old = JSON.parse(fs.readFileSync(p, 'utf8'));
  const memo = d.review_memo, subj = d.review_subject; delete d.review_memo; delete d.review_subject;
  // 엔진이 쓰는 칸 밖의 것은 버리지 않고 알림
  const out = []; diff(old, d, d.key, out);
  console.log(`\n■ ${f}\n  영화 ${d.key} · 교과 ${subj} · 바뀐 곳 ${out.length}개${memo ? `\n  선생님 메모: ${memo}` : ''}`);
  out.forEach(x => console.log('  - ' + x));
  if (write && out.length) {
    fs.mkdirSync(new URL('./act/data/_backup/', import.meta.url), { recursive: true });
    fs.copyFileSync(p, new URL(`./act/data/_backup/${d.key}.${Date.now()}.json`, import.meta.url));
    fs.writeFileSync(p, JSON.stringify(d, null, 1) + '\n');
    console.log('  → 반영함');
  }
}
if (!write) console.log('\n(미리 보기만 했어요. 반영하려면 --write)');
process.exit(bad ? 1 : 0);
