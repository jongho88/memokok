// 공휴일·기념일 (기기 안에서 계산 — 인터넷 필요 없음)
// 미국(연방 공휴일 + 기념일), 한국(법정 공휴일·대체공휴일 + 기념일). 임시공휴일은 포함하지 않아요.
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const addD = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; };
const nthWd = (y, m, wd, n) => { const first = dow(y, m, 1); return 1 + ((wd - first + 7) % 7) + (n - 1) * 7; };
const lastWd = (y, m, wd) => { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return last - ((dow(y, m, last) - wd + 7) % 7); };

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return [mo, da];
}

// 음력 날짜 찾기 (기기에 내장된 중국력 사용)
let lf = null;
try { lf = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'UTC' }); } catch (e) { lf = null; }
function findLunar(y, m1, d1, m2, d2, lm, ld) {
  if (!lf) return null;
  for (let t = Date.UTC(y, m1 - 1, d1); t <= Date.UTC(y, m2 - 1, d2); t += 864e5) {
    const p = lf.formatToParts(new Date(t + 12 * 36e5)), M = p.find(x => x.type === 'month').value, D = p.find(x => x.type === 'day').value;
    if (M === String(lm) && D === String(ld)) { const x = new Date(t); return [x.getUTCMonth() + 1, x.getUTCDate()]; }
  }
  return null;
}

const cache = {};
function build(y) {
  const out = {};   // ymd -> [{name, off, c}]
  const add = (m, d, name, off, c) => { const k = key(y, m, d); (out[k] = out[k] || []).push({ name, off, c }); };
  const addK = (arr, name, off, c) => add(arr[0], arr[1], name, off, c);

  // ── 미국 ──
  add(1, 1, '새해 첫날', 1, 'us');
  add(1, nthWd(y, 1, 1, 3), '마틴 루터 킹 데이', 1, 'us');
  add(2, nthWd(y, 2, 1, 3), '대통령의 날', 1, 'us');
  add(5, lastWd(y, 5, 1), '메모리얼 데이', 1, 'us');
  if (y >= 2021) add(6, 19, '준틴스', 1, 'us');
  add(7, 4, '독립기념일', 1, 'us');
  add(9, nthWd(y, 9, 1, 1), '노동절', 1, 'us');
  add(10, nthWd(y, 10, 1, 2), '콜럼버스 데이', 1, 'us');
  add(11, 11, '재향군인의 날', 1, 'us');
  add(11, nthWd(y, 11, 4, 4), '추수감사절', 1, 'us');
  add(12, 25, '크리스마스', 1, 'us');
  add(2, 14, '밸런타인데이', 0, 'us');
  addK(easter(y), '부활절', 0, 'us');
  add(5, nthWd(y, 5, 0, 2), '어머니의 날', 0, 'us');
  add(6, nthWd(y, 6, 0, 3), '아버지의 날', 0, 'us');
  add(10, 31, '핼러윈', 0, 'us');

  // ── 한국 ──
  const sol = findLunar(y, 1, 15, 2, 25, 1, 1);
  const chu = findLunar(y, 9, 1, 10, 15, 8, 15);
  const bud = findLunar(y, 4, 20, 6, 20, 4, 8);
  const rows = [];
  const push = (m, d, name, sub, grp) => rows.push({ m, d, name, sub, grp });
  [[1, 1, '새해 첫날', 0], [3, 1, '삼일절', 2], [5, 5, '어린이날', 2], [6, 6, '현충일', 0], [8, 15, '광복절', 2], [10, 3, '개천절', 2], [10, 9, '한글날', 2], [12, 25, '크리스마스', 2]].forEach(r => push(r[0], r[1], r[2], r[3], r[2]));
  if (sol) { [-1, 0, 1].forEach(n => { const t = addD(y, sol[0], sol[1], n); push(t[1], t[2], n ? '설날 연휴' : '설날', 1, '설날'); }); }
  if (bud) push(bud[0], bud[1], '부처님오신날', 2, '부처님오신날');
  if (chu) { [-1, 0, 1].forEach(n => { const t = addD(y, chu[0], chu[1], n); push(t[1], t[2], n ? '추석 연휴' : '추석', 1, '추석'); }); }
  // 공휴일 날짜 집합 (대체공휴일 계산용)
  const taken = new Set(rows.map(r => key(y, r.m, r.d)));
  rows.forEach(r => add(r.m, r.d, r.name, 1, 'kr'));
  // 대체공휴일
  const groups = {};
  rows.forEach(r => { (groups[r.grp] = groups[r.grp] || []).push(r); });
  Object.values(groups).forEach(g => {
    const sub = g[0].sub; if (!sub) return;
    const hit = g.some(r => { const w = dow(y, r.m, r.d); return sub === 1 ? w === 0 : (w === 0 || w === 6); });
    if (!hit) return;
    const last = g[g.length - 1];
    let t = addD(y, last.m, last.d, 1);
    for (let i = 0; i < 10; i++) { const w = dow(t[0], t[1], t[2]), k = key(t[0], t[1], t[2]); if (w !== 0 && w !== 6 && !taken.has(k)) break; t = addD(t[0], t[1], t[2], 1); }
    taken.add(key(t[0], t[1], t[2]));
    const k = key(t[0], t[1], t[2]); (out[k] = out[k] || []).push({ name: g[0].grp + ' 대체공휴일', off: 1, c: 'kr' });
  });
  // 기념일 (쉬는 날 아님)
  add(2, 14, '밸런타인데이', 0, 'kr');
  add(5, 1, '근로자의 날', 0, 'kr');
  add(5, 8, '어버이날', 0, 'kr');
  add(5, 15, '스승의 날', 0, 'kr');
  add(7, 17, '제헌절', 0, 'kr');
  return out;
}

const EN = {
  '새해 첫날': "New Year's Day", '마틴 루터 킹 데이': 'Martin Luther King Jr. Day', '대통령의 날': "Presidents' Day", '메모리얼 데이': 'Memorial Day', '준틴스': 'Juneteenth',
  '독립기념일': 'Independence Day', '노동절': 'Labor Day', '콜럼버스 데이': 'Columbus Day', '재향군인의 날': 'Veterans Day', '추수감사절': 'Thanksgiving', '크리스마스': 'Christmas',
  '밸런타인데이': "Valentine's Day", '부활절': 'Easter', '어머니의 날': "Mother's Day", '아버지의 날': "Father's Day", '핼러윈': 'Halloween',
  '삼일절': 'Independence Movement Day', '어린이날': "Children's Day", '현충일': 'Korean Memorial Day', '광복절': 'Liberation Day', '개천절': 'National Foundation Day', '한글날': 'Hangul Day',
  '설날': 'Seollal (Lunar New Year)', '설날 연휴': 'Seollal holiday', '부처님오신날': "Buddha's Birthday", '추석': 'Chuseok', '추석 연휴': 'Chuseok holiday',
  '근로자의 날': 'Workers\' Day', '어버이날': "Parents' Day", '스승의 날': "Teachers' Day", '제헌절': 'Constitution Day'
};
const trName = n => n.endsWith(' 대체공휴일') ? (EN[n.slice(0, -6)] || n.slice(0, -6)) + ' (observed)' : (EN[n] || n);

// mode: 'off' | 'us' | 'kr' | 'both'  /  lang: 'ko' | 'en'
function holidaysOn(ds, mode, lang) {
  if (!mode || mode === 'off') return [];
  const y = +ds.slice(0, 4);
  if (!cache[y]) cache[y] = build(y);
  const seen = new Set(), res = [];
  (cache[y][ds] || []).forEach(h => {
    if (mode !== 'both' && h.c !== mode) return;
    if (seen.has(h.name)) { const f = res.find(x => x.name === h.name); if (f) f.c = 'both'; return; }
    seen.add(h.name); res.push({ ...h });
  });
  return lang === 'en' ? res.map(h => ({ ...h, name: trName(h.name) })) : res;
}
export { holidaysOn };
