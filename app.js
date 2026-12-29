import { Cloud, appUrl, kakaoJsKey } from './cloud.js';
import { holidaysOn } from './holidays.js';
import { createStore, browserStorage } from './store.js';
import { createSpaceModule } from './space.js';
const APP_VERSION = '1.28.0';
{
document.getElementById('ver').textContent = 'v' + APP_VERSION;
const $ = s => document.querySelector(s);
let LANG = (() => { try { const v = localStorage.getItem('memokok.lang'); if (v === 'ko' || v === 'en') return v; } catch (e) {} return /^ko/i.test(navigator.language || '') ? 'ko' : 'en'; })();
const L = (ko, en) => LANG === 'ko' ? ko : en;
const shortD = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const hols = ds => holidaysOn(ds, holMode(), LANG);
const holMode = () => { try { return localStorage.getItem('memokok.hol') || 'both'; } catch (e) { return 'both'; } };
const holPills = ds => hols(ds).map(h => `<span class="hol${h.off ? ' off' : ''}">${h.c === 'us' ? '🇺🇸 ' : h.c === 'kr' ? '🇰🇷 ' : ''}${esc(h.name)}</span>`).join('');
let repCustom = null, user = null, authErr = '', trashAll = false, resetOpen = false;
let cmpShare = false;
let backToCal = null; // 달력 '일정 추가'로 왔으면 저장 후 달력으로 돌아감
let wheel = null; // 일정 날짜·시간 바퀴: { id, which: 'start'|'end', timed, d, h12, ap, mi, dur }
const WDS = () => LANG === 'ko' ? [...'일월화수목금토'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const rep = k => MK.Repeat.label(k, LANG);
const evTitle = s => s === '일정' ? L('일정', 'Event') : s;
const LOC = () => LANG === 'ko' ? 'ko-KR' : 'en-US';
const spanDays = (a, b) => Math.round((MK.fromYmd(b) - MK.fromYmd(a)) / 864e5) + 1;
const dayN = n => L(n + '일', n + (n === 1 ? ' day' : ' days'));
const cnt = n => L(n + '개', String(n));
let nShown = 50; // 메모 탭에서 지금 그린 메모 수
let S = null, tab = 'today', calM = null, calSel = null, calAll = true, query = '', nFilter = 'all', nView = 'all', sheetCtx = null;

// 기기 저장·로그인 기다리기·동기화는 store.js가, 일정 공유(가족 공간)는 space.js가 맡아요. (서버는 cloud.js, 기기 저장소는 localStorage)
const store = createStore({ storage: browserStorage(), cloud: Cloud, normalize: D => refreshTitles(D), spaceId: () => sp.spaceId });
const save = () => { bump(); store.save(); }, saveLocal = () => { bump(); store.saveLocal(); };
const me = () => ({ name: (user && (user.name || (user.email || '').split('@')[0])) || L('나', 'Me') });
const initialOf = uid => { const m = sp.space && sp.space.memberInfo && sp.space.memberInfo[uid]; return [...((m && m.name) || '?')][0]; };
const nameOf = uid => { const m = sp.space && sp.space.memberInfo && sp.space.memberInfo[uid]; return (m && m.name) || L('가족', 'Member'); };
const isShared = n => !!(n && n.shared);
const evShared = e => isShared(noteById(e.noteId));
function shareRule(n) {
  if (!sp.spaceId) return;
  if (n.by && user && n.by !== user.uid) { n.shared = true; return; }
  n.shared = !!n.shareOn;
}
const dropEv = id => { for (const e of Object.values(S.ev)) if (e.noteId === id) delete S.ev[e.id]; bump(); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => new Date();
const todayD = () => MK.sod(now());
const nowHM = () => { const d = now(); return MK.pad(d.getHours()) + ':' + MK.pad(d.getMinutes()); };

function fmtDay(s) {
  const d = MK.fromYmd(s), diff = Math.round((d - todayD()) / 864e5);
  const base = LANG === 'ko' ? `${d.getMonth() + 1}/${d.getDate()}(${WDS()[d.getDay()]})` : `${WDS()[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
  const yr = d.getFullYear() !== todayD().getFullYear() ? L(`${d.getFullYear()}년 `, `${d.getFullYear()} `) : ''; // 올해가 아니면 연도도 보여요
  return diff === 0 ? L('오늘', 'Today') : diff === 1 ? L('내일', 'Tomorrow') : diff === 2 ? L('모레', base) : yr + base;
}
const fullDay = s => { const d = MK.fromYmd(s); return LANG === 'ko' ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${WDS()[d.getDay()]}요일` : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
const dayShort = s => { const d = MK.fromYmd(s), md = `${d.getMonth() + 1}/${d.getDate()}`; return LANG === 'ko' ? `${md} ${WDS()[d.getDay()]}` : `${WDS()[d.getDay()]} ${md}`; };
function fmtT(t) { if (!t) return null; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? L('오전', 'AM') : L('오후', 'PM'); h = h % 12 || 12; return { ap, hm: `${h}:${MK.pad(m)}` }; }
const tLabel = t => { const f = fmtT(t); return f ? (LANG === 'ko' ? `${f.ap} ${f.hm}` : `${f.hm} ${f.ap}`) : L('종일', 'All day'); };

/* ---------- data ---------- */
const live = () => S.notes.filter(n => !n.del);
// 속도: 화면을 한 번 그리는 동안 같은 계산을 되풀이하지 않도록 결과를 기억해요.
// 데이터가 바뀌면(저장, 일정 다시 만들기, 화면 다시 그리기) gen을 올려서 기억을 버려요.
let gen = 0;
const bump = () => { gen++; };
const memo = f => { let g = -1, v; return () => { if (g !== gen) { v = f(); g = gen; } return v; }; };
const noteIdx = memo(() => new Map(S.notes.map(n => [n.id, n])));
const noteById = id => noteIdx().get(id) || S.notes.find(n => n.id === id);
const evLive = memo(() => Object.values(S.ev).filter(e => { const n = noteById(e.noteId); return n && !n.del; }));
const evByNote = memo(() => { const m = new Map(); for (const e of evLive()) { if (!m.has(e.noteId)) m.set(e.noteId, []); m.get(e.noteId).push(e); } return m; });
const evsOf = id => evByNote().get(id) || [];

function syncNote(n) {
  const created = [], sugg = [], keys = new Set();
  for (const x of MK.readNote(n.text, now())) { // 날짜 줄과 시간 줄이 나뉘어 있으면 한 일정으로 묶여 와요
    const key = x.key, p = x.when;
    if (n.ign.includes(key)) continue;
    keys.add(key);
    const id = n.id + ':' + key;
    if (!S.ev[id]) {
      S.ev[id] = { id, noteId: n.id, key, title: x.title, date: p.date, end: p.end || null, time: p.time, repeat: p.repeat, kind: p.kind, tags: [...x.tags], people: [...x.people], logs: {}, skips: [], manual: false };
      created.push(S.ev[id]);
    }
  }
  for (const e of Object.values(S.ev)) if (e.noteId === n.id && !keys.has(e.key)) delete S.ev[e.id];
  bump();
  return { created, sugg };
}
// 예전에 저장된 일정 제목·태그·사람을 지금 읽기 규칙으로 다시 맞춰요. (날짜가 아니게 된 줄의 자동 일정은 지움) (제목은 직접 고칠 수 없어서 항상 메모 글에서 나와요)
function refreshTitles(D = S) {
  let ch = false;
  for (const e of Object.values(D.ev)) {
    const n = D.notes.find(x => x.id === e.noteId); if (!n) continue;
    const hs = n.text.split('\n').map(MK.hash); if (!e.key.split('+').every(h => hs.includes(h))) continue;
    const r = MK.readNote(n.text, new Date(n.c)).find(x => x.key === e.key);
    // 읽기 규칙이 바뀌어 더는 날짜가 아닌 줄("Pho Today에서")에서 자동으로 생긴 일정은 지워요. 직접 고쳤거나 기록이 있으면 둬요.
    if (!r && !e.manual && !Object.keys(e.logs || {}).length) { delete D.ev[e.id]; ch = true; continue; }
    if (!r) continue;
    if (r.title !== e.title || JSON.stringify(r.tags) !== JSON.stringify(e.tags) || JSON.stringify(r.people) !== JSON.stringify(e.people)) { e.title = r.title; e.tags = [...r.tags]; e.people = [...r.people]; ch = true; }
  }
  return ch;
}
function suggestions(n) {
  const out = [];
  n.text.split('\n').forEach(line => {
    const r = MK.read(line, now()), p = r.when; if (true) return; // '확인 필요' 기능은 없앴어요 (날짜가 애매해도 바로 일정으로)
    const key = MK.hash(line);
    if (!n.ign.includes(key) && !n.acc.includes(key)) out.push({ key, line, p });
  });
  return out;
}
const evOrder = e => { const n = noteById(e.noteId); return n ? n.c || 0 : 0; };
const occOn = d => evLive().filter(e => MK.Repeat.occurs(e, d)).sort((a, b) => (a.time || '').localeCompare(b.time || '') || evOrder(a) - evOrder(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
function nextOcc(e, from, max = 400) { for (let i = 0; i <= max; i++) { const d = MK.addDays(from, i); if (MK.Repeat.occurs(e, d)) return d; } return null; }
function todos() {
  const out = [];
  for (const n of live()) n.text.split('\n').forEach((line, i) => {
    const r = MK.read(line, new Date(n.c)); if (!r.todo) return;
    out.push({ n, i, done: r.todo.done, text: r.title, raw: line.replace(MK.TODO_RE, ''), due: r.when ? r.when.date : null });
  });
  return out;
}
// 중요 표시(깃발): 일정에만 — e.imp
const pend = new Set();   // 오늘 화면에서 막 체크해서 '확인'을 기다리는 할 일
function toggleTodo(noteId, i) {
  const n = noteById(noteId); const L = n.text.split('\n');
  L[i] = L[i].replace(MK.TODO_RE, m => /☐/.test(m) ? m.replace('☐', '☑') : /[☑✅]/.test(m) ? m.replace(/[☑✅]/u, '☐') : /\[\s?\]/.test(m) ? m.replace(/\[\s?\]/, '[x]') : m.replace(/\[[xXvV]\]/, '[ ]'));
  n.text = L.join('\n'); n.u = Date.now(); save(); render();
}
function reflections() {
  const out = [], t = todayD(), hm = nowHM();
  for (let k = 3; k >= 0; k--) {
    const d = MK.addDays(t, -k), ds = MK.ymd(d);
    for (const e of occOn(d)) {
      if (e.kind === 'anniv' || e.repeat === 'daily') continue;
      if (k === 0 && (!e.time || e.time > hm)) continue;
      if (e.logs[ds] || e.skips.includes(ds)) continue;
      out.push({ e, ds });
    }
  }
  return out.slice(-3).reverse();
}
function annivSoon() {
  const t = todayD();
  return evLive().filter(e => e.kind === 'anniv').map(e => ({ e, d: nextOcc(e, t, 366) })).filter(x => x.d && (x.d - t) / 864e5 <= 14).map(x => ({ ...x, n: Math.round((x.d - t) / 864e5) })).sort((a, b) => a.n - b.n);
}
function allTags() { const m = {}; for (const n of live()) for (const t of MK.tags(n.text)) m[t] = (m[t] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); }
function allPeople() { const m = {}; for (const n of live()) for (const p of MK.people(n.text)) m[p] = (m[p] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); }

/* ---------- pieces ---------- */
function chipsFor(text, base, tap, nid) {
  const out = [], b = base || now(), evs = new Map(MK.readNote(text, b).map(x => [x.li, x]));
  text.split('\n').forEach((line, li) => {
    const r = MK.read(line, b), x = evs.get(li), s = x && nid && S.ev[nid + ':' + x.key];
    // 일정 칩은 묶인 일정 하나에 하나. 저장된 일정이 있으면 그 날짜·시간(직접 고친 것 포함)을 보여줘요
    const p = !x ? r.when : s ? { ...x.when, date: s.date, end: s.end, time: s.time, repeat: s.repeat, kind: s.kind } : x.when;
    if (r.todo) { if (!p || (tap && !line.replace(MK.TODO_RE, '').trim())) return; out.push(`<span class="chip tdc">${L('할 일', 'To-do')}${p ? ' · ' + esc(L(fmtDay(p.date) + '까지', 'due ' + fmtDay(p.date))) : ''}</span>`); return; }
    if (!x) return;
    const lab = p.end ? `${shortD(p.date)} ~ ${shortD(p.end)} (${dayN(spanDays(p.date, p.end))})` : `${fmtDay(p.date)} ${tLabel(p.time)}${p.repeat ? ' · ' + rep(p.repeat) : ''}`;
    const body = false ? `${L('확인 필요', 'Please check')} · ${esc(lab)}` : `${p.kind === 'anniv' ? L('기념일', 'Anniversary') : L('일정', 'Event')} · ${esc(lab)}`, cls = 'chip ev';
    // 입력창에서는 일정 칩을 누르면 바퀴로 날짜·시간을 고쳐요
    out.push(tap && !p.end && !p.repeat ? `<button type="button" class="${cls} tap" data-act="cmpWheel" data-ln="${li}" aria-label="${L('날짜·시간 고치기', 'Change date and time')}"><span${wheel && wheel.id === CMPW && wheel.ln === li ? ' id="whPrev"' : ''}>${body}</span></button>` : `<span class="${cls}">${body}</span>`);
  });
  for (const t of MK.tags(text)) out.push(`<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`);
  for (const p of MK.people(text)) out.push(`<span class="chip per" data-per="${esc(p)}">@${esc(p)}</span>`);
  return out.join('');
}
// 입력창 칩: 읽은 결과 (일정 칩은 눌러서 바퀴로 고쳐요)
const cmpChipsHTML = txt => txt.trim() ? chipsFor(txt, null, true) : '';
// 빠른 입력 줄: 할 일 — 입력창 안에 고정 (키보드 위에 붙이면 아이폰에서 흔들려서)
const qrowHTML = () => `<div class="qrow">${[['chk', '<svg class="qic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9.5"/></svg>' + L('할 일', 'To-do')]].map(([q, lab]) => `<button type="button" class="chip qk" data-act="qIns" data-q="${q}">${lab}</button>`).join('')}</div>`;
function qInsert(t, q) {
  if (!t) return;
  const v = t.value, a = t.selectionStart ?? v.length, z = t.selectionEnd ?? v.length; let pos;
  if (q === 'chk') {
    const ls = v.lastIndexOf('\n', a - 1) + 1;
    if (MK.TODO_RE.test(v.slice(ls))) { t.focus(); return; }
    t.value = v.slice(0, ls) + '☐ ' + v.slice(ls); pos = a + 2; // 진짜 네모 글자
  } else {
    const pre = a > 0 && !/\s/.test(v[a - 1]) ? ' ' : '';
    t.value = v.slice(0, a) + pre + q + v.slice(z); pos = a + pre.length + 1;
  }
  t.focus(); t.setSelectionRange(pos, pos);
  t.dispatchEvent(new Event('input', { bubbles: true }));
}
// 빠른 입력 버튼을 눌러도 입력창 포커스(키보드)가 유지되게
document.addEventListener('pointerdown', e => { if (e.target.closest('.qrow button')) e.preventDefault(); });
function cmpInsert(v) {
  const c = $('#cmp'); if (!c) return;
  c.value = v + c.value.replace(/^\s+/, ''); c.focus(); c.setSelectionRange(c.value.length, c.value.length);
  $('#cmpChips').innerHTML = cmpChipsHTML(c.value); c.dispatchEvent(new Event('input', { bubbles: true }));
}
// 입력창 칩 바퀴: 메모 일정 편집의 바퀴를 그대로 쓰고, 끝나면 입력창 글의 날짜·시간을 고쳐 써요
const CMPW = '__cmp';
let cmpEv = null;
function cmpWheelOpen(li) {
  const c = $('#cmp'); if (!c) return;
  const x = MK.readNote(c.value, now()).find(y => y.li === li), p = x && x.when; if (!p) return;
  if (wheel && wheel.id === CMPW && wheel.ln === li) { cmpWheelClose(); return; }
  cmpEv = { id: CMPW, date: p.date, time: p.time || null, end: null, endTime: null };
  wheelOpen(cmpEv, 'start'); wheel.ln = li; wheel.ti = x.ti;
  $('#cmpChips').innerHTML = cmpChipsHTML(c.value);
  const box = $('#cmpWheel'); box.innerHTML = wheelHTML(); box.hidden = false; wheelInit();
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function cmpWheelClose() {
  if (!wheel || wheel.id !== CMPW) return;
  wheel = null; cmpEv = null; const box = $('#cmpWheel'); if (box) { box.hidden = true; box.innerHTML = ''; }
  const c = $('#cmp'); if (c) $('#cmpChips').innerHTML = cmpChipsHTML(c.value);
}
function cmpWheelDone() {
  document.querySelectorAll('#cmpWheel .wc').forEach(wheelRead);
  const w = wheel, c = $('#cmp'); if (!w || !c) return cmpWheelClose();
  const lines = c.value.split('\n'), t = w.timed ? whTime(w) : null;
  const nl = rewriteLines(lines, w.ln, w.ti, w.d, t, { rel: true });
  cmpWheelClose();
  if (!nl) { toast(L('글에서 날짜를 바꾸기 어려워요. 직접 고쳐 주세요.', "Couldn't change the date in the text. Please edit it directly.")); return; }
  c.value = nl.join('\n'); cmpFit(true);
  $('#cmpChips').innerHTML = cmpChipsHTML(c.value); c.focus();
}
// 일정이 들어 있는 메모의 나머지 줄(장소·준비물 등)을 일정 밑에 그대로 보여 줘요. 다른 일정 줄은 빼요.
// 일정에 보여줄 줄: 같은 메모의 줄을 쓴 순서대로 (날짜 줄은 제목으로, 다른 일정 줄은 빼고).
// 첫 줄은 굵은 제목, 나머지는 회색 설명으로 써요 (달력 목록과 메모 화면 일정 카드가 같게).
function evLines(e) {
  const n = noteById(e.noteId); if (!n) return [esc(evTitle(e.title))];
  const xs = MK.readNote(n.text, new Date(n.c)), me = xs.find(x => x.key === e.key), hs = e.key.split('+');
  const mine = new Map(me ? me.parts.map(p => [p.i, p.text]) : []), other = new Set();
  for (const x of xs) if (x !== me) x.parts.forEach(p => other.add(p.i));
  const out = [];
  n.text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    if (mine.has(i)) { const t = mine.get(i); if (t) out.push(esc(evTitle(t))); return; }
    if (!me && hs.includes(MK.hash(line))) { out.push(esc(evTitle(e.title))); return; } // 직접 고친 일정인데 글은 더는 날짜가 아닐 때
    if (other.has(i)) return; // 다른 일정의 줄
    const r = MK.read(line, new Date(n.c));
    out.push(r.todo ? `<span class="${r.todo.done ? 'dn' : ''}">${r.todo.done ? '☑' : '☐'} ${esc(r.body)}</span>` : esc(r.body || line.trim()));
  });
  return out.length ? out : [esc(evTitle(e.title))];
}
const evHead = e => { const l = evLines(e); return `<div class="ttl">${l[0]}</div>${l.length > 1 ? `<div class="det">${l.slice(1).join('<br>')}</div>` : ''}`; };
const shDot = n => `<span class="ini shdot" role="img" aria-label="${L('공유 · ', 'Shared · ')}${esc(nameOf(n && n.by))}">${esc(initialOf(n && n.by))}</span>`; // <b>로 쓰면 시간 글씨(22px) 스타일을 받아서 글자가 잘려요
function evRow(e, ds, opts = {}) {
  const f = fmtT(e.time), past = opts.past, sh = evShared(e);
  const meta = [];
  if (opts.showDay) meta.push(`<span class="chip">${esc(fmtDay(ds))}</span>`);
  if (e.repeat && e.kind !== 'anniv') meta.push(`<span class="chip">${rep(e.repeat)}</span>`);
  if (e.kind === 'anniv') meta.push(`<span class="chip">${L('기념일', 'Anniversary')}</span>`);
  if (MK.Repeat.isRange(e)) { const tot = spanDays(e.date, e.end), nth = spanDays(e.date, ds); meta.unshift(opts.compact ? `<span class="chip ev">~${shortD(e.end)}</span>` : `<span class="chip ev">${shortD(e.date)} ~ ${shortD(e.end)} · ${L(`${nth}/${tot}일째`, `Day ${nth}/${tot}`)}</span>`); }
  const log = e.logs[ds] ? `<div class="log"><b>${L('기록', 'Log')}</b>${esc(e.logs[ds])}</div>` : '';
  return `<div class="evr ${e.kind === 'anniv' ? 'anniv' : ''} ${sh ? 'sh' : ''} ${past ? 'past' : ''} ${e.imp ? 'imp' : ''}" role="button" tabindex="0" data-note="${e.noteId}">
    <div class="t">${f ? `<small>${f.ap}</small><b>${f.hm}</b>` : `<b class="all">${L('종일', 'All day')}</b>`}${e.endTime && !e.end ? `<small>~ ${esc(fmtT(e.endTime).hm)}</small>` : ''}</div>
    <div class="b">${evHead(e).replace('<div class="ttl">', `<div class="ttl">${sh ? shDot(noteById(e.noteId)) : ''}${e.imp ? `<i class="istar" role="img" aria-label="${L('중요', 'Important')}"></i>` : ''}`)}${meta.length ? `<div class="chips">${meta.join('')}</div>` : ''}${log}</div></div>`;
}
// hl: 찾는 글자에 형광펜 (메모 페이지 검색에서만 넘겨요. .map(noteRow)로 부르면 숫자가 들어오니 문자열일 때만)
// 쓴 날짜: 오늘은 시간, 올해는 12/20, 다른 해는 25/11/3
function writtenAt(n) {
  const d = new Date(n.c || n.u), t = todayD();
  const s = MK.ymd(d) === MK.ymd(t) ? `${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}` : d.getFullYear() === t.getFullYear() ? `${d.getMonth() + 1}/${d.getDate()}` : `${String(d.getFullYear()).slice(2)}/${d.getMonth() + 1}/${d.getDate()}`;
  return s;
}
const PIN = '<svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4H8a3.5 3.5 0 0 0-3.5 3.5v9A3.5 3.5 0 0 0 8 20h1.5"/><path d="M20 12H9.5M13.5 8l-4 4 4 4"/></svg>'; // 고정 아이콘 (괄호 + 왼쪽 화살표)
function noteRow(n, hl, o = {}) {
  if (typeof o !== 'object' || o === null) o = {};
  const hre = typeof hl === 'string' && hl.trim() ? new RegExp(esc(hl.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null;
  const H = x => hre ? x.replace(hre, m => `<mark class="hit">${m}</mark>`) : x;
  const NL = n.text.split('\n'), RL = NL.map(l => MK.read(l, new Date(n.c))), h = RL[0].body || NL[0].replace(MK.TODO_RE, '') || L('빈 메모', 'Empty note');
  const isDone = l => { const t = MK.read(l).todo; return !!(t && t.done); };
  const rest = RL.slice(1).map(r => r.todo ? `<span class="${r.todo.done ? 'dn' : ''}">${r.todo.done ? '☑' : '☐'} ${H(esc(r.body))}</span>` : H(esc(r.body))).join(' ');
  const nevs = evsOf(n.id), nev = nevs.length;
  // 공유 메모는 파란 첫 글자 동그라미 하나로 (일정 점도 겸해요)
  const dot = isShared(n) ? shDot(n) : nev ? `<i class="ndot ${nevs.every(e => e.kind === 'anniv') ? 'a' : ''}" role="img" aria-label="${L('일정 있음', 'Has events')}"></i>` : '';
  const pin = o.meta && isPinned(n) ? `<i class="pinw" role="img" aria-label="${L('고정', 'Pinned')}">${PIN}</i>` : '';
  // 메모 탭: 표시는 왼쪽 칸에 종류별 자리(점 자리 · 핀 자리)로 — 표시가 있든 없든 제목이 같은 곳에서 시작해요
  const mk = o.meta ? `<span class="mk"><span class="m1">${dot}</span><span class="m2">${pin}</span></span>` : '';
  return `<button class="note${o.meta ? ' gut' : ''}" data-note="${n.id}">${mk}<div class="h"><span class="nt${isDone(NL[0]) ? ' dn' : ''}">${o.meta ? '' : dot}${H(esc(h))}</span>${o.meta ? `<small class="nwr" aria-label="${L('쓴 날짜 ', 'Written ')}${esc(writtenAt(n))}">${esc(writtenAt(n))}</small>` : ''}</div>
    ${NL.slice(1).join('').trim() ? `<div class="s">${rest}</div>` : ''}<div class="chips">${repChips(n)}</div></button>`;
}
function todoRow(t) {
  const over = t.due && !t.done && t.due < MK.ymd(todayD());
  if (t.done && pend.has(t.n.id + ':' + t.i)) return `<div class="todo pend"><button class="cb on" data-tg="${t.n.id}:${t.i}" aria-label="${L('체크 취소', 'Uncheck')}"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span><button class="btn sm okb" data-ok="${t.n.id}:${t.i}">${L('확인', 'Done')}</button></div>`;
  return `<div class="todo"><button class="cb ${t.done ? 'on' : ''}" data-tg="${t.n.id}:${t.i}" aria-label="${L('완료 표시', 'Mark done')}"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span>${t.due ? `<span class="due ${over ? 'over' : ''}">${over ? L('지남 · ', 'Overdue · ') : ''}${esc(fmtDay(t.due))}</span>` : ''}</div>`;
}

/* ---------- views ---------- */
// 처음 쓰는 사람: 빈 상자 대신 예시를 눌러 바로 넣어 보는 카드
function welcomeCard() {
  const ex = [[L('내일 3시 치과', 'tomorrow 3pm dentist'), L('일정이 달력에 들어가요', 'Goes on your calendar')],
    ['☐ ' + L('우유 사기', 'buy milk'), L('할 일로 모여요', 'Becomes a to-do')],
    [L('매주 수요일 7시 성경공부', 'every Wed 7pm Bible study'), L('반복 일정도 돼요', 'Repeats work too')]];
  return `<div class="welcome"><h2>${L('이렇게 적어 보세요', 'Try writing like this')}</h2><p>${L('누르면 입력창에 들어가요. 날짜와 시간은 알아서 읽어요.', 'Tap one to put it in the box. Dates and times are read for you.')}</p>
    <div class="wex">${ex.map(([v, h]) => `<button type="button" data-act="cmpIns" data-v="${esc(v)}"><span class="wt">${v.startsWith('☐ ') ? `<i class="mcb" aria-hidden="true"></i>${esc(v.slice(2))}` : esc(v)}</span><small>${esc(h)}</small></button>`).join('')}</div></div>`;
}
function vToday() {
  const t = todayD(), ts = MK.ymd(t), hm = nowHM();
  const todayEv = occOn(t);
  const allTd = todos().filter(x => !x.done || pend.has(x.n.id + ':' + x.i)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (b.n.c || 0) - (a.n.c || 0) || a.i - b.i);
  const tds = allTd;
  // 홈: 입력창 → 고정 → 오늘 일정 → 중요(앞으로의 깃발 일정) → 할 일. 할 일에는 깃발이 없어요
  const impEv = evLive().filter(e => e.imp).map(e => ({ e, d: nextOcc(e, MK.addDays(t, 1)) })).filter(x => x.d && !todayEv.some(y => y.id === x.e.id)).sort((a, b) => a.d - b.d);
  const pins = live().filter(isPinned).sort((a, b) => b.u - a.u);
  const first = !live().length;
  return `<h1 class="stk">${(d => esc(L(`${d.getMonth() + 1}월 ${d.getDate()}일 ${d.toLocaleDateString('ko-KR', { weekday: 'long' })}`, `${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}, ${d.toLocaleDateString('en-US', { weekday: 'long' })}`)))(MK.fromYmd(ts))}</h1>
  ${S.sample ? `<div class="sample">${L('예시 메모가 들어 있어요.', 'Sample notes are included.')} <button data-act="clearSample">${L('예시 지우기', 'Clear samples')}</button></div>` : ''}
  <div class="composer"><textarea id="cmp" rows="3" aria-label="${L('메모 입력', 'New note')}" placeholder="${L('생각나는 대로 콕!  예) 금요일 7시 교회 모임', 'Jot it down!  e.g. Friday 7pm church meetup')}"></textarea>
    <button type="button" class="micb" data-act="mic" aria-pressed="false" aria-label="${L('말로 입력', 'Dictate')}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg></button>
    <div class="chips" id="cmpChips"></div><div id="cmpWheel" class="cmpwh" hidden></div>
    <div class="row crow">${qrowHTML()}<button type="button" class="share-tg" data-act="cmpShare" aria-pressed="${cmpShare}"><svg class="qic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.3 10.8 7.4-4.1M8.3 13.2l7.4 4.1"/></svg>${L('공유', 'Share')}</button><button class="btn" data-act="saveCmp">${L('저장', 'Save')}</button></div></div>
  ${holPills(ts) ? `<div class="hols" style="margin-top:14px">${holPills(ts)}</div>` : ''}
  ${first ? welcomeCard() : `${pins.length ? `<h2 class="hd hd1"><b>${L('고정', 'Pinned')}</b><span>${cnt(pins.length)}</span></h2><div class="list pinbox">${pins.map(n => noteRow(n)).join('')}</div>` : ''}
  <h2 class="hd hd2"><b>${L('오늘 일정', 'Today')}</b>${todayEv.length ? `<span>${cnt(todayEv.length)}</span>` : ''}</h2>
  ${todayEv.length ? `<div class="list tdev">${todayEv.map(e => evRow(e, ts, { past: e.time && e.time < hm })).join('')}</div>` : `<div class="empty tdev">${L('오늘은 일정이 없어요. 위에 "내일 3시 치과"처럼 적어 보세요.', 'Nothing today. Try typing “dentist tomorrow 3pm” above.')}</div>`}
  ${impEv.length ? `<h2 class="hd hd3 imp"><b class="imph">${L('중요', 'Important')}</b><span>${cnt(impEv.length)}</span></h2><div class="list">${impEv.map(x => evRow(x.e, MK.ymd(x.d), { showDay: true })).join('')}</div>` : ''}
  ${tds.length ? `<h2 class="hd hd3"><b>${L('할 일', 'To-do')}</b>${tds.some(x => !x.done) ? `<span>${cnt(tds.filter(x => !x.done).length)}</span>` : ''}</h2><div class="list">${tds.map(todoRow).join('')}</div>` : ''}`}`;
}
function noteKinds(n) {
  const k = new Set(), evs = evsOf(n.id);
  if (evs.some(e => e.kind !== 'anniv')) k.add('event');
  if (evs.some(e => e.kind === 'anniv')) k.add('anniv');
  if (n.text.split('\n').some(l => MK.read(l).todo)) k.add('todo');
  if (!k.size) k.add('plain');
  return k;
}
// 메모 페이지: 고정 → 할 일 → 다가오는 일정 → 메모 → 지난 메모(끝난 것, 접힘). 검색하면 한 줄로.
const myId = () => user ? user.uid : 'local';
const isPinned = n => (n.pins || []).includes(myId()); // 고정은 나만 (공유 메모도 내 화면에서만 고정)
// 끝난 메모: 일정이 다 지났고(반복·기념일 없음) 할 일도 다 체크한 메모. 그냥 메모는 끝나는 게 없어요.
function noteDone(n) {
  const evs = evsOf(n.id), tds = n.text.split('\n').map(l => MK.read(l).todo).filter(Boolean);
  if (!evs.length && !tds.length) return false;
  if (tds.some(t => !t.done)) return false;
  const ts = MK.ymd(todayD());
  return evs.every(e => !e.repeat && e.kind !== 'anniv' && (e.end || e.date) < ts);
}
// 날짜로 찾기: "11월", "12/3", "12월 3일", "2025년 11월", "오늘/어제/이번주/지난주/이번달/지난달", "november", "last month"…
const EN_MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateQuery(raw) {
  const s = raw.trim().toLowerCase(), t = todayD(), w0 = MK.addDays(t, -t.getDay()), m0 = new Date(t.getFullYear(), t.getMonth(), 1);
  const R = (a, b, ko, en) => ({ a: MK.ymd(a), b: MK.ymd(b), label: L(ko, en) });
  const mName = mo => LANG === 'ko' ? `${mo}월` : new Date(2000, mo - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  let m;
  if (/^(오늘|today)$/.test(s)) return R(t, t, '오늘', 'today');
  if (/^(어제|yesterday)$/.test(s)) return R(MK.addDays(t, -1), MK.addDays(t, -1), '어제', 'yesterday');
  if (/^(이번\s*주|금주|this\s+week)$/.test(s)) return R(w0, MK.addDays(w0, 6), '이번 주', 'this week');
  if (/^(지난\s*주|저번\s*주|last\s+week)$/.test(s)) return R(MK.addDays(w0, -7), MK.addDays(w0, -1), '지난 주', 'last week');
  if (/^(이번\s*달|this\s+month)$/.test(s)) return R(m0, new Date(t.getFullYear(), t.getMonth() + 1, 0), '이번 달', 'this month');
  if (/^(지난\s*달|저번\s*달|last\s+month)$/.test(s)) return R(new Date(t.getFullYear(), t.getMonth() - 1, 1), MK.addDays(m0, -1), '지난달', 'last month');
  if ((m = s.match(/^(\d{4})\s*년\s*(\d{1,2})\s*월$/)) && +m[2] >= 1 && +m[2] <= 12) return R(new Date(+m[1], m[2] - 1, 1), new Date(+m[1], +m[2], 0), `${m[1]}년 ${+m[2]}월`, `${mName(+m[2])} ${m[1]}`);
  if ((m = s.match(/^(\d{1,2})\s*월$/)) && +m[1] >= 1 && +m[1] <= 12) return { mo: +m[1], label: mName(+m[1]) };
  if ((m = s.match(/^([a-z]{3,9})$/)) && EN_MON.indexOf(m[1].slice(0, 3)) >= 0 && new Date(2000, EN_MON.indexOf(m[1].slice(0, 3)), 1).toLocaleDateString('en-US', { month: 'long' }).toLowerCase().startsWith(m[1])) return { mo: EN_MON.indexOf(m[1].slice(0, 3)) + 1, label: mName(EN_MON.indexOf(m[1].slice(0, 3)) + 1) };
  if ((m = s.match(/^(\d{1,2})\s*월\s*(\d{1,2})\s*일?$/) || s.match(/^(\d{1,2})\/(\d{1,2})$/)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return { mo: +m[1], d: +m[2], label: LANG === 'ko' ? `${+m[1]}월 ${+m[2]}일` : `${mName(+m[1])} ${+m[2]}` };
  return null;
}
function noteInDate(n, dq) {
  const days = [MK.ymd(new Date(n.c)), MK.ymd(new Date(n.u))];
  for (const e of evsOf(n.id)) { days.push(e.date); if (e.end) days.push(e.end); }
  const hit = ds => dq.a ? ds >= dq.a && ds <= dq.b : +ds.slice(5, 7) === dq.mo && (!dq.d || +ds.slice(8) === dq.d);
  if (days.some(hit)) return true;
  // 기간 일정이 그 범위를 걸쳐 있으면
  return !!dq.a && evsOf(n.id).some(e => e.end && e.date <= dq.b && e.end >= dq.a);
}
let nOpen = new Set(); // 펼친 묶음 (지난 달들, 지난 메모)
// 메모 페이지 묶음: 고친 날짜가 아니라 메모의 상태로 — 할 일 → 다가오는 일정 → 메모 (한 메모는 한 곳에만, 위쪽 묶음 먼저)
function nextOf(n) { // 이 메모의 다음 일정 날짜 (없으면 null)
  const t = todayD(); let best = null;
  for (const e of evsOf(n.id)) { const d = (e.end && e.date < MK.ymd(t) && e.end >= MK.ymd(t)) ? t : nextOcc(e, t); if (d && (!best || d < best)) best = d; }
  return best ? MK.ymd(best) : null;
}
// 다가오는 일정 날짜: 오늘·내일, 아니면 1/16(토), 올해가 아니면 뒤에 27년
function upDay(s) {
  const d = MK.fromYmd(s), diff = Math.round((d - todayD()) / 864e5);
  if (diff === 0) return L('오늘', 'Today'); if (diff === 1) return L('내일', 'Tomorrow');
  const yy = d.getFullYear() !== todayD().getFullYear() ? String(d.getFullYear()).slice(2) : '';
  return LANG === 'ko' ? `${d.getMonth() + 1}/${d.getDate()}(${WDS()[d.getDay()]})${yy ? ` ${yy}년` : ''}` : `${WDS()[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}${yy ? ` '${yy}` : ''}`;
}
function noteGroups(list) {
  const up = [], todo = [], plain = [];
  for (const n of list) {
    const nx = nextOf(n);
    if (n.text.split('\n').some(l => { const t = MK.read(l).todo; return t && !t.done; })) todo.push(n);
    else if (nx) up.push({ n, nx });
    else plain.push(n);
  }
  up.sort((a, b) => a.nx < b.nx ? -1 : a.nx > b.nx ? 1 : b.n.u - a.n.u);
  return [
    { k: 'todo', lab: L('할 일', 'To-dos'), ns: todo },
    { k: 'up', lab: L('다가오는 일정', 'Upcoming'), ns: up.map(x => x.n), side: new Map(up.map(x => [x.n.id, upDay(x.nx)])), nx: new Map(up.map(x => [x.n.id, x.nx])) },
    { k: 'plain', lab: L('메모', 'Notes'), ns: plain },
  ].filter(g => g.ns.length);
}
const grpHead = (k, lab, c, fold, open) => fold
  ? `<button class="ngrp" data-act="ngrp" data-k="${k}" aria-expanded="${open}"><b>${esc(lab)}</b><span>${L(c + '개', String(c))}</span><svg class="i" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>`
  : `<div class="ngrp"><b>${esc(lab)}</b><span>${L(c + '개', String(c))}</span></div>`;
const FT = () => [['all', L('전체', 'All')], ['event', L('일정', 'Events')], ['todo', L('할 일', 'To-dos')], ['anniv', L('기념일', 'Anniv.')], ['plain', L('메모', 'Notes')]];
// 종류 칩 줄: 메모 탭에서는 분류·사람 보기에서도 늘 보이게(그때는 아무것도 눌림 아님)
const kRow = (cnt, on) => `<div class="kfilter" role="group" aria-label="${L('종류별 보기', 'Filter by type')}">${FT().filter(([k]) => k === 'all' || cnt(k)).map(([k, l]) => `<button data-nf="${k}" aria-pressed="${on && nFilter === k}">${l} <b>${cnt(k)}</b></button>`).join('')}</div>`;
// 메모 탭 검색창은 하나: 메모 목록·분류·사람 보기가 같은 검색어를 씀
const searchBox = () => `<input class="search" id="q" type="search" placeholder="${L('검색', 'Search')}" value="${esc(query)}">`;
function vNotes() {
  const raw = query.trim(), q = raw.toLowerCase(), dq = q ? dateQuery(raw) : null;
  // 메모 탭: 검색창 + 쓴 날짜(작성일) 순서. 묶음 없이, 고정 메모도 제자리에 핀 표시만
  const ns = live().filter(n => !q || (dq ? noteInDate(n, dq) : n.text.toLowerCase().includes(q))).sort((a, b) => (b.c || 0) - (a.c || 0));
  nFilter = 'all';
  const head = `<h1>${L('메모', 'Notes')}</h1>${searchBox()}<div id="qres">`;
  const empty = `<div class="empty">${L('찾는 메모가 없어요.', 'No matching notes.')}</div>`;
  const rows = q ? ns.map(n => noteRow(n, dq ? '' : raw, { meta: true })).join('') : '';
  if (q) {
    const info = dq ? L(`${dq.label}에 쓰거나 일정이 있는 메모 ${ns.length}개`, `${ns.length} ${ns.length === 1 ? 'note' : 'notes'} written or scheduled ${dq.label.match(/^\d|^[A-Z]/) ? 'in' : ''} ${dq.label}`) : L(`${ns.length}개 찾음`, `${ns.length} found`);
    return `${head}<p class="muted">${esc(info)}</p><div class="list">${rows || empty}</div></div>`;
  }
  if (!ns.length) return `${head}${empty}</div>`;
  // 메모가 많아도 빠르게: 50개씩 그리고, 끝에 닿으면 자동으로 50개 더. 달이 바뀌는 곳엔 작은 '11월' 글자
  const show = ns.slice(0, nShown), thisM = (d => d.getFullYear() * 12 + d.getMonth())(todayD());
  let prevM = thisM, out = '';
  for (const n of show) {
    const d = new Date(n.c || n.u), m = d.getFullYear() * 12 + d.getMonth();
    if (m !== prevM) out += `<div class="mdiv">${esc(d.getFullYear() === todayD().getFullYear() ? L(`${d.getMonth() + 1}월`, d.toLocaleDateString('en-US', { month: 'long' })) : L(`${d.getFullYear()}년 ${d.getMonth() + 1}월`, d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })))}</div>`;
    prevM = m; out += noteRow(n, '', { meta: true });
  }
  return `${head}<div class="list">${out}</div>${ns.length > nShown ? `<div id="moreNotes" class="muted" style="text-align:center;padding:14px 0">${L('불러오는 중…', 'Loading…')}</div>` : ''}</div>`;
}
// 지난 일정은 뒤로 (순서는 그대로 유지)
const pastLast = (list, done) => [...list.filter(e => !done(e)), ...list.filter(done)];
function calParts() {
  const t = todayD(); if (!calM) calM = new Date(t.getFullYear(), t.getMonth(), 1); if (!calSel) calSel = MK.ymd(t);
  const start = MK.addDays(calM, -calM.getDay());
  let cells = '';
  const wdRow = `<div class="grid wds">${WDS().map(w => `<div class="wd">${w}</div>`).join('')}</div>`;
  const cnt = MK.addDays(start, 35).getMonth() === calM.getMonth() ? 42 : 35;
  // 이번 주 줄은 살짝 떠 보이게(띠), 그 앞의 지난 주들은 숫자를 흐리게. 이번 주가 이 화면에 있을 때만.
  const ti = Math.round((t - start) / 864e5), tw = ti >= 0 && ti < cnt ? Math.floor(ti / 7) : -1;
  for (let i = 0; i < cnt; i++) {
    const d = MK.addDays(start, i), ds = MK.ymd(d), evs = occOn(d), wk = Math.floor(i / 7);
    const hd = hols(ds);
    const rg = evs.filter(MK.Repeat.isRange), pts = evs.filter(e => !MK.Repeat.isRange(e));
    const rs = rg.some(e => e.date === ds), re_ = rg.some(e => e.end === ds);
    const ln = rg.length ? `<span class="ln${rs && re_ ? ' cv' : rs ? ' s sv' : re_ ? ' e ev' : ''}${rg.every(evShared) ? ' shd' : ''}"></span>` : '';
    cells += `<button class="day ${d.getMonth() !== calM.getMonth() ? 'out' : ''} ${tw >= 0 && wk === tw ? 'tw' : tw >= 0 && wk < tw ? 'pw' : ''} ${ds === MK.ymd(t) ? 'today' : ''} ${!calAll && ds === calSel ? 'sel' : ''} ${hd.some(h => h.off) ? 'hol' : ''}" data-day="${ds}" aria-label="${esc(fullDay(ds))}${hd.length ? ', ' + esc(hd.map(h => h.name).join(', ')) : ''}, ${L('일정 ' + evs.length + '개', evs.length + (evs.length === 1 ? ' event' : ' events'))}"><span class="dnum">${d.getDate()}</span><div class="dots">${pts.slice(0, 3).map(e => `<i class="${e.imp ? 'imp' : evShared(e) ? 'shd' : e.kind === 'anniv' ? 'a' : ''}"></i>`).join('')}${pts.length > 3 ? '<b class="more">+</b>' : ''}</div>${ln}</button>`;
  }
  const sd = MK.fromYmd(calSel), evs = occOn(sd);
  let monthList = '', monthPast = '', monthN = 0;
  if (calAll) {
    const ms = new Date(calM.getFullYear(), calM.getMonth(), 1), me2 = new Date(calM.getFullYear(), calM.getMonth() + 1, 0);
    const ts = MK.ymd(t);
    for (let d = ms; d <= me2; d = MK.addDays(d, 1)) {
      const ds = MK.ymd(d), list = occOn(d).filter(e => e.repeat !== 'daily' && !(MK.Repeat.isRange(e) && ds !== MK.ymd(MK.fromYmd(e.date) > ms ? MK.fromYmd(e.date) : ms)));
      if (!list.length) continue; monthN += list.length;
      const isPast = ds < ts, done = e => isPast || (ds === ts && e.time && e.time < nowHM());
      const row = `<div class="daylab${isPast ? ' past' : ''}">${esc(dayShort(ds))}</div><div class="list">${pastLast(list, done).map(e => evRow(e, ds, { past: done(e), compact: true })).join('')}</div>`;
      if (isPast) monthPast += row; else monthList += row; // 오늘·앞으로 먼저, 지난 날은 맨 뒤로
    }
    monthList += monthPast;
  }
  return [`<div class="cal-h"><button class="iconbtn" data-cal="-1" aria-label="${L('이전 달', 'Previous month')}"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>
    <button class="mt" data-cal="all" aria-pressed="${calAll}" aria-label="${L('이달 일정 전체 보기', 'Show all events this month')}"><b>${LANG === 'ko' ? `${calM.getFullYear()}년 ${calM.getMonth() + 1}월` : calM.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b></button>
    <button class="iconbtn" data-cal="1" aria-label="${L('다음 달', 'Next month')}"><svg class="i" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button></div>${wdRow}`,
  `<div class="grid">${cells}${tw >= 0 ? `<div class="wkband" style="grid-row:${tw + 1}/${tw + 2};grid-column:1/-1" aria-hidden="true"></div>` : ''}</div>
  <h2><b>${calAll ? (LANG === 'ko' ? `${calM.getMonth() + 1}월 일정` : calM.toLocaleDateString('en-US', { month: 'long' }) + ' events') : esc(fullDay(calSel))}</b><button class="todaybtn${!calAll && calSel === MK.ymd(todayD()) ? ' dim' : ''}" data-cal="0" aria-label="${L('오늘로', 'Go to today')}"><svg viewBox="0 0 28 28" aria-hidden="true"><rect x="3" y="5" width="22" height="20" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 11h22" stroke="currentColor" stroke-width="2"/><path d="M9 3v4M19 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><text x="14" y="21.2" text-anchor="middle" font-size="10.5" font-weight="800" fill="currentColor" font-family="system-ui,sans-serif">${todayD().getDate()}</text></svg></button></h2>
  ${!calAll && holPills(calSel) ? `<div class="hols">${holPills(calSel)}</div>` : ''}
  ${calAll ? (monthN ? `<div class="upc">${monthList}</div>` : `<div class="empty">${L('이달에는 일정이 없어요.', 'No events this month.')}</div>`) : evs.length ? `<div class="upc"><div class="list">${(() => { const done = e => calSel < MK.ymd(todayD()) || (calSel === MK.ymd(todayD()) && e.time && e.time < nowHM()); return pastLast(evs, done).map(e => evRow(e, calSel, { past: done(e), compact: true })).join(''); })()}</div></div>` : `<div class="empty">${L('이날은 일정이 없어요.', 'No events this day.')}</div>`}
  ${!calAll && calSel >= MK.ymd(todayD()) ? `<button class="btn line addday" data-act="addDay">+ ${L('일정 추가', 'Add on this day')}</button>` : ''}
`];
}
// 달력 화면: 위 제목줄은 그대로, 아래(날짜 칸 + 일정 목록)가 한 장으로 좌우로 넘어가요.
// 후원 탭: 앱은 모두 무료예요. 마음이 쓰일 때만 커피 한 잔으로 응원받는 곳이에요.
const SUP_URL = 'https://buymeacoffee.com/jongho88';
function vSupport() {
  const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICO = {
    mug: '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2"/><path d="M9 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3"/>',
    server: '<rect x="3.5" y="4" width="17" height="6" rx="2"/><rect x="3.5" y="14" width="17" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    spark: '<path d="M9 4l1.6 3.4L14 9l-3.4 1.6L9 14l-1.6-3.4L4 9l3.4-1.6z"/><path d="M17 13l.8 1.7L19.5 15.5l-1.7.8L17 18l-.8-1.7L14.5 15.5l1.7-.8z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  };
  return `<div class="sup"><div class="sup-card">
    <div class="sup-ico">${ic(ICO.mug)}</div>
    <p class="sup-lead">${L('MemoKok은 메모 속 날짜를 달력 일정으로 바꿔 주는 앱입니다. 혼자 쓰는 분도, 가족과 함께 쓰는 분도 부담 없이 쓰실 수 있도록 만들었습니다.', 'MemoKok turns dates written in your notes into calendar events. Built so you can use it alone or share it with family, without worry.')}</p>
    <div class="sup-hr"></div>
    <h3>${L('후원은 이렇게 쓰입니다', 'Where support goes')}</h3>
    <div class="sup-it">${ic(ICO.server)}<div><b>${L('안정적인 운영과 유지보수', 'Stable running and upkeep')}</b><span>${L('서버와 호스팅 비용, 오류 수정, 보안 점검에 사용됩니다.', 'Used for hosting and server costs, bug fixes, and security checks.')}</span></div></div>
    <div class="sup-it">${ic(ICO.spark)}<div><b>${L('실사용 기반 기능 개선', 'Features based on real use')}</b><span>${L('메모콕을 쓰시면서 필요한 기능을 꾸준히 추가합니다.', 'New features are added steadily based on how people actually use MemoKok.')}</span></div></div>
    <div class="sup-it">${ic(ICO.heart)}<div><b>${L('자유로운 응원 방식', 'Support as you like')}</b><span>${L('모든 기능은 후원 여부와 관계없이 무료로 이용할 수 있습니다. 마음이 쓰일 때 커피 한 잔으로 응원해 주시면 큰 힘이 됩니다.', 'Every feature is free whether or not you support. If you feel like it, a coffee is a big help.')}</span></div></div>
    <a class="sup-btn" href="${SUP_URL}" target="_blank" rel="noopener noreferrer">${ic(ICO.mug)}<span>${L('Buy Me a Coffee로<br>커피 한 잔 응원하기', 'Buy me a coffee')}</span></a>
    <p class="sup-note">${L('외부 사이트(buymeacoffee.com)로 새 창에서 이동합니다.', 'Opens buymeacoffee.com in a new window.')}</p>
  </div>
  <div class="sup-card sup-share">
    <h3>${L('메모콕 알리기', 'Share MemoKok')}</h3>
    <p class="sup-sub">${L('가족이나 친구에게 메모콕을 소개해 주세요. 이것도 큰 응원이 됩니다.', 'Tell family and friends about MemoKok. That helps a lot too.')}</p>
    <button class="btn kakao sup-kakao" data-act="kakao"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4C7 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 6l-.9 3.4 3.9-2.6c.6.1 1.2.1 1.8.1 5 0 9-3.1 9-7s-4-7-9-6.9z" fill="currentColor" stroke="none"/></svg>${L('카카오톡으로 공유하기', 'Share via KakaoTalk')}</button>
    <div class="sup-qr"><svg viewBox="-2 -2 29 29" role="img" aria-label="${L('메모콕 QR 코드', 'MemoKok QR code')}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/><path d="M0 0h1v1h-1zM1 0h1v1h-1zM2 0h1v1h-1zM3 0h1v1h-1zM4 0h1v1h-1zM5 0h1v1h-1zM6 0h1v1h-1zM8 0h1v1h-1zM11 0h1v1h-1zM16 0h1v1h-1zM18 0h1v1h-1zM19 0h1v1h-1zM20 0h1v1h-1zM21 0h1v1h-1zM22 0h1v1h-1zM23 0h1v1h-1zM24 0h1v1h-1zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM10 1h1v1h-1zM12 1h1v1h-1zM14 1h1v1h-1zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM3 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM11 2h1v1h-1zM13 2h1v1h-1zM14 2h1v1h-1zM16 2h1v1h-1zM18 2h1v1h-1zM20 2h1v1h-1zM21 2h1v1h-1zM22 2h1v1h-1zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM3 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM8 3h1v1h-1zM12 3h1v1h-1zM13 3h1v1h-1zM14 3h1v1h-1zM15 3h1v1h-1zM16 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM21 3h1v1h-1zM22 3h1v1h-1zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM3 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM14 4h1v1h-1zM15 4h1v1h-1zM16 4h1v1h-1zM18 4h1v1h-1zM20 4h1v1h-1zM21 4h1v1h-1zM22 4h1v1h-1zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM10 5h1v1h-1zM11 5h1v1h-1zM12 5h1v1h-1zM14 5h1v1h-1zM16 5h1v1h-1zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h1v1h-1zM1 6h1v1h-1zM2 6h1v1h-1zM3 6h1v1h-1zM4 6h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM19 6h1v1h-1zM20 6h1v1h-1zM21 6h1v1h-1zM22 6h1v1h-1zM23 6h1v1h-1zM24 6h1v1h-1zM8 7h1v1h-1zM9 7h1v1h-1zM10 7h1v1h-1zM12 7h1v1h-1zM15 7h1v1h-1zM16 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM3 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM10 8h1v1h-1zM11 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM15 8h1v1h-1zM16 8h1v1h-1zM18 8h1v1h-1zM21 8h1v1h-1zM23 8h1v1h-1zM24 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM4 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM11 9h1v1h-1zM19 9h1v1h-1zM23 9h1v1h-1zM0 10h1v1h-1zM1 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM8 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM16 10h1v1h-1zM19 10h1v1h-1zM20 10h1v1h-1zM0 11h1v1h-1zM1 11h1v1h-1zM4 11h1v1h-1zM7 11h1v1h-1zM8 11h1v1h-1zM9 11h1v1h-1zM11 11h1v1h-1zM13 11h1v1h-1zM14 11h1v1h-1zM15 11h1v1h-1zM16 11h1v1h-1zM17 11h1v1h-1zM20 11h1v1h-1zM21 11h1v1h-1zM22 11h1v1h-1zM3 12h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM7 12h1v1h-1zM8 12h1v1h-1zM9 12h1v1h-1zM11 12h1v1h-1zM12 12h1v1h-1zM13 12h1v1h-1zM14 12h1v1h-1zM17 12h1v1h-1zM18 12h1v1h-1zM20 12h1v1h-1zM22 12h1v1h-1zM23 12h1v1h-1zM24 12h1v1h-1zM2 13h1v1h-1zM3 13h1v1h-1zM5 13h1v1h-1zM7 13h1v1h-1zM11 13h1v1h-1zM15 13h1v1h-1zM16 13h1v1h-1zM17 13h1v1h-1zM18 13h1v1h-1zM19 13h1v1h-1zM20 13h1v1h-1zM24 13h1v1h-1zM1 14h1v1h-1zM2 14h1v1h-1zM3 14h1v1h-1zM4 14h1v1h-1zM5 14h1v1h-1zM6 14h1v1h-1zM12 14h1v1h-1zM17 14h1v1h-1zM18 14h1v1h-1zM20 14h1v1h-1zM22 14h1v1h-1zM23 14h1v1h-1zM0 15h1v1h-1zM7 15h1v1h-1zM10 15h1v1h-1zM11 15h1v1h-1zM14 15h1v1h-1zM16 15h1v1h-1zM17 15h1v1h-1zM18 15h1v1h-1zM19 15h1v1h-1zM20 15h1v1h-1zM24 15h1v1h-1zM2 16h1v1h-1zM3 16h1v1h-1zM5 16h1v1h-1zM6 16h1v1h-1zM8 16h1v1h-1zM9 16h1v1h-1zM10 16h1v1h-1zM13 16h1v1h-1zM14 16h1v1h-1zM15 16h1v1h-1zM16 16h1v1h-1zM17 16h1v1h-1zM18 16h1v1h-1zM19 16h1v1h-1zM20 16h1v1h-1zM21 16h1v1h-1zM22 16h1v1h-1zM23 16h1v1h-1zM24 16h1v1h-1zM8 17h1v1h-1zM11 17h1v1h-1zM16 17h1v1h-1zM20 17h1v1h-1zM22 17h1v1h-1zM24 17h1v1h-1zM0 18h1v1h-1zM1 18h1v1h-1zM2 18h1v1h-1zM3 18h1v1h-1zM4 18h1v1h-1zM5 18h1v1h-1zM6 18h1v1h-1zM8 18h1v1h-1zM10 18h1v1h-1zM12 18h1v1h-1zM13 18h1v1h-1zM14 18h1v1h-1zM16 18h1v1h-1zM18 18h1v1h-1zM20 18h1v1h-1zM22 18h1v1h-1zM23 18h1v1h-1zM24 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h1v1h-1zM10 19h1v1h-1zM12 19h1v1h-1zM14 19h1v1h-1zM15 19h1v1h-1zM16 19h1v1h-1zM20 19h1v1h-1zM23 19h1v1h-1zM24 19h1v1h-1zM0 20h1v1h-1zM2 20h1v1h-1zM3 20h1v1h-1zM4 20h1v1h-1zM6 20h1v1h-1zM9 20h1v1h-1zM12 20h1v1h-1zM14 20h1v1h-1zM16 20h1v1h-1zM17 20h1v1h-1zM18 20h1v1h-1zM19 20h1v1h-1zM20 20h1v1h-1zM21 20h1v1h-1zM24 20h1v1h-1zM0 21h1v1h-1zM2 21h1v1h-1zM3 21h1v1h-1zM4 21h1v1h-1zM6 21h1v1h-1zM8 21h1v1h-1zM9 21h1v1h-1zM11 21h1v1h-1zM16 21h1v1h-1zM17 21h1v1h-1zM18 21h1v1h-1zM20 21h1v1h-1zM21 21h1v1h-1zM22 21h1v1h-1zM23 21h1v1h-1zM24 21h1v1h-1zM0 22h1v1h-1zM2 22h1v1h-1zM3 22h1v1h-1zM4 22h1v1h-1zM6 22h1v1h-1zM8 22h1v1h-1zM9 22h1v1h-1zM10 22h1v1h-1zM11 22h1v1h-1zM12 22h1v1h-1zM16 22h1v1h-1zM17 22h1v1h-1zM18 22h1v1h-1zM20 22h1v1h-1zM22 22h1v1h-1zM23 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM12 23h1v1h-1zM13 23h1v1h-1zM17 23h1v1h-1zM18 23h1v1h-1zM20 23h1v1h-1zM22 23h1v1h-1zM0 24h1v1h-1zM1 24h1v1h-1zM2 24h1v1h-1zM3 24h1v1h-1zM4 24h1v1h-1zM5 24h1v1h-1zM6 24h1v1h-1zM8 24h1v1h-1zM9 24h1v1h-1zM12 24h1v1h-1zM13 24h1v1h-1zM14 24h1v1h-1zM17 24h1v1h-1zM19 24h1v1h-1zM20 24h1v1h-1zM21 24h1v1h-1zM22 24h1v1h-1zM23 24h1v1h-1zM24 24h1v1h-1z" fill="#000"/></svg></div>
    <p class="sup-note sup-qrtx">${L('휴대폰 카메라로 찍으면 메모콕이 열립니다.', 'Scan with a phone camera to open MemoKok.')}<br>memokok.pages.dev</p>
    <button class="btn line sm sup-copy" data-act="copyLink">${L('링크 복사', 'Copy link')}</button>
  </div>
  <p class="sup-thx">${L('메모콕을 사용해 주셔서 진심으로 감사합니다.', 'Thank you for using MemoKok.')}</p></div>`;
}
// 고정할 위치: 위 제목줄 → 달 제목 → 요일 → 날짜 칸 순으로 바로 아래에 붙어요.
function calStick() {
  const h = document.querySelector('#view>.cal-h'), w = document.querySelector('#view>.wds'); if (!h || !w) return;
  const top = document.querySelector('.top').offsetHeight, s = document.documentElement.style;
  s.setProperty('--toph', top + 'px'); s.setProperty('--calhh', h.offsetHeight + 'px'); s.setProperty('--calgt', (top + h.offsetHeight + w.offsetHeight) + 'px');
}
addEventListener('resize', calStick);
function vCal() { const [h, b] = calParts(); return `${h}<div class="calvp"><div class="caltr"><div class="calpg">${b}</div></div></div>`; }
// 옆 달 한 장 미리 그리기 (넘기는 동안 보이게). 달 상태는 그대로 둬요.
function calPage(n) { const keep = [calM, calSel, calAll]; moveMonth(n); const b = calParts()[1]; [calM, calSel, calAll] = keep; return b; }
// 모음: 맨 위 검색(태그·사람 이름, 메모 내용). 태그는 즐겨찾기 먼저, 그다음 최근에 쓴 순서로 10개 + 더 보기.
let tagsAll = false;
const favTags = () => { try { const a = JSON.parse(localStorage.getItem('memokok.favTags') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const setFavTags = a => { try { localStorage.setItem('memokok.favTags', JSON.stringify(a)); } catch (e) {} };
function tagStats() { const m = new Map(); for (const n of live()) for (const g of MK.tags(n.text)) { const r = m.get(g) || { c: 0, u: 0 }; r.c++; r.u = Math.max(r.u, n.u); m.set(g, r); } return m; }
const TAGS_SHOW = 10;
const viewPills = () => `<div class="vsw" role="group" aria-label="${L('보기 방식', 'View')}"><button class="g" data-nv="tag" aria-pressed="${nView === 'tag'}"># ${L('분류', 'Tags')}</button><button class="p" data-nv="per" aria-pressed="${nView === 'per'}">@ ${L('사람', 'People')}</button></div>`;
function vCol() {
  const ppl0 = allPeople(), t = todayD(), st = tagStats(), fav = favTags().filter(g => st.has(g));
  const raw = query.trim(), q = raw.replace(/^[#@]/, '').toLowerCase();
  const pRow = ([p, c]) => {
    const evs = evLive().filter(e => e.people.includes(p)).map(e => ({ e, d: nextOcc(e, t, 120) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    const nx = evs[0], ann = evs.find(x => x.e.kind === 'anniv');
    const dd = ann ? Math.round((ann.d - t) / 864e5) : null;
    return `<button class="person" data-per="${esc(p)}"><span class="av">${esc([...p][0])}</span><span class="pn">@${esc(p)}<small>${nx ? L('다음: ', 'Next: ') + esc(fmtDay(MK.ymd(nx.d))) + ' ' + esc(evTitle(nx.e.title)) : L('메모 ' + c + '개', c + (c === 1 ? ' note' : ' notes'))}</small></span>${dd !== null && dd <= 60 ? `<span class="pd">${dd === 0 ? 'D-DAY' : 'D-' + dd}</span>` : ''}</button>`;
  };
  let tags = [...st.keys()].filter(g => !q || g.toLowerCase().includes(q))
    .sort((a, b) => (fav.includes(b) - fav.includes(a)) || (fav.includes(a) ? fav.indexOf(a) - fav.indexOf(b) : st.get(b).u - st.get(a).u));
  const more = !q && !tagsAll ? Math.max(0, tags.length - Math.max(TAGS_SHOW, fav.length)) : 0;
  if (more) tags = tags.slice(0, tags.length - more);
  const ppl = ppl0.filter(([p]) => !q || p.toLowerCase().includes(q));
  const nq = raw.toLowerCase(), nts = nq ? live().filter(n => n.text.toLowerCase().includes(nq)).sort((a, b) => b.u - a.u) : [];
  const allT = st.size;
  const hideT = nView !== 'tag', hideP = nView !== 'per';
  return `<h1>${L('메모', 'Notes')}</h1>${searchBox()}<div id="qres">
  ${q && (hideT || !tags.length) && (hideP || !ppl.length) && !nts.length ? `<div class="empty">${L('찾는 결과가 없어요.', 'No results.')}</div>` : ''}
  ${hideT || q && !tags.length ? '' : `<h2><b>${L('태그', 'Tags')}</b><span>${q ? cnt(tags.length) : cnt(allT)}</span></h2>`}
  ${hideT || q && !tags.length ? '' : tags.length ?`<div class="tagcloud">${tags.map(g => `<button data-tag="${esc(g)}"${fav.includes(g) ? ' class="fav"' : ''}>${fav.includes(g) ? '<i class="star" aria-label="' + L('즐겨찾기', 'Favorite') + '"></i>' : ''}#${esc(g)}<small>${st.get(g).c}</small></button>`).join('')}</div>${more ? `<button class="btn line sm tmore" data-act="tagsMore">${L(`태그 더 보기 (${more}개 더)`, `More tags (${more})`)}</button>` : ''}`
    : `<div class="empty">${L('메모에 #교회 처럼 쓰면 태그가 생겨요.', 'Write #church in a note to create a tag.')}</div>`}
  ${hideP || q && !ppl.length ? '' : `<h2><b>${L('사람', 'People')}</b><span>${L(ppl.length + '명', String(ppl.length))}</span></h2>`}
  ${hideP ? '' : ppl.length ? `<div class="list">${ppl.map(pRow).join('')}</div>` : q ? '' : `<div class="empty">${L('메모에 @민수 처럼 쓰면 사람 페이지가 생겨요.', 'Write @sam in a note to create a person page.')}</div>`}
  ${nq && nts.length ? `<h2><b>${L('메모', 'Notes')}</b><span>${cnt(nts.length)}</span></h2>${nts.length ? `<div class="list">${nts.slice(0, 5).map(n => noteRow(n, raw)).join('')}</div>${nts.length > 5 ? `<button class="btn line sm tmore" data-act="colToNotes">${L(`메모에서 ${nts.length}개 모두 보기`, `See all ${nts.length} in Notes`)}</button>` : ''}` : `<div class="empty">${L('맞는 메모가 없어요.', 'No matching notes.')}</div>`}` : ''}</div>`;
}

/* ---------- sheets ---------- */
// 메모 화면은 '떠 있는 창'이 아니라 페이지 자체로 보여 줘요 (아이폰은 떠 있는 창 안 입력칸에서 첫 터치 커서를 잃어요)
let sheetY = 0;
// 일정 공유가 있었는지 기억해 두기: 앱을 열자마자(클라우드 확인 전) 공유 버튼을 다른 버튼과 같이 보여 주려고
let spHint = false; try { spHint = localStorage.getItem('memokok.sp') === '1'; } catch (e) {}
const setSpHint = on => { spHint = on; try { on ? localStorage.setItem('memokok.sp', '1') : localStorage.removeItem('memokok.sp'); } catch (e) {} };
const hasSp = () => !!(sp.spaceId || spHint);
let cmpKeep = ''; try { cmpKeep = localStorage.getItem('memokok.draft') || ''; } catch (e) {}
const keepDraft = v => { cmpKeep = v; try { v ? localStorage.setItem('memokok.draft', v) : localStorage.removeItem('memokok.draft'); } catch (e) {} };
function sheetShow(on) {
  const sh = $('#sheet'), root = document.documentElement;
  const ov = sh.classList.contains('nsheet'); // 메모 창은 지금 화면 위에 떠요 (뒤 화면 그대로)
  if (on) { if (sh.hidden) { sheetY = window.scrollY; sh.hidden = false; root.classList.add('shopen'); root.classList.toggle('nsh', ov); if (!ov) window.scrollTo(0, 0); } }
  else if (!sh.hidden) { sh.hidden = true; root.classList.remove('shopen', 'nsh'); if (!ov) window.scrollTo(0, sheetY); }
}
// 메모 창 높이: 뒤 화면의 큰 제목(홈의 날짜 등)이 보이는 데까지만 올라와요. 제목이 화면 밖이면 기본 높이
function sheetTop(sh) { // 어느 탭에서 열어도 같은 높이: 맨 위 로고 줄 아래로 홈 날짜 높이만큼 (화면을 내렸으면 기본 높이)
  const hd = document.querySelector('header.top'), r = hd && hd.getBoundingClientRect();
  sh.style.top = r && r.bottom > 20 ? `${Math.round(r.bottom + 70)}px` : '';
}
function openSheet(ctx) { const sh0 = $('#sheet'); if (sh0.hidden) sh0.scrollTop = 0; sh0.classList.toggle('nsheet', ctx.type === 'note'); if (ctx.type === 'note' && sh0.hidden) sheetTop(sh0); else if (ctx.type !== 'note') sh0.style.top = ''; sheetCtx = ctx; wheel = null; document.documentElement.classList.toggle('tabson', ctx.type === 'col'); sheetShow(true); renderSheet(); if (ctx.type !== 'note') window.scrollTo(0, 0); }
function closeSheet() {
  const sh = $('#sheet');
  if (sh.classList.contains('nsheet') && !sh.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) { // 메모 창: 아래로 내려가며 닫혀요
    sheetCtx = null; wheel = null; render();
    sh.style.transform = ''; sh.classList.add('down'); document.documentElement.classList.add('shclosing');
    setTimeout(() => { sh.classList.remove('down'); document.documentElement.classList.remove('shclosing'); if (!sheetCtx) { sh.hidden = true; document.documentElement.classList.remove('shopen', 'nsh'); } }, 260);
    return;
  }
  sheetCtx = null; wheel = null; render(); sheetShow(false);
}
// 메모 창 위쪽(손잡이 줄)을 아래로 끌면 닫혀요
(() => { let y0 = null, dy = 0;
  document.addEventListener('touchstart', e => { const t = e.target.closest && e.target.closest('#sheet.nsheet .ntop'); if (!t || (e.target.closest('button') && !e.target.closest('.grab'))) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  document.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); $('#sheet').style.transform = dy ? `translateY(${dy}px)` : ''; }, { passive: true });
  document.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; const sh = $('#sheet'); if (dy > 90) { if (sheetCtx && sheetCtx.edit && !saveEditNow(noteById(sheetCtx.id))) { sh.style.transform = ''; return; } closeSheet(); } else sh.style.transform = ''; });
})();
// 메모를 지울 때: 메모 페이지가 아래로 툭 떨어져 나가고 뒤의 목록이 드러나요 (동작 줄이기면 바로 닫기)
function dropSheet() {
  const sh = $('#sheet');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { closeSheet(); return; }
  const y = window.scrollY;
  sheetCtx = null; wheel = null; render(); // 뒤의 목록을 먼저 새로 그려 두고
  const root = document.documentElement, ov = root.classList.contains('nsh');
  if (ov) root.classList.add('shclosing'); // 메모 창(떠 있는 창)은 그 자리에서 흔들리다 떨어지고, 어두운 바깥은 옅어져요
  else { root.classList.remove('shopen'); sh.scrollTop = y; window.scrollTo(0, sheetY); } // 목록 위에 떠서
  sh.style.transform = ''; sh.classList.add('fall');
  setTimeout(() => { sh.classList.remove('fall'); root.classList.remove('shclosing'); if (!sheetCtx) { sh.hidden = true; root.classList.remove('shopen', 'nsh'); } }, 1150);
}
// ── 원인 찾기용 기록판: 설정 맨 아래 버전 글자를 5번 누르면 켜지고/꺼져요 (화면 오른쪽 위에 작게 표시) ──
let dbgTaps = 0, dbgOn = false; try { dbgOn = !!localStorage.getItem('memokok.dbg'); } catch (e) {}
const dbgLog = [];
function dbg(m) {
  if (!dbgOn) return;
  const t = (performance.now() / 1000).toFixed(2), ae = document.activeElement;
  dbgLog.push(`${t} ${m} [${ae && ae.id ? '#' + ae.id : ae ? ae.tagName.toLowerCase() : '-'}]`); if (dbgLog.length > 14) dbgLog.shift();
  let p = document.getElementById('dbgp');
  if (!p) { p = document.createElement('pre'); p.id = 'dbgp'; p.style.cssText = 'position:fixed;top:env(safe-area-inset-top);right:0;z-index:99;margin:0;padding:4px 6px;max-width:62vw;font:10px/1.25 ui-monospace,monospace;background:rgba(0,0,0,.72);color:#7f7;pointer-events:none;white-space:pre-wrap'; document.body.appendChild(p); }
  p.textContent = dbgLog.join('\n');
}
if (dbgOn) {
  const tg = e => { const t = e.target; return t && t.id ? '#' + t.id : t && t.tagName ? t.tagName.toLowerCase() + (t.className && typeof t.className === 'string' ? '.' + t.className.split(' ')[0] : '') : '?'; };
  for (const ev of ['touchstart', 'touchend', 'pointerdown', 'click', 'focusin', 'focusout']) document.addEventListener(ev, e => dbg(`${ev} ${tg(e)}`), true);
  document.addEventListener('selectionchange', () => { const t = document.activeElement; if (t && t.tagName === 'TEXTAREA') dbg(`sel ${t.selectionStart}-${t.selectionEnd}`); });
  let sy = -1; window.addEventListener('scroll', () => { if (Math.abs(scrollY - sy) > 4) { sy = scrollY; dbg('scrollY ' + Math.round(scrollY)); } }, true);
  if (window.visualViewport) visualViewport.addEventListener('resize', () => dbg('vv ' + Math.round(visualViewport.height)));
}
function mergeEdit(base, now, draft) {
  if (draft === base) return now; // 아직 안 고쳤으면 새 글 그대로
  const B = base.split('\n'), N = now.split('\n'); let D = draft.split('\n');
  if (B.length !== N.length) return draft;
  B.forEach((b, i) => { if (b !== N[i]) { const k = D.indexOf(b); if (k >= 0) D[k] = N[i]; } });
  return D.join('\n');
}
function renderSheet() {
  dbg('renderSheet ' + ((new Error().stack || '').split('\n')[1] || '').replace(/@.*?:(\d+):\d+$/, ':$1').slice(0, 40));
  bump();
  if (!sheetCtx) return;
  const c = sheetCtx;
  // 고치는 중에 동기화 등으로 다시 그려져도 쓰던 글·커서를 그대로 지켜요
  const old = c.type === 'note' && c.edit ? $('#ed') : null;
  const keep = old ? { v: old.value, a: old.selectionStart, z: old.selectionEnd, f: document.activeElement === old } : null;
  $('#sheetIn').innerHTML = c.type === 'note' ? shNote(c) : c.type === 'col' ? shCol(c) : shSettings();
  if (c.type === 'note' && c.edit) {
    const ta = $('#ed'); 
    if (keep) {
      const n = noteById(c.id);
      // 수정 중에 바퀴로 일정 날짜·시간을 바꾸면 메모 글이 바뀌어요. 쓰던 글에도 그 줄 변화를 그대로 옮겨요.
      if (n && c.edBase != null && n.text !== c.edBase) { keep.v = mergeEdit(c.edBase, n.text, keep.v); c.edBase = n.text; }
      ta.value = keep.v; if (n) $('#edChips').innerHTML = chipsFor(keep.v, new Date(n.c), false, n.id);
      if (keep.f) { ta.focus({ preventScroll: true }); ta.setSelectionRange(keep.a, keep.z); }
    } else { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  if (c.type === 'note' && c.edit) edFit(true);
  if (wheel) wheelInit();
}
const backLabel = () => ({ today: L('홈', 'Home'), notes: L('메모', 'Notes'), cal: L('달력', 'Calendar'), col: L('모음', 'Browse'), support: L('후원', 'Support') }[tab] || L('뒤로', 'Back'));
const backBtn = () => `<button class="backb" data-act="close" aria-label="${L(backLabel() + '(으)로 돌아가기', 'Back to ' + backLabel())}"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>${backLabel()}</span></button>`;
const noteRepeats = n => [...new Set(evsOf(n.id).filter(e => e.repeat && e.kind !== 'anniv').map(e => e.repeat))];
const repChips = n => noteRepeats(n).map(r => `<span class="chip">${esc(rep(r))}</span>`).join('');
function lineHTML(line, i, n) {
  const r = MK.read(line, new Date(n.c)), m = r.todo, p = m ? null : r.when;
  if (!r.body.trim() && line.trim()) return '';
  let h = esc(r.body);
  if (p) for (const s of [...new Set(p.spans)].sort((a, b) => b.length - a.length)) if (s) h = h.split(esc(s)).join(`\u0001${esc(s)}\u0002`);
  h = h.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
  if (m) { const done = m.done; return `<div class="nl td ${done ? 'done' : ''}" data-ln="${i}"><button class="cb ${done ? 'on' : ''}" data-tg="${n.id}:${i}" aria-label="${L('완료 표시', 'Mark done')}"></button><span class="tx">${h}</span></div>`; }
  return `<div class="nl" data-ln="${i}">${h || '<br>'}</div>`; // 빈 줄도 한 줄 높이로 (수정칸과 높이가 같게)
}
// 메모 글을 누른 자리에 바로 커서를 넣고 수정을 시작해요
function caretAt(x, y) {
  const n = noteById(sheetCtx && sheetCtx.id); if (!n) return null;
  let node, off;
  if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (p) { node = p.offsetNode; off = p.offset; } }
  const nl = node && (node.nodeType === 1 ? node : node.parentElement).closest('.nl[data-ln]'); if (!nl) return null;
  const ln = +nl.dataset.ln, lines = n.text.split('\n'), line = lines[ln]; if (line == null) return null;
  const box = nl.querySelector('.tx') || nl, pre = document.createRange();
  let k = 0;
  try { pre.setStart(box, 0); pre.setEnd(node, off); k = pre.toString().length; } catch (e) { k = 0; }
  const body = MK.read(line, new Date(n.c)).body, at = Math.max(0, line.indexOf(body));
  let pos = 0; for (let i = 0; i < ln; i++) pos += lines[i].length + 1;
  return pos + Math.min(line.length, at + k);
}
function startEditAt(x, y) {
  const pos = x != null ? caretAt(x, y) : null;
  sheetCtx.edit = true; sheetCtx.edBase = (noteById(sheetCtx.id) || {}).text; renderSheet();
  const ta = $('#ed'); if (!ta) return;
  ta.focus({ preventScroll: true }); if (pos != null) ta.setSelectionRange(pos, pos);
}
// 메모 글 위에는 투명한 입력칸이 깔려 있어요. 누르면 아이폰이 직접 커서를 넣고(새로 만든 칸에 코드로 커서를 넣으면
// 아이폰이 첫 터치 커서를 잃어요), 그 칸을 그대로 보이게 바꿔 수정을 시작해요.
let edgPos = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.id === 'edg' ? e.target : null; if (!g) return;
  g.style.pointerEvents = 'none'; edgPos = caretAt(e.clientX, e.clientY); g.style.pointerEvents = '';
}, true);
document.addEventListener('focusin', e => {
  const ta = e.target; if (ta.id !== 'edg' || !sheetCtx) return;
  const n = noteById(sheetCtx.id); if (!n) return;
  const pos = edgPos; edgPos = null;
  sheetCtx.edit = true; sheetCtx.edBase = n.text;
  const acts = $('#sheet .ntop'); if (acts) acts.innerHTML = '<button class="grab" data-act="close" aria-label="' + L('닫기', 'Close') + '"></button>' + noteTop(n, true);
  // 커서가 들어간 칸의 위치·크기는 절대 바꾸지 않아요 — 키보드가 올라오는 동안 칸이 움직이면 아이폰이 커서를 잃어요.
  // 투명 칸을 그 자리에서 보이게만 하고(뒤의 글은 높이만 잡아 줌), 버튼·칩은 칸 아래에만 붙여요.
  const wrap = ta.parentNode; $('#sheet .nchips')?.remove();
  ta.id = 'ed'; ta.classList.add('live'); ta.setAttribute('aria-label', L('메모 내용', 'Note text'));
  wrap.insertAdjacentHTML('afterend', `<div class="chips" id="edChips" style="margin-top:8px">${chipsFor(n.text, new Date(n.c), false, n.id)}</div>`);
  if (pos != null) ta.setSelectionRange(pos, pos);
});
function noteTop(n, edit) {
  const mine = !(n.by && user && n.by !== user.uid);
  return edit
    ? `<button class="tb" data-act="cancelEdit">${L('취소', 'Cancel')}</button><div class="sp"></div><button class="tb done" data-act="saveEdit">${L('완료', 'Done')}</button>`
    : `${hasSp() && mine ? `<button class="share-tg nob" data-act="noteShare" aria-pressed="${isShared(n)}"><i></i>${L('공유', 'Share')}</button>` : ''}<button class="tb pinb" data-act="pin" aria-pressed="${isPinned(n)}" aria-label="${L('고정', 'Pin')}">${PIN}<span>${L('고정', 'Pin')}</span></button><div class="sp"></div><button class="tb del" data-act="trash" aria-label="${L('삭제', 'Delete')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>`;
}
function shNote(c) {
  const n = noteById(c.id); if (!n) return '';
  const evs = [...evsOf(n.id)].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const sg = suggestions(n);
  const d = new Date(n.c), u = new Date(n.u);
  const mine = !(n.by && user && n.by !== user.uid);
  const top = noteTop(n, c.edit);
  return `<div class="sh-top ntop"><button class="grab" data-act="close" aria-label="${L('닫기', 'Close')}"></button>${top}</div>
  ${c.edit ? `<textarea class="editor inl" id="ed" rows="1" aria-label="${L('메모 내용', 'Note text')}">${esc(n.text)}</textarea><div class="chips" id="edChips" style="margin-top:8px">${chipsFor(n.text, new Date(n.c), false, n.id)}</div>`
    : `<div class="nwrap"><div class="nbody" title="${L('눌러서 수정', 'Tap to edit')}">${n.text.split('\n').map((l, i) => lineHTML(l, i, n)).join('')}</div><textarea class="editor inl ghost" id="edg" rows="1" aria-label="${L('메모 내용 (눌러서 수정)', 'Note text (tap to edit)')}">${esc(n.text)}</textarea></div>`}
  ${!c.edit && MK.tags(n.text).length + MK.people(n.text).length + noteRepeats(n).length ? `<div class="chips nchips" style="margin:8px 0">${repChips(n)}${MK.tags(n.text).map(t => `<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join('')}${MK.people(n.text).map(t => `<span class="chip per" data-per="${esc(t)}">@${esc(t)}</span>`).join('')}</div>` : ''}
  <p class="muted">${isShared(n) && n.by ? esc(nameOf(n.by)) + ' · ' : ''}${LANG === 'ko' ? `${d.getMonth() + 1}/${d.getDate()} ${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}에 씀${n.u - n.c > 60000 ? ` · ${u.getMonth() + 1}/${u.getDate()} 수정` : ''}` : `Written ${d.getMonth() + 1}/${d.getDate()} ${tLabel(MK.pad(d.getHours()) + ':' + MK.pad(d.getMinutes()))}${n.u - n.c > 60000 ? ` · Edited ${u.getMonth() + 1}/${u.getDate()}` : ''}`}</p>
  ${sg.map(s => `<div class="box"><div class="tt">${L('애매한 날짜가 있어요', 'Unclear date')}</div><div class="muted" style="margin-bottom:8px">${L(`“${esc(s.line.trim())}” → ${esc(fmtDay(s.p.date))} ${esc(tLabel(s.p.time))}로 넣을까요? 넣은 뒤에 날짜를 고칠 수 있어요.`, `Add “${esc(s.line.trim())}” as ${esc(fmtDay(s.p.date))} ${esc(tLabel(s.p.time))}? You can change the date afterwards.`)}</div>
    <div class="btns"><button class="btn sm" data-acc="${s.key}">${L('일정으로 추가', 'Add as event')}</button><button class="btn sm ghost" data-ign="${s.key}">${L('무시', 'Ignore')}</button></div></div>`).join('')}
  ${evs.map(e => `<div class="edc${e.time || e.endTime ? '' : ' ad'}"><div class="edt">${evHead(e)}</div>
    <div class="edbtns"><button class="btn line sm sendev" data-act="sendEv" data-id="${e.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>${L('일정 보내기', 'Send event')}</button><button class="btn line sm impb" data-act="impEv" data-id="${e.id}" aria-pressed="${!!e.imp}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 15.5s1.2-1.2 4.2-1.2 5 2 8 2 3.8-1.1 3.8-1.1V3.5s-.8 1.1-3.8 1.1-5-2-8-2-4.2 1.2-4.2 1.2z"/><path d="M4.5 22V4"/></svg>${L('중요', 'Important')}</button></div>
    <div class="edr"><label>${L('종일', 'All day')}</label><button class="sw" data-act="allday" data-id="${e.id}" aria-pressed="${!(e.time || e.endTime)}" aria-label="${L('종일', 'All day')}"></button></div>
    <div class="edr"><label>${L('시작', 'Start')}</label>${whBtn(e, 'start')}</div>${wheel && wheel.id === e.id && wheel.which === 'start' ? wheelHTML() : ''}
    <div class="edr"><label>${L('끝', 'End')}</label>${whBtn(e, 'end')}</div>${wheel && wheel.id === e.id && wheel.which === 'end' ? wheelHTML() : ''}
    <div class="edr"><label>${L('반복', 'Repeat')}</label><div class="reps">${[['', L('안 함', 'None')], ...MK.Repeat.choices.map(r => [r, rep(r)])].map(([v, l]) => `<button data-act="rep" data-id="${e.id}" data-v="${v}" aria-pressed="${(e.repeat || '') === v}">${l}</button>`).join('')}<button data-act="repCustom" data-id="${e.id}" aria-pressed="${!!MK.Repeat.custom(e.repeat) || repCustom === e.id}">${MK.Repeat.custom(e.repeat) ? rep(e.repeat) : L('직접 입력', 'Custom')}</button></div></div>
    ${repCustom === e.id ? (c => `<div class="edr"><label></label><div class="repc"><input id="repN" type="number" inputmode="numeric" min="1" max="99" value="${c ? c.n : 3}" aria-label="${L('간격', 'Interval')}"><select id="repU" aria-label="${L('단위', 'Unit')}">${MK.Repeat.units.map(u => `<option value="${u}" ${(c ? c.u : 'm') === u ? 'selected' : ''}>${MK.Repeat.unitLabel(u, LANG)}</option>`).join('')}</select><span class="muted">${L('마다', 'each')}</span><button class="btn sm" data-act="repApply" data-id="${e.id}">${L('적용', 'Apply')}</button></div></div>`)(MK.Repeat.custom(e.repeat)) : ''}
    ${Object.entries(e.logs).sort().map(([ds, t]) => `<div class="log"><b>${esc(fmtDay(ds))}</b>${esc(t)}</div>`).join('')}</div>`).join('')}`;
}
/* ---------- 날짜·시간 바퀴 (손가락으로 돌려서 고르기) ---------- */
const WH = 40; // 바퀴 한 칸 높이(px). CSS .wi 높이와 같아야 해요.
const hm = (h, m) => MK.pad(h) + ':' + MK.pad(m);
const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const addMin = (t, m) => { const x = toMin(t) + m; return x < 24 * 60 ? hm(Math.floor(x / 60), x % 60) : null; };
const durLabel = m => !m ? L('끝 시간 없음', 'No end') : LANG === 'ko' ? (m >= 60 ? `${Math.floor(m / 60)}시간` : '') + (m % 60 ? ` ${m % 60}분` : '') : (m >= 60 ? `${Math.floor(m / 60)} hr` : '') + (m % 60 ? ` ${m % 60} min` : '');
function wDay(ds) {
  const d = MK.fromYmd(ds), y = d.getFullYear() !== todayD().getFullYear();
  if (ds === MK.ymd(todayD())) return L('오늘', 'Today');
  return LANG === 'ko' ? (y ? `${String(d.getFullYear()).slice(2)}년 ${d.getMonth() + 1}/${d.getDate()} (${WDS()[d.getDay()]})` : `${d.getMonth() + 1}월 ${d.getDate()}일 (${WDS()[d.getDay()]})`) : `${WDS()[d.getDay()]} ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) })}`;
}
// 고르는 중인 값(바퀴)에서 24시간 "HH:MM"
const whTime = w => w.timed ? hm((+w.h12 % 12) + (w.ap === '1' ? 12 : 0), +w.mi) : null;
function whText(e, which, w) {
  if (which === 'start') {
    const d = w ? w.d : e.date, t = w ? whTime(w) : e.time;
    const et = w ? (w.timed && w.dur && !e.end ? addMin(t, w.dur) : null) : (!e.end ? e.endTime : null);
    return `${fmtDay(d)} · ${tLabel(t)}${et ? ' – ' + tLabel(et) : ''}`;
  }
  const d = w ? w.d : e.end, t = w ? whTime(w) : e.endTime;
  if (!w && !e.end && !(e.endTime && e.time)) return L('없음', 'None');
  if (!w && !e.end) return tLabel(e.endTime);
  return `${fmtDay(d)}${t ? ' · ' + tLabel(t) : ''}`;
}
const whBtn = (e, which) => `<button class="edv" data-act="whOpen" data-id="${e.id}" data-which="${which}" aria-expanded="${!!(wheel && wheel.id === e.id && wheel.which === which)}"><span id="${wheel && wheel.id === e.id && wheel.which === which ? 'whPrev' : ''}">${esc(whText(e, which))}</span></button>`;
function wheelOpen(e, which) {
  const st = which === 'start';
  const t = st ? e.time : (e.endTime || (e.time && addMin(e.time, 60)) || e.time), timed = !!t;
  const h = t ? +t.slice(0, 2) : 9, mi = t ? +t.slice(3, 5) : 0;
  wheel = { id: e.id, which, timed, d: st ? e.date : (e.end || e.date), h12: String(h % 12 || 12), ap: t ? String(+(h >= 12)) : 'x', mi: String(mi),
    dur: st && e.time && e.endTime && !e.end ? Math.max(0, toMin(e.endTime) - toMin(e.time)) : 0 };
}
function wheelHTML() {
  const w = wheel, e = w.id === CMPW ? cmpEv : S.ev[w.id]; if (!e) return '';
  const col = (k, items, v, cls = '') => `<div class="wc${cls}" data-wk="${k}" role="listbox">${items.map(([val, lab]) => `<div class="wi${val === v ? ' on' : ''}" data-wv="${val}" role="option">${esc(lab)}</div>`).join('')}</div>`;
  const t = todayD(), cur = MK.fromYmd(w.d), from = MK.addDays(cur < t ? cur : t, -60), to = MK.addDays(cur > t ? cur : t, 400), days = [];
  for (let d = from; d <= to; d = MK.addDays(d, 1)) days.push(MK.ymd(d));
  let cols = col('d', days.map(ds => [ds, wDay(ds)]), w.d, ' wd');
  { // 종일 일정도 시간 칸을 보여 줘요. 맨 위 '종일'에서 오전·오후로 돌리면 시간이 생겨요
    const ap = col('ap', [['x', L('종일', 'All day')], ['0', L('오전', 'AM')], ['1', L('오후', 'PM')]], w.ap);
    const hh = col('h12', Array.from({ length: 12 }, (_, i) => [String(i + 1), String(i + 1)]), w.h12);
    const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), +w.mi])].sort((a, b) => a - b);
    const mm = col('mi', mins.map(m => [String(m), MK.pad(m)]), w.mi);
    cols += LANG === 'ko' ? ap + hh + mm : hh + mm + ap;
  }
  const durs = [...new Set([0, 30, 60, 120, w.dur])].sort((a, b) => a - b);
  return `<div class="whp">
    <div class="whl${w.timed ? '' : ' ad'}">${cols}</div>
    ${w.which === 'start' && w.timed && !e.end && w.id !== CMPW ? `<div class="reps durs">${durs.map(m => `<button data-act="whDur" data-v="${m}" aria-pressed="${m === w.dur}">${esc(durLabel(m))}</button>`).join('')}</div>` : ''}
    <div class="btns">${w.which === 'end' && (e.end || e.endTime) ? `<button class="btn sm ghost" data-act="whNoEnd">${L('끝 지우기', 'Clear end')}</button>` : ''}<div class="sp"></div><button class="btn sm ghost" data-act="whCancel">${L('취소', 'Cancel')}</button><button class="btn sm" data-act="whDone">${L('완료', 'Done')}</button></div></div>`;
}
// 바퀴를 그린 뒤 고른 칸이 가운데 오게
function wheelInit() {
  for (const c of document.querySelectorAll('.wc')) { const i = [...c.children].findIndex(x => x.classList.contains('on')); c.scrollTop = Math.max(0, i) * WH; }
}
// 바퀴 소리: 한 칸 넘어갈 때마다 '딸깍'. 아이폰 무음 스위치를 켜면 안 나고(ambient), 듣던 음악은 안 끊겨요.
let actx = null, lastTick = 0;
function audioOn() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    if (!actx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; actx = new A(); }
    if (actx.state === 'suspended') actx.resume();
  } catch (e) {}
}
function tick() {
  if (!actx || actx.state !== 'running') return;
  const p = performance.now(); if (p - lastTick < 30) return; lastTick = p;
  try {
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(2000, t); o.frequency.exponentialRampToValueAtTime(800, t + 0.02);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.04);
  } catch (e) {}
}
for (const evn of ['touchstart', 'pointerdown']) document.addEventListener(evn, ev => { if (ev.target.closest && ev.target.closest('.whp')) audioOn(); }, { passive: true, capture: true });
function wheelRead(c) {
  const i = Math.min(c.children.length - 1, Math.max(0, Math.round(c.scrollTop / WH))), it = c.children[i];
  if (!it || !wheel) return;
  if (!it.classList.contains('on')) { c.querySelectorAll('.on').forEach(x => x.classList.remove('on')); it.classList.add('on'); tick(); }
  wheel[c.dataset.wk] = it.dataset.wv;
  if (c.dataset.wk === 'ap') { wheel.timed = wheel.ap !== 'x'; c.parentNode.classList.toggle('ad', !wheel.timed); }
  const e = wheel.id === CMPW ? cmpEv : S.ev[wheel.id], pv = document.getElementById('whPrev'); if (e && pv) pv.textContent = whText(e, wheel.which, wheel);
}
let whRaf = 0;
document.addEventListener('scroll', ev => {
  const c = ev.target; if (!c.classList || !c.classList.contains('wc')) return;
  cancelAnimationFrame(whRaf); whRaf = requestAnimationFrame(() => document.querySelectorAll('.wc').forEach(wheelRead));
}, true);
// 일정 날짜·시간을 바꾸면 메모 글의 날짜·시간("12/20 3시")도 같이 고쳐요. time: 생략=그대로, null=종일, "HH:MM".
// 일정은 메모 줄에 묶여 있어서 글이 바뀌면 새 줄로 옮겨 달아요. 글로 고치기 애매하면 일정만 바꿔요.
// 날짜 줄+시간 줄로 묶인 일정이면 날짜는 날짜 줄에서, 시간은 시간 줄에서 고쳐요. 고친 줄 목록(못 고치면 null)
function rewriteLines(lines, i, j, date, t, opt) {
  const out = [...lines];
  if (j == null || j < 0) { const x = MK.moveDate(lines[i], date, now(), t, opt); if (!x) return null; out[i] = x; return out; }
  if (!t) return null; // 묶인 일정을 종일로 바꾸는 건 글로 고치기 애매해요
  const tw = MK.read(lines[j], now()).when; if (!tw) return null;
  const a = MK.moveDate(lines[i], date, now(), undefined, opt), b = MK.moveDate(lines[j], tw.date, now(), t);
  if (!a || !b) return null; out[i] = a; out[j] = b; return out;
}
function moveEv(e, date, time) {
  const t = time === undefined ? e.time : time;
  const n = noteById(e.noteId), lines = n ? n.text.split('\n') : [], [h1, h2] = e.key.split('+');
  const i = lines.findIndex(l => MK.hash(l) === h1), j = h2 ? lines.findIndex(l => MK.hash(l) === h2) : -1;
  const nl = i >= 0 && (!h2 || j >= 0) ? rewriteLines(lines, i, j, date, t) : null;
  if (nl && nl.join('\n') !== lines.join('\n')) {
    n.text = nl.join('\n'); n.u = Date.now();
    const key = h2 ? MK.hash(nl[i]) + '+' + MK.hash(nl[j]) : MK.hash(nl[i]), id = n.id + ':' + key;
    delete S.ev[e.id]; S.ev[id] = { ...e, id, key, date, time: t };
    n.acc = n.acc.map(x => x === e.key ? key : x);
    bump(); return { e: S.ev[id], rewrote: true };
  }
  if (e.end && date >= e.end) e.end = null;
  e.date = date; e.time = t; e.manual = true; return { e, rewrote: false };
}
const movedMsg = r => r.rewrote ? L('일정을 바꾸고 메모 글도 고쳤어요.', 'Event changed, and the note updated too.') : L('일정을 바꿨어요. 메모 글은 그대로예요.', 'Event changed. The note text is unchanged.');
function wheelDone() {
  document.querySelectorAll('.wc').forEach(wheelRead); // 아직 덜 멈춘 바퀴도 지금 위치로
  const w = wheel; let e = S.ev[w.id]; wheel = null;
  if (!e) { renderSheet(); return; }
  const t = whTime(w); let msg = L('일정을 고쳤어요.', 'Event updated.');
  if (w.which === 'start') {
    if (w.d !== e.date || t !== e.time) { const r = moveEv(e, w.d, t); e = r.e; msg = movedMsg(r); }
    if (w.timed && !e.end) e.endTime = w.dur ? addMin(t, w.dur) : null;
    if (!t && !e.end) e.endTime = null; // 종일로 돌리면 끝 시간도 지워요
  } else {
    if (w.d < e.date || (w.d === e.date && t && e.time && t <= e.time)) { wheel = w; toast(L('끝이 시작보다 빨라요.', 'The end is before the start.')); return; }
    e.end = w.d > e.date ? w.d : null; e.endTime = t;
  }
  e.manual = true; save(); render(); toast(msg);
}
function shCol(c) {
  const isT = c.kind === 'tag', key = c.key, t = todayD();
  const evs = evLive().filter(e => (isT ? e.tags : e.people).includes(key));
  const logs = evs.flatMap(e => Object.entries(e.logs).map(([ds, tx]) => ({ e, ds, tx }))).sort((a, b) => b.ds.localeCompare(a.ds));
  const re = new RegExp((isT ? '#' : '@') + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}_])', 'u');
  const ns = live().filter(n => re.test(n.text)).sort((a, b) => b.u - a.u);
  const isFav = isT && favTags().includes(key);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div>${isT ? `<button class="btn line sm favb" data-act="favTag" aria-pressed="${isFav}"><i class="star" aria-hidden="true"></i>${isFav ? L('즐겨찾기 됨', 'Favorite') : L('즐겨찾기', 'Favorite')}</button>` : ''}</div>
  <h1>${isT ? '#' : '@'}${esc(key)}</h1>
  ${logs.length ? `<h2><b>${L('지난 기록', 'Past logs')}</b></h2>${logs.map(l => `<div class="log"><b>${esc(fmtDay(l.ds))} · ${esc(evTitle(l.e.title))}</b>${esc(l.tx)}</div>`).join('')}` : ''}
  <h2><b>${L('메모', 'Notes')}</b><span>${cnt(ns.length)}</span></h2><div class="list">${ns.map(noteRow).join('')}</div>`;
}
function shSpace() {
  if (!sp.spaceId) return `<div class="set"><h3>${L('일정 공유', 'Shared space')}</h3><p>${L('일정 공유를 만들고 초대하면, "공유"를 켠 메모를 서로 보고 고칠 수 있어요. 최대 6명.', 'Create a shared space and invite people. Notes with sharing switched on can be viewed and edited by everyone in it. Up to 6 people.')}</p>
    <div class="btns"><input class="search" id="spName" value="${L('우리 가족', 'Our Family')}" aria-label="${L('공간 이름', 'Space name')}" style="margin:0;flex:1;min-width:140px"><button class="btn sm" data-act="spCreate">${L('일정 공유 만들기', 'Create shared space')}</button></div></div>`;
  const mem = sp.space ? sp.space.members.map(id => `<span class="mem"><b class="ini big">${esc(initialOf(id))}</b>${esc(nameOf(id))}${id === user.uid ? L(' (나)', ' (me)') : ''}</span>`).join('') : `<span class="muted">${L('불러오는 중…', 'Loading…')}</span>`;
  const full = sp.space && sp.space.members.length >= 6;
  return `<div class="set"><h3>${L('일정 공유', 'Shared space')} · ${esc(sp.space ? sp.space.name : '')}</h3><p>${L('"공유"를 켠 메모가 여기 사람들과 공유돼요. 달력에서는 파란색이에요.', 'Notes with sharing on are shared with everyone here. They show in blue on the calendar.')}</p>
    <div class="mems">${mem}</div>
    <div class="btns" style="margin-top:10px">${full ? `<span class="muted">${L('6명이 모두 찼어요.', 'The space is full (6 people).')}</span>` : `<button class="btn sm kakao" data-act="spInvite">${L('카톡으로 초대', 'Send invite')}</button><button class="btn line sm" data-act="spInviteLink">${L('초대 링크 복사', 'Copy invite link')}</button>`}<button class="btn sm danger" data-act="spLeave">${L('공유 취소', 'Stop sharing')}</button></div></div>`;
}
function shSettings() {
  const tr = S.notes.filter(n => n.del).sort((a, b) => b.del - a.del);
  const TRASH_SHOW = 8;
  const trShown = trashAll ? tr : tr.slice(0, TRASH_SHOW);
  const trMore = tr.length - trShown.length;
  return `<div class="sh-top">${backBtn()}<div class="sp"></div></div><h1>${L('설정', 'Settings')}</h1>
  <!-- 응원하기(Buy Me a Coffee): 링크 준비되면 다시 켜기
  <div class="set"><h3>메모콕 응원하기</h3><p>메모콕은 광고 없이 무료예요. 마음에 드시면 커피 한 잔으로 응원해 주세요. (출시 때 실제 링크로 연결돼요.)</p><a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="https://www.buymeacoffee.com" target="_blank" rel="noopener">Buy Me a Coffee</a></div>
  -->
  <div class="set"><h3>${L('메모콕 공유하기', 'Share MemoKok')}</h3><p>${L('가족이나 친구에게 메모콕을 알려 주세요.', 'Tell your family and friends about MemoKok.')}</p>
    <div class="btns"><button class="btn sm kakao" data-act="kakao">${L('카톡으로 보내기', 'Share the app')}</button><button class="btn line sm" data-act="qr">${L('QR 코드 보기', 'Show QR code')}</button><button class="btn line sm" data-act="copyLink">${L('링크 복사', 'Copy link')}</button></div></div>
  ${user ? shSpace() : ''}
  <div class="set"><h3>${L('공휴일 표시', 'Holidays')}</h3><p>${L('달력에 공휴일과 기념일을 보여 줘요. 쉬는 날은 빨간 숫자로 나와요.', 'Show holidays and special days on the calendar. Days off are shown in red.')}</p><div class="segs">${[['off', L('끔', 'Off')], ['us', L('🇺🇸 미국', '🇺🇸 US')], ['kr', L('🇰🇷 한국', '🇰🇷 Korea')], ['both', L('미국+한국', 'US + Korea')]].map(([v, l]) => `<button data-hol="${v}" aria-pressed="${holMode() === v}">${l}</button>`).join('')}</div></div>
  <div class="set help"><h3>${L('쓰는 법', 'How to use')}</h3>${LANG === 'ko' ? `<ul>
    <li><code>내일 오후 3시 치과</code>, <code>담주 화욜 세시 반</code> → 일정. 저장하면 "내일"은 <code>12/24(목)</code>처럼 날짜로 바뀌어요</li>
    <li><code>매주 수요일 7시</code>, <code>매달 1일</code>, <code>3개월마다 에어필터 12/20</code> → 반복 일정</li>
    <li><code>1/23 ~ 1/30 크루즈</code> → 여러 날 일정, <code>엄마 생신 3/15</code> → 매년 기념일</li>
    <li>첫 줄 <code>부부 모임 17일</code>, 둘째 줄 <code>장소 Kyoto 7시</code> → 한 일정으로 묶여요</li>
    <li><code>[ ] 우유 사기</code> → 할 일. 홈에서 체크해요</li>
    <li>일정 카드의 <b>🚩 중요</b> → 홈 '중요'에 나오고 달력 점이 빨개져요. <b>일정 보내기</b> → 카톡·문자로 글과 '달력에 넣기' 링크</li>
    <li>메모의 <b>고정</b> → 홈 맨 위에 늘 보여요. <b>공유</b>를 켜면 같이 쓰는 사람과 함께 봐요</li>
    <li><code>3시쯤?</code>, <code>토요일이나 일요일</code> → 애매하면 물어봐요</li></ul>` : `<ul>
    <li><code>tomorrow 3pm dentist</code>, <code>Tuesday 6pm gym</code> → event. "tomorrow" is saved as the real date</li>
    <li><code>every Monday 7pm</code>, <code>every 3 months filter Dec 20</code> → repeating event</li>
    <li><code>Jan 23 - 30 cruise</code> → multi-day event, <code>Mom birthday 3/15</code> → yearly anniversary</li>
    <li>A date on one line and a time on the next → one event</li>
    <li><code>[ ] buy milk</code> → to-do. Check it off on Home</li>
    <li><b>🚩 Important</b> on an event card → shows under Important on Home, red dot on the calendar. <b>Send event</b> → text plus add-to-calendar links</li>
    <li><b>Pin</b> a note to keep it at the top of Home. Turn on <b>Share</b> to see it together</li>
    <li><code>around 3pm?</code>, <code>Saturday or Sunday</code> → asks you to confirm when unsure</li></ul>`}</div>
  <div class="set"><h3>${L('내 데이터', 'My data')}</h3><p>${L('언제든 전부 들고 나갈 수 있어요.', 'You can take everything with you at any time.')}</p>
    <div class="btns"><button class="btn line sm" data-act="expMd">${L('메모 내보내기 (텍스트)', 'Export notes (text)')}</button><button class="btn line sm" data-act="expIcs">${L('일정 내보내기 (.ics)', 'Export events (.ics)')}</button></div></div>
  <div class="set"><h3>${L('휴지통', 'Trash')}</h3><p>${L('지운 메모는 30일 뒤에 완전히 사라져요.', 'Deleted notes are removed for good after 30 days.')}</p>
    ${tr.length ? `<div class="list">${trShown.map(n => `<div class="todo"><span class="tx">${esc(n.text.split('\n')[0] || L('빈 메모', 'Empty note'))}<br><span class="muted">${L(Math.max(0, 30 - Math.floor((Date.now() - n.del) / 864e5)) + '일 남음', Math.max(0, 30 - Math.floor((Date.now() - n.del) / 864e5)) + ' days left')}</span></span><button class="btn sm ghost" data-restore="${n.id}">${L('복원', 'Restore')}</button><button class="btn sm danger" data-purge="${n.id}">${L('영구 삭제', 'Delete forever')}</button></div>`).join('')}${trMore > 0 ? `<button class="btn line sm" data-act="trashMore">${L(`더 보기 (${trMore}개 더)`, `Show more (${trMore} more)`)}</button>` : ''}</div>` : `<div class="empty">${L('휴지통이 비어 있어요.', 'Trash is empty.')}</div>`}</div>
  <div class="set"><button class="fold" data-act="resetTgl" aria-expanded="${resetOpen}"><h3>${L('초기화', 'Reset')}</h3><svg class="i" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
    ${resetOpen ? `<p>${L('모두 지우기: 모든 기기에서 메모와 일정이 지워져요.<br>계정 삭제: 메모와 계정이 함께 지워져요.<br>둘 다 되돌릴 수 없어요.', 'Erase all: notes and events are erased on every device.<br>Delete account: your notes and account are deleted.<br>Neither can be undone.')}</p><div class="btns"><button class="btn sm danger" data-act="wipe">${L('모두 지우기', 'Erase all')}</button>${user ? `<button class="btn sm danger" data-act="delAcct">${L('계정 삭제', 'Delete account')}</button>` : ''}</div>` : ''}</div>
  ${user ? `<div class="set"><button class="btn line sm" data-act="logout">${L('로그아웃', 'Log out')}</button></div>` : ''}
  <p class="muted"><span data-act="dbgTap">MemoKok v${APP_VERSION}</span> · ${newVer ? `<a href="#" data-act="updNow">${L(`v${newVer}로 업데이트`, `Update to v${newVer}`)}</a>` : `<a href="#" data-act="updCheck">${L('업데이트 확인', 'Check for updates')}</a>`}</p>`;
}

/* ---------- export ---------- */
// 일정 보내기: 카톡·문자로 글 + 짧은 링크 하나. 받는 사람은 링크를 눌러 자기 달력에 넣어요 (메모콕이 없어도 돼요)
function evShareText(e) {
  const plain = x => x.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|apos);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k]));
  const ls = evLines(e).map(plain), when = MK.Repeat.isRange(e) ? `${fullDay(e.date)} ~ ${fullDay(e.end)}` : `${fullDay(e.date)} ${e.time ? tLabel(e.time) : L('종일', 'All day')}`;
  return { title: ls[0], when, rest: ls.slice(1), text: [ls[0], when + (e.repeat ? ` · ${rep(e.repeat)}` : ''), ...ls.slice(1)].join('\n') };
}
// 받는 사람에게 보내는 짧은 링크 하나: /e/<code> — 일정과 '아이폰 달력에 넣기'·'구글 캘린더에 넣기' 버튼이 있는 페이지 (functions/e/[code].js)
function evLink(e, x) {
  const D = s => s.replace(/-/g, ''), T = t => (t ? t.replace(':', '') : '');
  const a = [x.title, D(e.date), T(e.time), T(e.endTime), MK.Repeat.isRange(e) ? D(e.end) : '', e.repeat ? MK.Repeat.rrule(e.repeat) : '', x.rest.join('\n').slice(0, 300)].map(v => v.replace(/\x1f/g, ' '));
  while (a.length > 2 && !a[a.length - 1]) a.pop();
  const b = new TextEncoder().encode(a.join('\x1f'));  // 칸 구분은 \x1f (JSON보다 짧아요)
  const code = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const base = location.origin.startsWith('http') ? location.origin : 'https://memokok.pages.dev';
  return `${base}/e/${code}`;
}
async function sendEv(e) {
  const x = evShareText(e), url = evLink(e, x);
  const text = `${x.text}\n\n📅 ${L('눌러서 내 달력에 넣기', 'Tap to add to your calendar')}\n${url}`;
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(L('일정 글을 복사했어요. 카톡이나 문자에 붙여 넣으세요.', 'Copied. Paste it into a message.')); }
  catch { toast(L('보내기를 할 수 없어요.', 'Could not share.')); }
}
async function sendText(text) {
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(L('글을 복사했어요. 카톡이나 문자에 붙여 넣으세요.', 'Copied. Paste it into a message.')); }
  catch { toast(L('보내기를 할 수 없어요.', 'Could not share.')); }
}
// 마이크: 누르면 듣고, 다시 누르면 멈춰요. 안 되는 기기에서는 키보드 마이크를 안내해요.
let rec = null;
function mic(btn) {
  if (rec) { rec.stop(); return; }
  const ta = $('#cmp'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const fallback = () => { ta.focus(); toast(L('키보드의 마이크를 눌러 말해 주세요.', 'Tap the microphone on your keyboard.')); };
  if (!SR) return fallback();
  const base = ta.value && !/\s$/.test(ta.value) ? ta.value + ' ' : ta.value;
  const r = new SR(); r.lang = LANG === 'ko' ? 'ko-KR' : 'en-US'; r.interimResults = true; r.continuous = false;
  r.onresult = ev => { ta.value = base + [...ev.results].map(x => x[0].transcript).join(''); ta.dispatchEvent(new Event('input', { bubbles: true })); };
  r.onerror = ev => { if (ev.error !== 'aborted' && ev.error !== 'no-speech') fallback(); };
  r.onend = () => { rec = null; btn.setAttribute('aria-pressed', 'false'); };
  try { r.start(); rec = r; btn.setAttribute('aria-pressed', 'true'); } catch (e) { fallback(); }
}
function icsOf(evs, desc) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MemoKok//KO', 'CALSCALE:GREGORIAN'];
  const st = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  for (const e of evs) {
    const d = e.date.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${e.id}@memokok`, `DTSTAMP:${st}`, `SUMMARY:${e.title.replace(/[\\;,]/g, m => '\\' + m)}`);
    const multi = MK.Repeat.isRange(e), ed = (multi ? e.end : e.date).replace(/-/g, ''), hm = t => t.replace(':', '') + '00';
    if (e.time || e.endTime) {
      const st = e.time || '00:00'; let et = e.endTime;
      if (!et) { if (multi) et = '23:59'; else { const [h, m] = st.split(':').map(Number), eh = Math.min(23, h + 1); et = `${MK.pad(eh)}:${MK.pad(eh === h ? 59 : m)}`; } }
      L.push(`DTSTART:${d}T${hm(st)}`, `DTEND:${ed}T${hm(et)}`);
      if (e.time) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e.title.replace(/[\\;,]/g, m => '\\' + m), 'TRIGGER:-PT10M', 'END:VALARM');
    }
    else if (multi) L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${MK.ymd(MK.addDays(MK.fromYmd(e.end), 1)).replace(/-/g, '')}`);
    else L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${MK.ymd(MK.addDays(MK.fromYmd(e.date), 1)).replace(/-/g, '')}`);
    if (e.repeat) L.push('RRULE:' + MK.Repeat.rrule(e.repeat));
    if (desc) L.push('DESCRIPTION:' + desc.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n'));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR'); return L.join('\r\n');
}
function download(name, text, type) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return true; } catch (e) { return false; }
}
const fname = s => (s.replace(/[\\/:*?"<>|#&']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'memokok');
let expFile = null;
function showExport(title, text, hint, file) {
  expFile = file || null;
  $('#dlgIn').innerHTML = `<h3 style="margin:0 0 4px">${esc(title)}</h3><p class="muted" style="margin:0 0 10px">${esc(hint)}</p><textarea readonly id="expTx"></textarea>
    <div class="btns" style="margin-top:10px">${expFile ? `<button class="btn sm" data-act="dl">${L('파일로 받기', 'Download')}</button>` : ''}<button class="btn sm ${expFile ? 'ghost' : ''}" data-act="copy">${L('복사', 'Copy')}</button><button class="btn sm ghost" data-act="dlgClose">${L('닫기', 'Close')}</button></div>`;
  $('#expTx').value = text; $('#dlg').hidden = false;
}

/* ---------- share ---------- */
const APP = (appUrl || location.origin + location.pathname).replace(/index\.html$/, '');
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
async function shareKakao() {
  if (kakaoJsKey) {
    try {
      if (!window.Kakao) await loadScript('https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js');
      if (!Kakao.isInitialized()) Kakao.init(kakaoJsKey);
      const link = { mobileWebUrl: APP, webUrl: APP };
      Kakao.Share.sendDefault({
        objectType: 'feed',
        content: { title: L('메모콕 MemoKok', 'MemoKok'), description: L('적기만 하면 일정이 되는 메모. “금요일 7시 모임”이라고 쓰면 달력에 콕!', 'Write it down and it becomes an event. Type “Friday 7pm meetup” and it lands on your calendar!'), imageUrl: APP + 'icons/share.png', imageWidth: 800, imageHeight: 400, link },
        buttons: [{ title: L('메모콕 열기', 'Open MemoKok'), link }]
      });
      return;
    } catch (e) { console.error(e); }
  }
  if (navigator.share) { navigator.share({ title: L('메모콕', 'MemoKok'), text: L('적기만 하면 일정이 되는 메모, 메모콕', 'MemoKok: write it down and it becomes an event'), url: APP }).catch(() => {}); return; }
  copyLink();
}
function copyLink() { (navigator.clipboard ? navigator.clipboard.writeText(APP) : Promise.reject()).then(() => toast(L('링크를 복사했어요. 카톡에 붙여 넣으면 돼요.', 'Link copied. Paste it into a message.')), () => toast(APP, null, null, 8000)); }
async function showQR() {
  $('#dlgIn').innerHTML = `<div class="qrbox"><h3>${L('메모콕 QR 코드', 'MemoKok QR code')}</h3><div id="qr" class="qr"><p class="muted">${L('만드는 중…', 'Creating…')}</p></div>
    <p class="muted">${L('다른 휴대폰 카메라로 찍으면 메모콕이 열려요.', 'Scan with another phone’s camera to open MemoKok.')}</p><p class="qrurl">${esc(APP)}</p>
    <div class="btns" style="justify-content:center"><button class="btn sm ghost" data-act="dlgClose">${L('닫기', 'Close')}</button></div></div>`;
  $('#dlg').hidden = false;
  try {
    if (!window.qrcode) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js');
    const q = qrcode(0, 'M'); q.addData(APP); q.make();
    $('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  } catch (e) { $('#qr').innerHTML = `<p class="muted">${L('QR 코드를 만들지 못했어요. 인터넷 연결을 확인해 주세요.', 'Could not create the QR code. Check your connection.')}</p>`; }
}

/* ---------- family space (space.js가 데이터/흐름을 맡고, 여기는 화면 문구·버튼만) ---------- */
const sp = createSpaceModule({
  cloud: Cloud, storage: browserStorage(), user: () => user, me, applyRemote: (list, meta) => store.applyRemote(list, meta), appUrl: () => APP,
  onAttach() { setSpHint(true); S.notes.forEach(n => { if (n.shareOn) shareRule(n); }); save(); render(); },
  onDetach() { setSpHint(false);
    const mine = n => !n.by || !user || n.by === user.uid;
    for (const n of S.notes.filter(n => n.shared && !mine(n))) dropEv(n.id);
    S.notes = S.notes.filter(n => !(n.shared && !mine(n)));
    S.notes.forEach(n => { n.shared = false; });
    saveLocal(); render();
  },
  onKicked() { toast(L('일정 공유에서 나왔어요.', 'You left the shared space.')); },
  onChange: render
});
function leaveSpace() {
  sp.leave().then(() => { save(); toast(L('일정 공유를 취소했어요. 내가 쓴 메모는 나만 보는 메모로 남아요.', 'Sharing stopped. Your notes stay private.')); },
    e => toast(L('공유를 취소하지 못했어요. (', 'Could not stop sharing. (') + (e.code || e.message) + ')'));
}
const KAKAO_SRC = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js';
function kakaoReady() { try { return !!(window.Kakao && Kakao.isInitialized && Kakao.isInitialized()); } catch (e) { return false; } }
function preloadKakao() {
  if (!kakaoJsKey || kakaoReady()) return;
  const init = () => { try { if (!Kakao.isInitialized()) Kakao.init(kakaoJsKey); } catch (e) { console.error(e); } };
  if (window.Kakao) init(); else loadScript(KAKAO_SRC).then(init, () => {});
}
function copyInv() {
  const tx = $('#invTx'); let ok = false;
  if (tx) { try { tx.focus(); tx.select(); tx.setSelectionRange(0, 999); ok = document.execCommand('copy'); } catch (e) {} }
  const done = () => toast(L('초대 링크를 복사했어요. 카톡에 붙여 넣으세요.', 'Invite link copied. Paste it into a message.'));
  const fail = () => toast(L('링크를 길게 눌러 직접 복사해 주세요.', 'Press and hold the link to copy it.'), null, null, 6000);
  if (ok) done(); else if (navigator.clipboard) navigator.clipboard.writeText(sp.invUrl).then(done, fail); else fail();
}
function shareInvite(url) {
  const nm = sp.space ? sp.space.name : L('우리 가족', 'Our Family');
  if (kakaoReady()) {
    try {
      const link = { mobileWebUrl: url, webUrl: url };
      Kakao.Share.sendDefault({ objectType: 'feed', content: { title: L(`메모콕 '${nm}' 공간 초대`, `Invitation to '${nm}' on MemoKok`), description: L(`${me().name}님이 메모와 일정을 같이 쓰자고 초대했어요.`, `${me().name} invited you to share notes and events.`), imageUrl: APP + 'icons/share.png', imageWidth: 800, imageHeight: 400, link }, buttons: [{ title: L('초대 받기', 'Accept invite'), link }] });
      return;
    } catch (e) { console.error(e); }
  }
  if (navigator.share) { navigator.share({ title: L('메모콕 초대', 'MemoKok invite'), text: L(`메모콕 '${nm}' 공간에 초대해요`, `Join '${nm}' on MemoKok`), url }).catch(() => {}); return; }
  copyInv();
}
async function openInvite() {
  toast(L('초대 링크를 만드는 중…', 'Creating invite link…'));
  let url; try { url = await sp.makeInvite(L('우리 가족', 'Our Family')); }
  catch (e) { toast(L('초대 링크를 만들지 못했어요. (', 'Could not create the invite link. (') + (e.code || e.message) + ')', null, null, 8000); return; }
  preloadKakao();
  $('#dlgIn').innerHTML = `<h3 style="margin:0 0 4px">${L('초대 링크', 'Invite link')}</h3><p class="muted" style="margin:0 0 10px">${L('아래 버튼으로 보내거나 링크를 복사해 붙여 넣으세요. 받은 사람이 링크를 열면 참여할 수 있어요.', 'Send it with a button below, or copy the link and paste it into a message. Whoever opens it can join.')}</p><input readonly id="invTx" class="search" value="${esc(url)}" style="margin:0 0 10px">
    <div class="btns"><button class="btn sm kakao" data-act="invKakao">${L('카톡으로 보내기', 'Send')}</button><button class="btn sm" data-act="invCopy">${L('링크 복사', 'Copy link')}</button><button class="btn sm ghost" data-act="dlgClose">${L('닫기', 'Close')}</button></div>`;
  $('#dlg').hidden = false;
}
async function checkInvite() {
  const r = await sp.checkPending();
  if (!r) return;
  if (!r.ok && r.reason === 'invalid') { toast(L('초대 링크가 올바르지 않거나 만료됐어요.', 'This invite link is invalid or has expired.')); return; }
  const nmE = esc(r.invite.spaceName);
  $('#dlgIn').innerHTML = r.reason === 'already' ? `<h3 style="margin:0 0 6px">${L(`이미 '${nmE}' 공간에 있어요`, `You're already in '${nmE}'`)}</h3><div class="btns"><button class="btn sm" data-act="joinNo">${L('확인', 'OK')}</button></div>`
    : r.reason === 'elsewhere' ? `<h3 style="margin:0 0 6px">${L(`'${nmE}' 공간 초대`, `Invitation to '${nmE}'`)}</h3><p class="muted">${L('지금 다른 일정 공유에 들어가 있어요. 설정에서 지금 공유를 나간 뒤 초대 링크를 다시 열어 주세요.', 'You are already in another shared space. Leave it in Settings, then open the invite link again.')}</p><div class="btns"><button class="btn sm" data-act="joinNo">${L('확인', 'OK')}</button></div>`
    : `<h3 style="margin:0 0 6px">${L(`'${nmE}' 공간에 참여할까요?`, `Join '${nmE}'?`)}</h3><p class="muted">${L(`${esc(r.invite.inviter)}님이 초대했어요. 참여하면 "공유" 메모와 일정을 서로 보고 고칠 수 있어요. 내 다른 메모는 계속 나만 봐요.`, `${esc(r.invite.inviter)} invited you. If you join, you can view and edit shared notes and events together. Your other notes stay private.`)}</p>
      <div class="btns"><button class="btn sm" data-act="joinYes">${L('참여하기', 'Join')}</button><button class="btn sm ghost" data-act="joinNo">${L('다음에', 'Not now')}</button></div>`;
  $('#dlg').hidden = false;
}
function joinSpace() {
  sp.join().then(nm => { $('#dlg').hidden = true; toast(L(`'${nm}' 공간에 참여했어요.`, `Joined '${nm}'.`)); },
    e => toast(L('참여하지 못했어요. 공간이 가득 찼거나 초대가 만료됐을 수 있어요. (', 'Could not join. The space may be full or the invite expired. (') + (e.code || e.message) + ')', null, null, 9000));
}

/* ---------- toast ---------- */
let tt = null;
function toast(msg, label, fn, ms = 5000) {
  const el = $('#toast'); clearTimeout(tt);
  el.innerHTML = `<span>${esc(msg)}</span>${label ? `<button id="tAct">${esc(label)}</button>` : ''}`; el.hidden = false;
  if (label) $('#tAct').onclick = () => { el.hidden = true; fn(); };
  tt = setTimeout(() => el.hidden = true, ms);
}

/* ---------- actions ---------- */
function saveComposer() {
  const ta = $('#cmp'), at = new Date(); if (!ta.value.trim()) { ta.focus(); return; }
  const text = ta.value.replace(/\s+$/, '').split('\n').map(l => MK.absolutize(l, at)).join('\n'); // "내일" → "12/24(목)"

  // 공유: 함께 쓰는 공간이 있으면 거기에, 없으면 저장하자마자 보내기 창을 열어요
  const send = cmpShare && !hasSp();
  const n = { id: uid(), text, c: +at, u: +at, del: null, ign: [], acc: [], by: user ? user.uid : null, shareOn: cmpShare && hasSp() };
  shareRule(n); cmpShare = false; S.notes.unshift(n); const r = syncNote(n); save(); ta.value = ''; keepDraft('');
  if (backToCal) {
    const ds = r.created.length ? r.created[0].date : backToCal, d = MK.fromYmd(ds);
    backToCal = null; tab = 'cal'; calSel = ds; calAll = false; calM = new Date(d.getFullYear(), d.getMonth(), 1);
    render(); window.scrollTo(0, 0);
  } else render();
  if (send) { if (r.created.length) sendEv(r.created[0]); else sendText(text); }
  if (r.created.length) {
    const e = r.created[0];
    toast(`${e.kind === 'anniv' ? L('기념일', 'Anniversary') : L('일정', 'Event')} ${L('추가: ', 'added: ')}${fmtDay(e.date)}${e.end ? ' ~ ' + shortD(e.end) : ''} ${e.time ? tLabel(e.time) : ''} ${evTitle(e.title)}${r.created.length > 1 ? L(` 외 ${r.created.length - 1}개`, ` +${r.created.length - 1} more`) : ''}`, L('취소', 'Undo'), () => {
      for (const x of r.created) { n.ign.push(x.key); delete S.ev[x.id]; } save(); render(); toast(L('일정을 뺐어요. 메모는 그대로 있어요.', 'Event removed. The note is still there.'));
    });
  } else if (r.sugg.length) {
    const s = r.sugg[0];
    toast(L(`“${evTitle(MK.title(s.line, s.p))}” ${fmtDay(s.p.date)} ${tLabel(s.p.time)}로 넣을까요?`, `Add “${evTitle(MK.title(s.line, s.p))}” on ${fmtDay(s.p.date)} ${tLabel(s.p.time)}?`), L('일정으로 추가', 'Add'), () => { n.acc.push(s.key); syncNote(n); save(); render(); toast(L('추가했어요. 메모에서 날짜를 고칠 수 있어요.', 'Added. You can change the date in the note.')); }, 8000);
  } else toast(L('메모를 저장했어요.', 'Note saved.'));
}
function seed() {
  const t = todayD(), a = MK.addDays(t, 10), y = MK.addDays(t, -1), base = Date.now();
  const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
  const texts = [
    '[ ] 세탁기 수리 업체 전화\n[ ] 금요일까지 세금 서류 제출\n[x] 현관 전구 교체',
    `${md(y)} 오전 10시 거래처 미팅 박사장님\n견적서를 다시 보내 달라고 하심`,
    '매달 1일 렌트비',
    'Thursday 6pm gym',
    '다음 주 화요일 3시쯤 김집사 심방',
    `엄마 생신 ${md(a)}\n선물은 스카프 생각 중`,
    '토요일 12시 민수 점심\n이사 고민 중이라고 함. 동네 추천해 주기',
    '매주 수요일 저녁 7시 성경공부\n이번 주 범위는 요한복음 3장',
    '내일 오후 3시 치과 정기검진\n[ ] 보험카드 챙기기'
  ];
  S = store.reset({ notes: [], ev: {}, skin: S ? S.skin : 'auto', sample: true, seeded: true });
  texts.forEach((tx, i) => { const n = { id: uid() + i, text: tx, c: base - (texts.length - i) * 3600e3, u: base - (texts.length - i) * 3600e3, del: null, ign: [], acc: [] }; S.notes.unshift(n); });
  S.notes.forEach(n => syncNote(n));
  save();
}
function applySkin() { document.documentElement.dataset.skin = 'light'; } // 화면 테마는 없앴어요: 늘 기본 흰 화면

/* ---------- render ---------- */
function vGate() {
  const ready = store.ready || authErr; // 로그인 상태를 확인하는 동안엔 버튼 자리만 비워 둬요 (화면 모양은 그대로)
  return `<div class="gate-in gd">${gateDemoHTML()}
    <div class="brand"><img src="icons/icon-192.png" alt="" width="76" height="76"><div class="bt"><h1>${L('메모콕', 'MemoKok')}</h1><p class="lead">${L('적기만 하면 일정이 되는 메모', 'Write it, and it’s scheduled')}</p></div></div>
    <p class="muted gtxt">${L('“금요일 7시 교회 모임”이라고 쓰면<br>달력에 콕, 일정이 잡혀요.<br>시간, 요일, 날짜를 자동으로 인식해요.<br>태그(#, @)를 사용하면 더 편해요.', 'Type “Friday 7pm church meetup” and<br>it lands on your calendar.<br>Times, weekdays and dates are recognized automatically.<br>Tags (#, @) make it even easier.')}</p>
    <div class="gate-btns" id="gdbtns"${ready ? '' : ' style="visibility:hidden"'}><button class="btn gbtn" data-act="login">${L('Google로 계속하기', 'Continue with Google')}</button>${Cloud.apple ? `<button class="btn gbtn dark" data-act="loginApple">${L('Apple로 계속하기', 'Continue with Apple')}</button>` : ''}</div>
    ${authErr ? `<p class="err">${esc(authErr)}</p>` : ''}</div>`;
}
// 로그인 전 화면 데모: 일정 3줄을 쓰고 '콕 저장' → 일정 칩이 달력 날짜로 쏙 들어가요. (날짜는 오늘 기준으로 자동)
const gdItems = () => {
  const t = todayD(), W = WDS();
  const E = LANG === 'ko' ? [['7시', '교회 모임', '19:00'], ['10시', '치과', '10:00'], ['12시', '식사 약속', '12:00']] : [['7pm', 'church meetup', '19:00'], ['10am', 'dentist', '10:00'], ['12pm', 'lunch', '12:00']];
  return [1, 4, 10].map((n, i) => {
    const d = MK.addDays(t, n), md = `${d.getMonth() + 1}/${d.getDate()}`, f = fmtT(E[i][2]);
    return { ds: MK.ymd(d), text: `${md} ${W[d.getDay()]} ${E[i][0]} ${E[i][1]}`, chip: LANG === 'ko' ? `${md}(${W[d.getDay()]}) ${f.ap} ${f.hm}` : `${W[d.getDay()]} ${md} · ${f.hm} ${f.ap}` };
  });
};
function gateDemoHTML() {
  const t = todayD(), start = MK.addDays(t, -t.getDay()), W = WDS();
  const cells = Array.from({ length: 28 }, (_, i) => { const d = MK.addDays(start, i); return `<span class="day${MK.ymd(d) === MK.ymd(t) ? ' today' : ''}${d.getMonth() !== t.getMonth() ? ' out' : ''}" data-d="${MK.ymd(d)}"><span class="dnum">${d.getDate()}</span><div class="dots"></div></span>`; }).join('');
  return `<div class="gdwrap" id="gdwrap"><div class="gdemo" id="gdemo" aria-hidden="true"><div class="composer"><textarea id="gdta" rows="3" readonly tabindex="-1"></textarea><div class="chips" id="gdchips"></div>
    <div class="row"><span class="muted kbhint"></span><span class="btn" id="gdsave">${L('저장', 'Save')}</span></div></div>
    <div class="gdcal"><p class="gdt">${L(`${t.getMonth() + 1}월`, t.toLocaleDateString('en-US', { month: 'long' }))}</p><div class="grid wds">${W.map(w => `<div class="wd">${w}</div>`).join('')}</div><div class="grid">${cells}</div></div><svg class="gdov" id="gdov"></svg></div></div>`;
}
let gdT = [];
function gateDemo() {
  gdT.forEach(clearTimeout); gdT = [];
  const demo = $('#gdemo'); if (!demo) return;
  const items = gdItems(), at = (ms, f) => gdT.push(setTimeout(() => { if ($('#gdemo') === demo) f(); }, ms));
  const NSV = 'http://www.w3.org/2000/svg', ta = $('#gdta'), chips = $('#gdchips'), ov = $('#gdov'), save = $('#gdsave'), comp = demo.querySelector('.composer');
  const SC = 0.7, wrap = $('#gdwrap'); if (wrap) wrap.style.height = Math.round(demo.offsetHeight * SC) + 'px';
  const rel = el => { const a = demo.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: (b.left - a.left + b.width / 2) / SC, y: (b.top - a.top) / SC }; }; // 70%로 줄여 보이니 화면 좌표를 원래 크기로 되돌려 써요
  const cell = ds => demo.querySelector(`.day[data-d="${ds}"]`);
  const dot = ds => { const i = document.createElement('i'); cell(ds).querySelector('.dots').append(i); requestAnimationFrame(() => i.classList.add('go')); };
  const reset = () => { ta.value = ''; chips.innerHTML = ''; ov.innerHTML = ''; demo.style.opacity = 1; comp.classList.remove('saved'); save.classList.remove('press'); demo.querySelectorAll('.dots i').forEach(e => e.remove()); };
  const chipFor = k => { const c = document.createElement('span'); c.className = 'chip ev'; c.textContent = items[k].chip; c.id = 'gdc' + k; chips.append(c); requestAnimationFrame(() => c.classList.add('go')); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { reset(); ta.value = items.map(x => x.text).join('\n'); items.forEach((_, k) => chipFor(k)); comp.classList.add('saved'); items.forEach(it => dot(it.ds)); return; }
  const fly = (k, delay) => at(delay, () => {
    const c = $('#gdc' + k); if (!c) return;
    const cr = c.getBoundingClientRect(), dr = demo.getBoundingClientRect(), B = rel(cell(items[k].ds)), sx = (cr.left - dr.left) / SC, sy = (cr.top - dr.top) / SC, cw = cr.width / SC, ch = cr.height / SC;
    const g = c.cloneNode(true); g.removeAttribute('id'); g.className = 'chip ev go';
    Object.assign(g.style, { position: 'absolute', left: sx + 'px', top: sy + 'px', margin: 0, zIndex: 5 });
    demo.append(g); c.style.visibility = 'hidden';
    const dx = B.x - (sx + cw / 2), dy = B.y + 14 - (sy + ch / 2);
    const fl = g.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1, offset: 0 }, { transform: `translate(${dx * .35}px,${dy * .22}px) scale(.9)`, opacity: 1, offset: .35 },
      { transform: `translate(${dx}px,${dy}px) scale(.12)`, opacity: .9, offset: .92 }, { transform: `translate(${dx}px,${dy}px) scale(.05)`, opacity: 0, offset: 1 }], { duration: 760, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'forwards' });
    fl.onfinish = () => {
      g.remove();
      const r = document.createElementNS(NSV, 'circle'); r.setAttribute('pathLength', '1'); r.setAttribute('cx', B.x); r.setAttribute('cy', B.y + 17); r.setAttribute('r', 17);
      ov.append(r); requestAnimationFrame(() => requestAnimationFrame(() => r.classList.add('go')));
      dot(items[k].ds); cell(items[k].ds).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    };
  });
  const run = () => {
    reset(); const per = 42, gap = 550; let t = 450;
    items.forEach((it, k) => {
      const st = t;
      for (let i = 1; i <= it.text.length; i++) at(st + i * per, () => { ta.value = items.map((x, j) => j < k ? x.text : j === k ? it.text.slice(0, i) : '').filter((x, j) => j <= k).join('\n'); });
      at(st + it.text.length * per + 160, () => chipFor(k));
      t = st + it.text.length * per + 160 + gap;
    });
    at(t + 300, () => save.classList.add('press'));
    at(t + 460, () => { save.classList.remove('press'); comp.classList.add('saved'); });
    items.forEach((_, k) => fly(k, t + 560 + k * 420));
    at(t + 560 + 3 * 420 + 3000, () => { demo.style.transition = 'opacity .45s'; demo.style.opacity = 0; });
    at(t + 560 + 3 * 420 + 3600, run);
  };
  run();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { gdT.forEach(clearTimeout); gdT = []; } else if ($('#gdemo')) gateDemo(); });
// 자정이 지나면 '오늘'을 새 날로: 앱을 켜 둔 채 밤을 넘기거나 다시 열었을 때 (어제 표시가 남지 않게)
let shownDay = null;
function dayRollover() {
  const ds = MK.ymd(todayD()); if (!shownDay) { shownDay = ds; return; }
  if (ds === shownDay) return;
  const old = shownDay; shownDay = ds;
  if (calSel === old) calSel = ds; // 어제를 고른 채였으면 오늘로
  if (calM && MK.ymd(calM).slice(0, 7) === old.slice(0, 7) && ds.slice(0, 7) !== old.slice(0, 7)) calM = new Date(todayD().getFullYear(), todayD().getMonth(), 1);
  if (S) render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) dayRollover(); });
setInterval(dayRollover, 60000);
// 검색창에 글자를 치는 동안엔 검색창은 그대로 두고 아래 결과만 바꿔요.
// 검색창까지 다시 그리면 한글 조합(ㄱ→교→교회)이 끊겨서 'ㄱ교교ㅎ회회'처럼 써져요.
function softRender(id) {
  const cur = document.getElementById(id); if (!cur) { render(); return; }
  const x = document.createElement('div'); x.innerHTML = tab === 'notes' ? vNotes() : '';
  const nx = x.querySelector('#' + id); if (!nx) { render(); return; }
  cur.innerHTML = nx.innerHTML;
}
// 메모 글 고친 것 저장 (저장 버튼, 뒤로 가기). 못 하면 false
// 메모 편집칸 높이를 글에 맞춰요. 글이 바뀔 때만, 높이가 실제로 달라질 때만 (커서·스크롤이 튀지 않게)
// 오늘 입력창도 글 길이에 맞춰 늘어나요 — 숨은 줄이 없어야 스페이스 길게 눌러 커서를 어디든 옮길 수 있어요
const cmpFit = shrink => {
  const t = $('#cmp'); if (!t) return;
  if (!shrink) { if (t.scrollHeight > t.clientHeight) t.style.height = t.scrollHeight + 'px'; return; }
  const y = window.scrollY; t.style.height = ''; if (t.scrollHeight > t.clientHeight) t.style.height = t.scrollHeight + 'px';
  if (window.scrollY !== y) window.scrollTo(0, y);
};
const edFit = shrink => {
  const t = $('#ed'); if (!t) return;
  if (t.classList.contains('live')) { const nb = t.parentNode.querySelector('.nbody'); if (nb && t.scrollHeight > t.clientHeight + 12) nb.style.minHeight = t.scrollHeight + 3 + 'px'; return; } // 글이 한 줄 넘게 늘었을 때만 키워요 (처음 누를 때는 크기 그대로) // 떠 있는 칸: 뒤 글 상자 높이로 키워요
  if (!shrink) { if (t.scrollHeight > t.clientHeight) t.style.height = t.scrollHeight + 2 + 'px'; return; } // 늘어날 때는 접지 않고 바로
  const sh = document.scrollingElement, st = sh ? sh.scrollTop : 0;
  t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px';
  if (sh && sh.scrollTop !== st) sh.scrollTop = st;
};
function saveEditNow(n) {
  const ta = $('#ed'); if (!ta || !n) return true;
  const old = new Set(n.text.split('\n'));
  // 새로 쓰거나 고친 줄만 "내일" → 날짜 (그대로 둔 줄은 손대지 않아요: 일정이 새로 달리지 않게). 기준은 지금
  const tx = ta.value.replace(/\s+$/, '').split('\n').map(l => old.has(l) ? l : MK.absolutize(l, now())).join('\n');
  if (!tx.trim()) { toast(L('빈 메모는 저장할 수 없어요. 지우려면 삭제를 눌러 주세요.', 'An empty note can’t be saved. Tap Delete to remove it.')); return false; }
  sheetCtx.edit = false;
  if (tx === n.text) { renderSheet(); return true; }
  // 날짜·글을 고친 줄은 일정이 새로 달리지만, 사용자에게는 '고친 것'이에요. 일정 수가 늘었을 때만 '새로 만들었어요'
  const before = evsOf(n.id).length;
  n.text = tx; n.u = Date.now(); shareRule(n); syncNote(n); save(); render();
  const added = evsOf(n.id).length - before;
  toast(added > 0 ? L(`일정 ${added}개를 새로 만들었어요.`, `${added} new event${added > 1 ? 's' : ''} created.`) : L('저장했어요.', 'Saved.'));
  return true;
}
// 메모 탭 끝(#moreNotes)이 보이면 50개 더 그려요
let moreIO = null;
function watchMore() {
  if (moreIO) { moreIO.disconnect(); moreIO = null; }
  const m = $('#moreNotes'); if (!m || !('IntersectionObserver' in window)) return;
  moreIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { moreIO.disconnect(); moreIO = null; nShown += 50; const y = window.scrollY; render(); window.scrollTo(0, y); } }, { rootMargin: '400px 0px' });
  moreIO.observe(m);
}
function render() {
  dbg('render');
  if (!shownDay) shownDay = MK.ymd(todayD());
  bump();
  const v = $('#view');
  const gate = Cloud.enabled && !user;
  document.body.classList.toggle('gate', gate);
  if (gate) {
    // 이미 떠 있는 로그인 화면은 다시 그리지 않고 버튼 자리만 바꿔요 (애니메이션이 처음부터 다시 시작하지 않게)
    const cur = $('#gdemo') && $('#gdbtns');
    if (cur) { const x = document.createElement('div'); x.innerHTML = vGate(); const nb = x.querySelector('#gdbtns'); cur.replaceWith(nb); const er = v.querySelector('.gate-in > .err'); if (er) er.remove(); const ne = x.querySelector('.gate-in > .err'); if (ne) nb.after(ne); }
    else { v.innerHTML = vGate(); gateDemo(); }
    return;
  }
  const keep = document.activeElement && ['q'].includes(document.activeElement.id) && document.activeElement.id;
  const draft = $('#cmp') ? $('#cmp').value : cmpKeep; if (draft !== cmpKeep) keepDraft(draft); // 다른 탭에 다녀와도 쓰던 글을 지켜요
  v.classList.toggle('home', tab === 'today');
  v.innerHTML = tab === 'today' ? vToday() : tab === 'notes' ? vNotes() : tab === 'cal' ? vCal() : tab === 'support' ? vSupport() : vNotes();
  calStick();
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  $('#fab').hidden = !(tab === 'today' || tab === 'notes');
  watchMore();
  if ($('#cmp')) {
    $('#cmp').value = draft; $('#cmpChips').innerHTML = cmpChipsHTML(draft); cmpFit(true);
    if (wheel && wheel.id === CMPW) { const box = $('#cmpWheel'); box.innerHTML = wheelHTML(); box.hidden = false; wheelInit(); }
  } else if (wheel && wheel.id === CMPW) { wheel = null; cmpEv = null; }
  if (keep) { const q = document.getElementById(keep); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  // 메모를 고치는 중(편집칸에 커서가 있을 때)에는 시트를 다시 그리지 않아요 — 다시 그리면 커서가 사라져요
  if (sheetCtx && !(sheetCtx.edit && $('#ed') && document.activeElement === $('#ed'))) renderSheet();
}

// 확인 단계: 4초 안에 다시 안 누르면 원래 버튼으로
const unsure = (el, label) => setTimeout(() => { if (el.isConnected && el.dataset.sure) { delete el.dataset.sure; el.textContent = label; } }, 4000);
document.addEventListener('click', ev => {
  if (ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'INPUT') return; // 입력칸을 누른 건 커서 옮기기일 뿐 — 다른 동작(화면 다시 그리기 등)을 하지 않아요
  const wi = ev.target.closest && ev.target.closest('.wi'); if (wi) { const c = wi.parentNode; c.scrollTo({ top: [...c.children].indexOf(wi) * WH, behavior: 'smooth' }); return; }
  const el = ev.target.closest('[data-act],[data-tab],[data-note],[data-tag],[data-per],[data-tg],[data-ok],[data-day],[data-cal],[data-acc],[data-ign],[data-ics],[data-unev],[data-skin],[data-hol],[data-restore],[data-purge],[data-rsave],[data-rskip],[data-lang],[data-nf],[data-nv]');
  if (!el) { if (ev.target.id === 'dlg') $('#dlg').hidden = true; return; }
  const d = el.dataset;
  if (d.lang) { setLang(d.lang); return; }
  if (d.ok) { pend.delete(d.ok); render(); return; }
  if (d.tg) {
    const [id, i] = d.tg.split(':'), inToday = !!el.closest('.todo');
    toggleTodo(id, +i);
    if (inToday) { const n = noteById(id), t = n && MK.read(n.text.split('\n')[+i]).todo; if (t && t.done) pend.add(d.tg); else pend.delete(d.tg); render(); }
    return;
  }
  if (d.nf) { nFilter = d.nf; nView = 'all'; render(); return; }
  if (d.nv) { nView = nView === d.nv ? 'all' : d.nv; render(); return; }
  if (d.tab) { tab = d.tab; nShown = 50; backToCal = null; if (sheetCtx) { sheetCtx = null; sheetShow(false); } render(); window.scrollTo(0, 0); return; }
  if (d.tag) { openSheet({ type: 'col', kind: 'tag', key: d.tag }); return; }
  if (d.per) { openSheet({ type: 'col', kind: 'per', key: d.per }); return; }
  if (d.note && !d.act) { openSheet({ type: 'note', id: d.note }); return; }
  if (d.day) { calAll = (calSel === d.day && !calAll); calSel = d.day; render(); return; }
  if (d.cal) { const t = todayD(); if (d.cal === 'all') { calAll = true; } else if (d.cal === '0') { calM = new Date(t.getFullYear(), t.getMonth(), 1); calSel = MK.ymd(t); calAll = false; } else { calSlide(+d.cal); return; } render(); return; }
  if (d.rsave || d.rskip) {
    const [id, ds] = (d.rsave || d.rskip).split('|'), e = S.ev[id]; if (!e) return;
    if (d.rsave) { const inp = document.querySelector(`[data-rf="${CSS.escape(id + '|' + ds)}"]`); const v = inp.value.trim(); if (!v) { inp.focus(); return; } e.logs[ds] = v; toast(L('기록했어요. 메모와 사람 페이지에서 볼 수 있어요.', 'Saved. You can see it on the note and person pages.')); }
    else e.skips.push(ds);
    save(); render(); return;
  }
  const n = sheetCtx && sheetCtx.type === 'note' ? noteById(sheetCtx.id) : null;
  if (d.acc && n) { n.acc.push(d.acc); syncNote(n); save(); render(); toast(L('일정에 넣었어요. 아래에서 날짜를 고칠 수 있어요.', 'Added as an event. You can change the date below.')); return; }
  if (d.ign && n) { n.ign.push(d.ign); save(); render(); return; }
  if (d.unev) { const e = S.ev[d.unev]; const nn = noteById(e.noteId); nn.ign.push(e.key); delete S.ev[e.id]; save(); render(); toast(L('일정에서 뺐어요. 메모 글은 그대로예요.', 'Event removed. The note text is unchanged.')); return; }
  if (d.ics) { const e = S.ev[d.ics]; if (download(fname(e.title) + '.ics', icsOf([e]), 'text/calendar')) toast(L('캘린더 파일을 열면 내 캘린더에 추가돼요. 10분 전 알림도 함께 들어가요.', 'Open the calendar file to add it to your calendar. A reminder 10 minutes before is included.'), null, null, 6000); else showExport(L('내 캘린더에 넣기', 'Add to my calendar'), icsOf([e]), L('복사해서 .ics 파일로 저장한 뒤 열어 주세요.', 'Copy this, save it as an .ics file, then open it.')); return; }
  if (d.hol) { try { localStorage.setItem('memokok.hol', d.hol); } catch (e) {} render(); renderSheet(); return; }
  if (d.skin) { S.skin = d.skin; applySkin(); save(); renderSheet(); return; }
  if (d.restore) { noteById(d.restore).del = null; save(); renderSheet(); toast(L('메모를 복원했어요.', 'Note restored.')); return; }
  if (d.purge) { if (el.dataset.sure) { S.notes = S.notes.filter(x => x.id !== d.purge); for (const e of Object.values(S.ev)) if (e.noteId === d.purge) delete S.ev[e.id]; save(); renderSheet(); } else { el.dataset.sure = 1; el.textContent = L('정말 삭제?', 'Delete for good?'); } return; }
  switch (d.act) {
    case 'saveCmp': if (rec) rec.abort(); saveComposer(); break;
    case 'mic': mic(el); break;
    case 'addDay': {
      const d = MK.fromYmd(calSel), y = d.getFullYear() !== todayD().getFullYear();
      const txt = LANG === 'ko' ? `${y ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) }) + ' ';
      backToCal = calSel; tab = 'today'; render(); window.scrollTo(0, 0);
      const c = $('#cmp'); if (c) { c.value = txt; $('#cmpChips').innerHTML = cmpChipsHTML(txt); c.focus(); c.setSelectionRange(txt.length, txt.length); }
      break;
    }
    case 'settings': trashAll = false; resetOpen = false; openSheet({ type: 'set' }); break;
    case 'updNow': ev.preventDefault(); hardReload(); break;
    case 'updCheck': ev.preventDefault(); checkUpdate(true); break;
    case 'dbgTap': dbgTaps = (dbgTaps || 0) + 1; if (dbgTaps >= 5) { dbgTaps = 0; try { localStorage.setItem('memokok.dbg', localStorage.getItem('memokok.dbg') ? '' : '1'); } catch (e) {} location.reload(); } break;
    case 'nmenu': { const m = el.parentElement.querySelector('.nmenu'); if (m) { m.hidden = !m.hidden; el.setAttribute('aria-expanded', !m.hidden); } break; }
    case 'close': if (sheetCtx && sheetCtx.edit && !saveEditNow(noteById(sheetCtx.id))) break; closeSheet(); break;
    case 'edit': startEditAt(ev.clientX, ev.clientY); break;
    case 'cancelEdit': sheetCtx.edit = false; renderSheet(); break;
    case 'saveEdit': saveEditNow(n); break;
    case 'trash': { if (!el.dataset.sure) { const ic = el.innerHTML; el.dataset.sure = 1; el.classList.add('sure'); el.textContent = L('삭제할까요?', 'Delete?'); setTimeout(() => { if (el.isConnected && el.dataset.sure) { delete el.dataset.sure; el.classList.remove('sure'); el.innerHTML = ic; } }, 4000); break; } const id = n.id; n.del = Date.now(); save(); dropSheet(); toast(L('휴지통으로 옮겼어요.', 'Moved to trash.'), L('되돌리기', 'Undo'), () => { noteById(id).del = null; save(); render(); }); break; }
    case 'clearSample': S = store.reset({ notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }); render(); toast(L('예시를 지웠어요. 이제 직접 써 보세요.', 'Samples cleared. Now write your own!')); break;
    case 'wipe': if (el.dataset.sure) { S = store.reset({ notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }); closeSheet(); } else { el.dataset.sure = 1; el.textContent = L('정말 모두 지울까요?', 'Erase everything?'); unsure(el, L('모두 지우기', 'Erase all')); } break;
    case 'expMd': showExport(L('메모 내보내기', 'Export notes'), live().sort((a, b) => a.c - b.c).map(x => `## ${new Date(x.c).toLocaleString(LOC())}\n\n${x.text}\n`).join('\n'), L('모든 메모를 마크다운 텍스트로 모았어요.', 'All your notes gathered as Markdown text.'), { name: 'memokok-notes.md', type: 'text/markdown' }); break;
    case 'expIcs': showExport(L('일정 내보내기', 'Export events'), icsOf(evLive()), L('모든 일정(반복 포함)이 캘린더 파일 하나에 들어 있어요. 어떤 캘린더 앱에서든 열려요.', 'All events (including repeats) in one calendar file. Opens in any calendar app.'), { name: 'memokok-calendar.ics', type: 'text/calendar' }); break;
    case 'cmpShare': cmpShare = !cmpShare; el.setAttribute('aria-pressed', cmpShare); break;
    case 'noteShare': {
      n.shareOn = !isShared(n); shareRule(n); n.u = Date.now(); save(); render();
      toast(n.shared ? L('공유하는 메모가 됐어요.', 'This note is now shared.') : L('나만 보는 메모로 바꿨어요.', 'This note is now private.')); break;
    }
    case 'spCreate': { const nm = ($('#spName').value || L('우리 가족', 'Our Family')).trim().slice(0, 20); el.disabled = true;
      sp.create(nm).then(() => toast(L('일정 공유를 만들었어요. 이제 초대해 보세요.', 'Shared space created. Now invite someone.')), e => { el.disabled = false; toast(L('만들지 못했어요. (', 'Could not create it. (') + (e.code || e.message) + ')', null, null, 8000); }); break; }
    case 'spInvite': case 'spInviteLink': openInvite(); break;
    case 'invKakao': shareInvite(sp.invUrl); break;
    case 'invCopy': copyInv(); break;
    case 'spLeave': if (el.dataset.sure) { leaveSpace(); } else { el.dataset.sure = 1; el.textContent = L('정말 공유를 취소할까요?', 'Stop sharing for real?'); } break;
    case 'joinYes': joinSpace(); break;
    case 'joinNo': sp.cancelJoin(); $('#dlg').hidden = true; break;
    case 'kakao': shareKakao(); break;
    case 'qr': showQR(); break;
    case 'copyLink': copyLink(); break;
    case 'dl': if (expFile) download(expFile.name, $('#expTx').value, expFile.type); break;
    case 'login': case 'loginApple': authErr = ''; el.disabled = true; Cloud.signIn(d.act === 'loginApple' ? 'apple' : 'google').catch(e => { authErr = L('로그인하지 못했어요. (', 'Could not log in. (') + (e.code || e.message) + ')'; render(); }); break;
    case 'whOpen': { audioOn(); const e = S.ev[el.dataset.id]; if (!e) break; if (wheel && wheel.id === e.id && wheel.which === el.dataset.which) wheel = null; else wheelOpen(e, el.dataset.which); renderSheet(); if (wheel) document.querySelector('.whp').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); break; }
    case 'whCancel': if (wheel && wheel.id === CMPW) { cmpWheelClose(); break; } wheel = null; renderSheet(); break;
    case 'whDone': if (wheel && wheel.id === CMPW) { cmpWheelDone(); break; } wheelDone(); break;
    case 'cmpWheel': audioOn(); cmpWheelOpen(+d.ln); break;
    case 'cmpIns': cmpInsert(d.v); break;
    case 'qIns': qInsert(el.closest('.composer') ? $('#cmp') : $('#ed'), d.q); break;
    case 'whDur': { if (!wheel) break; wheel.dur = +el.dataset.v; el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)); const e = S.ev[wheel.id], pv = document.getElementById('whPrev'); if (e && pv) pv.textContent = whText(e, 'start', wheel); break; }
    case 'whNoEnd': { const e = S.ev[wheel && wheel.id]; wheel = null; if (!e) break; e.end = null; e.endTime = null; e.manual = true; save(); render(); toast(L('끝을 지웠어요.', 'End cleared.')); break; }
    case 'allday': { wheel = null; let e = S.ev[el.dataset.id]; if (!e) break; const r = moveEv(e, e.date, e.time || e.endTime ? null : '09:00'); e = r.e; if (!e.time) e.endTime = null; e.manual = true; save(); render(); toast(movedMsg(r)); break; }
    case 'tagsMore': tagsAll = true; render(); break;
    case 'fab': { /* 메모 화면의 + 도 오늘 입력창으로 */ if (tab !== 'today') { tab = 'today'; render(); } window.scrollTo(0, 0); const c = $('#cmp'); if (c) c.focus({ preventScroll: true }); break; }
    case 'colToNotes': query = query.trim(); nView = 'all'; tab = 'notes'; render(); window.scrollTo(0, 0); break;
    case 'favTag': { const k = sheetCtx && sheetCtx.key; if (!k) break; const f = favTags(), on = f.includes(k);
      setFavTags(on ? f.filter(x => x !== k) : [...f, k]); renderSheet(); render();
      toast(on ? L('즐겨찾기에서 뺐어요.', 'Removed from favorites.') : L('모음 맨 앞에 보여요.', 'Shown first in Browse.')); break; }
    case 'ngrp': { const k = el.dataset.k; if (nOpen.has(k)) nOpen.delete(k); else nOpen.add(k); render(); break; }
    case 'sendEv': { const e = S.ev[el.dataset.id]; if (e) sendEv(e); break; }
    case 'impEv': { const e = S.ev[el.dataset.id]; if (!e) break; e.imp = !e.imp; bump(); save(); render(); toast(e.imp ? L('깃발을 달았어요. 중요 일정이에요.', 'Flagged as important.') : L('깃발을 뗐어요.', 'Unflagged.')); break; }
    case 'pin': { const n = noteById(sheetCtx && sheetCtx.id); if (!n) break; const me = myId(), on = isPinned(n);
      n.pins = on ? (n.pins || []).filter(x => x !== me) : [...(n.pins || []), me]; save(); render();
      { const b = $('#sheet [data-act=pin]'); if (b) b.setAttribute('aria-pressed', String(!on)); }
      break; } // 설명 없이 핀 색만 바뀌어요 (빨강 = 고정, 회색 = 풀림)
    case 'resetTgl': resetOpen = !resetOpen; renderSheet(); break;
    case 'trashMore': trashAll = true; renderSheet(); break;
    case 'repCustom': repCustom = repCustom === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'repApply': { const e = S.ev[el.dataset.id]; if (!e) break; const n = parseInt($('#repN').value, 10); if (!(n >= 1)) { $('#repN').focus(); break; } e.repeat = MK.Repeat.make(n, $('#repU').value); e.manual = true; repCustom = null; save(); render(); break; }
    case 'rep': { const e = S.ev[el.dataset.id]; if (!e) break; repCustom = null; e.repeat = el.dataset.v || null; e.manual = true; save(); render(); break; }
    case 'logout': setSpHint(false); store.signOut().then(() => location.reload()); break;
    case 'delAcct': if (el.dataset.sure) { el.textContent = L('삭제하는 중…', 'Deleting…'); store.deleteAccount().then(() => { location.reload(); }, e => toast(L('계정을 삭제하지 못했어요. 다시 로그인한 뒤 시도해 주세요. (', 'Could not delete the account. Log in again and retry. (') + (e.code || e.message) + ')', null, null, 8000)); } else { el.dataset.sure = 1; el.textContent = L('메모와 계정을 모두 지울까요?', 'Delete all notes and your account?'); unsure(el, L('계정 삭제', 'Delete account')); } break;
    case 'copy': { const tx = $('#expTx'); tx.select(); (navigator.clipboard ? navigator.clipboard.writeText(tx.value) : Promise.reject()).then(() => toast(L('복사했어요.', 'Copied.')), () => toast(L('텍스트를 길게 눌러 직접 복사해 주세요.', 'Press and hold the text to copy it.'))); break; }
    case 'dlgClose': $('#dlg').hidden = true; break;
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { if (ev.target.id === 'cmp') { ev.preventDefault(); saveComposer(); } else if (ev.target.id === 'ed') { ev.preventDefault(); document.querySelector('[data-act=saveEdit]').click(); } }
  if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.rf) { const b = document.querySelector(`[data-rsave="${CSS.escape(ev.target.dataset.rf)}"]`); b && b.click(); }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('evr')) { ev.preventDefault(); ev.target.click(); }
  if (ev.key === 'Escape') { if (!$('#dlg').hidden) $('#dlg').hidden = true; else if (sheetCtx) closeSheet(); }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'cmp') { keepDraft(ev.target.value); cmpFit(/^delete/.test(ev.inputType || '')); cmpWheelClose(); $('#cmpChips').innerHTML = cmpChipsHTML(ev.target.value); }
  if (ev.target.id === 'ed') { edFit(/^delete/.test(ev.inputType || '')); /* 지울 때만 줄여요 */ const n = noteById(sheetCtx.id); $('#edChips').innerHTML = chipsFor(ev.target.value, new Date(n.c), false, n.id); }
  if (ev.target.id === 'q') { query = ev.target.value; softRender('qres'); }
});

// 달을 넘기면 아래 일정 목록도 그 달로: 오늘이 있는 달이면 오늘, 아니면 1일 선택
function moveMonth(n) {
  calM = new Date(calM.getFullYear(), calM.getMonth() + n, 1);
  const t = todayD();
  const cur = calM.getFullYear() === t.getFullYear() && calM.getMonth() === t.getMonth();
  calSel = cur ? MK.ymd(t) : MK.ymd(calM); calAll = true;
}

// 달력 좌우로 넘기기: 손가락을 따라 이번 달이 밀리고 옆 달(일정 목록 포함)이 따라 들어와요. 놓으면 착 붙어요.
const calMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
let calSwiped = 0; // 방금 밀었으면 그 손가락의 '톡'은 날짜 누름으로 치지 않아요
function calSlide(n, from = 0) { // n: +1 다음 달, -1 이전 달. from: 이미 밀린 거리(px)
  const tr = document.querySelector('.caltr'), vp = document.querySelector('.calvp');
  if (!tr || !calMotion()) { moveMonth(n); render(); return; }
  const w = vp.clientWidth;
  if (!tr.querySelector('.calpg.nb')) tr.insertAdjacentHTML('beforeend', `<div class="calpg nb" data-n="${n}" style="left:${n * 100}%">${calPage(n)}</div>`);
  moveMonth(n); // 달은 바로 바꾸고(제목도), 그림만 밀려가요
  const h = document.querySelector('.cal-h'); if (h) { const x = document.createElement('div'); x.innerHTML = calParts()[0]; h.replaceWith(x.querySelector('.cal-h')); }
  tr.style.transition = 'none'; tr.style.transform = `translateX(${from}px)`; tr.offsetWidth;
  tr.style.transition = ''; tr.classList.add('anim'); tr.style.transform = `translateX(${-n * w}px)`;
  let done = false; const fin = () => { if (done) return; done = true; if (tab === 'cal') render(); };
  tr.addEventListener('transitionend', fin, { once: true }); setTimeout(fin, 450);
}
(function () {
  let st = null; // { x, y, t, id, drag, w }
  const tr = () => document.querySelector('.caltr');
  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || !e.target.closest('.calvp') || !calM) return;
    st = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, drag: false, w: document.querySelector('.calvp').clientWidth };
  });
  document.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.drag) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } // 위아래 스크롤
      if (Math.abs(dx) < 10) return;
      st.drag = true; const t = tr(); if (!t) { st = null; return; }
      t.classList.remove('anim');
      t.insertAdjacentHTML('beforeend', `<div class="calpg nb" data-n="-1" style="left:-100%">${calPage(-1)}</div><div class="calpg nb" data-n="1" style="left:100%">${calPage(1)}</div>`);
      try { e.target.setPointerCapture && document.querySelector('.calvp').setPointerCapture(e.pointerId); } catch (_) {}
    }
    st.dx = dx; st.lt = performance.now(); st.vx = (dx - (st.pdx || 0)) / Math.max(1, st.lt - (st.pt || st.t)); st.pdx = dx; st.pt = st.lt;
    tr().style.transform = `translateX(${dx}px)`;
  });
  const end = e => {
    if (!st || e.pointerId !== st.id) return;
    const s0 = st; st = null; if (!s0.drag) return;
    calSwiped = performance.now();
    const dx = s0.dx || 0, fast = Math.abs(s0.vx || 0) > 0.45 && Math.sign(s0.vx) === Math.sign(dx);
    const t = tr(); if (!t) return;
    if (Math.abs(dx) > s0.w * 0.22 || (fast && Math.abs(dx) > 20)) {
      const n = dx < 0 ? 1 : -1;
      t.querySelectorAll('.calpg.nb').forEach(p => { if (+p.dataset.n !== n) p.remove(); });
      calSlide(n, dx);
    } else { // 제자리로
      t.classList.add('anim'); t.style.transform = 'translateX(0)';
      const back = () => { t.classList.remove('anim'); t.querySelectorAll('.calpg.nb').forEach(p => p.remove()); };
      t.addEventListener('transitionend', back, { once: true }); setTimeout(back, 450);
    }
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  // 밀고 난 직후의 클릭(날짜 누름)은 무시
  document.addEventListener('click', e => { if (performance.now() - calSwiped < 350 && e.target.closest('.calvp')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();

function applyLang() {
  document.documentElement.lang = LANG;
  document.title = L('MemoKok 메모콕', 'MemoKok');
  const lt = $('#logoT'); if (lt) lt.innerHTML = LANG === 'ko' ? '메모콕 <span class="muted" style="font-weight:500">MemoKok</span>' : 'MemoKok';
  const names = { today: L('홈', 'Home'), notes: L('메모', 'Notes'), cal: L('달력', 'Calendar'), col: L('모음', 'Browse'), support: L('후원', 'Support') };
  document.querySelectorAll('.tabs button').forEach(b => { if (b.lastChild) b.lastChild.textContent = names[b.dataset.tab]; });
  const tb = $('.tabs'); if (tb) tb.setAttribute('aria-label', L('메뉴', 'Menu'));
  const v = $('#ver'); if (v) v.setAttribute('aria-label', L('버전', 'Version'));
  const st = document.querySelector('[data-act=settings]'); if (st) st.setAttribute('aria-label', L('설정', 'Settings'));
  const lb = $('#langBtn'); if (lb) { lb.textContent = LANG === 'ko' ? 'EN' : '한'; lb.dataset.lang = LANG === 'ko' ? 'en' : 'ko'; lb.setAttribute('aria-label', LANG === 'ko' ? 'English로 바꾸기' : 'Switch to Korean'); }
  document.dispatchEvent(new Event('mk:lang'));
}
function setLang(l) {
  if (l !== 'ko' && l !== 'en') return;
  LANG = l; try { localStorage.setItem('memokok.lang', l); } catch (e) {}
  applyLang(); render();
}
applyLang();
{ const m = location.hash.match(/^#join-([A-Z0-9]{6,20})$/); if (m) { try { localStorage.setItem('mk.join', m[1]); } catch (e) {} history.replaceState(null, '', location.pathname); } }
store.start({
  onChange() { S = store.data; user = store.user; authErr = store.authErr || authErr; applySkin(); render(); },
  onSync(u) { Cloud.getSpaceId(u.uid).then(id => { if (id) { sp.attach(id); return; } if (S.notes.some(n => n.shared)) sp.detach(); if (spHint) { setSpHint(false); render(); } }).finally(checkInvite); }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
// 새 버전 자동 적용: 아이폰 홈 화면 앱은 다시 열어도 예전 화면이 그대로 이어질 때가 많아서,
// 앱으로 돌아올 때마다 서버의 버전을 확인하고 새 버전이면 (쓰던 글이 없을 때) 스스로 새로고침해요.
let updChecking = false, newVer = '';
async function hardReload() {
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {} // 옛 파일이 남아 있지 않게
  location.reload();
}
async function checkUpdate(manual) {
  if (updChecking || location.protocol !== 'https:') return; updChecking = true;
  try {
    const r = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    const { v } = await r.json();
    if (v && v !== APP_VERSION) {
      newVer = v; if (sheetCtx && sheetCtx.type === 'settings') renderSheet();
      const busy = $('#ed') || ($('#cmp') && $('#cmp').value.trim());
      let last = ''; try { last = sessionStorage.getItem('memokok.upd') || ''; } catch (e) {}
      if (!busy && last !== v) { try { sessionStorage.setItem('memokok.upd', v); } catch (e) {} await hardReload(); return; }
      // 쓰던 글이 있거나 한 번 새로고침해도 안 바뀌었으면, 눌러서 업데이트하게 알려 줘요
      toast(L(`새 버전(v${v})이 있어요.`, `New version (v${v}) available.`), L('업데이트', 'Update'), hardReload, 10000);
    } else if (manual) toast(L('최신 버전이에요.', 'You’re up to date.'));
  } catch (e) { if (manual) toast(L('버전을 확인하지 못했어요. 인터넷을 확인해 주세요.', 'Could not check for updates.')); }
  updChecking = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setTimeout(checkUpdate, 3000);
}

// 상단 고정 높이 측정 (날짜 제목을 헤더 바로 아래에 붙임)
(function () {
  const set = () => { const t = document.querySelector('.top'); if (t) document.documentElement.style.setProperty('--toph', (Math.ceil(t.getBoundingClientRect().height) - 1) + 'px'); };
  const t = document.querySelector('.top');
  if (t && window.ResizeObserver) new ResizeObserver(set).observe(t);
  window.addEventListener('resize', set); window.addEventListener('load', set); set();
})();
