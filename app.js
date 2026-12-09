import { Cloud, appUrl, kakaoJsKey } from './cloud.js';
import { holidaysOn } from './holidays.js';
const APP_VERSION = '1.7.8';
{
document.getElementById('ver').textContent = 'v' + APP_VERSION;
const $ = s => document.querySelector(s);
let LANG = (() => { try { const v = localStorage.getItem('memokok.lang'); if (v === 'ko' || v === 'en') return v; } catch (e) {} return /^ko/i.test(navigator.language || '') ? 'ko' : 'en'; })();
const L = (ko, en) => LANG === 'ko' ? ko : en;
const hasShTag = t => MK.tags(t).some(x => ['우리', '함께', '공유', 'share', 'shared', 'together'].includes(x.toLowerCase()));
const shortD = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const hols = ds => holidaysOn(ds, holMode(), LANG);
const holMode = () => { try { return localStorage.getItem('memokok.hol') || 'both'; } catch (e) { return 'both'; } };
const holPills = ds => hols(ds).map(h => `<span class="hol${h.off ? ' off' : ''}">${h.c === 'us' ? '🇺🇸 ' : h.c === 'kr' ? '🇰🇷 ' : ''}${esc(h.name)}</span>`).join('');
let repCustom = null, KEY = 'memokok.v1.local', user = null, authErr = '', booted = false, pendingUser = false;
let spaceId = null, space = null, cmpShare = false, invite = null;
const WDS = () => LANG === 'ko' ? [...'일월화수목금토'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REPL = { daily: ['매일', 'Daily'], weekly: ['매주', 'Weekly'], biweekly: ['격주', 'Biweekly'], monthly: ['매달', 'Monthly'], yearly: ['매년', 'Yearly'] };
const UNIT = { d: ['일', 'day'], w: ['주', 'week'], m: ['개월', 'month'], y: ['년', 'year'] };
const repParts = k => { const m = /^every:(\d+):([dwmy])$/.exec(k || ''); return m ? { n: +m[1], u: m[2] } : null; };
const rep = k => { const c = repParts(k); return c ? L(c.n + UNIT[c.u][0] + '마다', 'Every ' + c.n + ' ' + UNIT[c.u][1] + 's') : L(REPL[k][0], REPL[k][1]); };
const evTitle = s => s === '일정' ? L('일정', 'Event') : s;
const LOC = () => LANG === 'ko' ? 'ko-KR' : 'en-US';
const spanDays = (a, b) => Math.round((MK.fromYmd(b) - MK.fromYmd(a)) / 864e5) + 1;
const dayN = n => L(n + '일', n + (n === 1 ? ' day' : ' days'));
const cnt = n => L(n + '개', String(n));
let S = null, tab = 'today', calM = null, calSel = null, calAll = true, query = '', nFilter = 'all', sheetCtx = null;

function load() { try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r); } catch (e) {} return null; }
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function save() { saveLocal(); if (user && !pendingUser) Cloud.push(S, user.uid, saveLocal, spaceId); }
const me = () => ({ name: (user && (user.name || (user.email || '').split('@')[0])) || L('나', 'Me') });
const initialOf = uid => { const m = space && space.memberInfo && space.memberInfo[uid]; return [...((m && m.name) || '?')][0]; };
const nameOf = uid => { const m = space && space.memberInfo && space.memberInfo[uid]; return (m && m.name) || L('가족', 'Member'); };
const isShared = n => !!(n && n.shared);
const evShared = e => isShared(noteById(e.noteId));
function shareRule(n) {
  if (!spaceId) return;
  if (n.by && user && n.by !== user.uid) { n.shared = true; return; }
  n.shared = !!(n.shareOn || hasShTag(n.text));
}
const dropEv = id => { for (const e of Object.values(S.ev)) if (e.noteId === id) delete S.ev[e.id]; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => new Date();
const todayD = () => MK.sod(now());
const nowHM = () => { const d = now(); return MK.pad(d.getHours()) + ':' + MK.pad(d.getMinutes()); };

function fmtDay(s) {
  const d = MK.fromYmd(s), diff = Math.round((d - todayD()) / 864e5);
  const base = LANG === 'ko' ? `${d.getMonth() + 1}/${d.getDate()}(${WDS()[d.getDay()]})` : `${WDS()[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
  return diff === 0 ? L('오늘', 'Today') : diff === 1 ? L('내일', 'Tomorrow') : diff === 2 ? L('모레', base) : base;
}
const fullDay = s => { const d = MK.fromYmd(s); return LANG === 'ko' ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${WDS()[d.getDay()]}요일` : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
function fmtT(t) { if (!t) return null; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? L('오전', 'AM') : L('오후', 'PM'); h = h % 12 || 12; return { ap, hm: `${h}:${MK.pad(m)}` }; }
const tLabel = t => { const f = fmtT(t); return f ? (LANG === 'ko' ? `${f.ap} ${f.hm}` : `${f.hm} ${f.ap}`) : L('종일', 'All day'); };

/* ---------- data ---------- */
const live = () => S.notes.filter(n => !n.del);
const noteById = id => S.notes.find(n => n.id === id);
const evLive = () => Object.values(S.ev).filter(e => { const n = noteById(e.noteId); return n && !n.del; });

function syncNote(n) {
  const created = [], sugg = [], keys = new Set();
  n.text.split('\n').forEach(line => {
    if (MK.TODO_RE.test(line)) return;
    const p = MK.parse(line, now());
    if (!p) return;
    const key = MK.hash(line);
    if (n.ign.includes(key)) return;
    if (p.amb && !n.acc.includes(key)) { sugg.push({ key, line, p }); return; }
    keys.add(key);
    const id = n.id + ':' + key;
    if (!S.ev[id]) {
      S.ev[id] = { id, noteId: n.id, key, title: MK.title(line, p), date: p.date, end: p.end || null, time: p.time, repeat: p.repeat, kind: p.kind, tags: MK.tags(line), people: MK.people(line), logs: {}, skips: [], manual: false };
      created.push(S.ev[id]);
    }
  });
  for (const e of Object.values(S.ev)) if (e.noteId === n.id && !keys.has(e.key)) delete S.ev[e.id];
  return { created, sugg };
}
function suggestions(n) {
  const out = [];
  n.text.split('\n').forEach(line => {
    if (MK.TODO_RE.test(line)) return;
    const p = MK.parse(line, now()); if (!p || !p.amb) return;
    const key = MK.hash(line);
    if (!n.ign.includes(key) && !n.acc.includes(key)) out.push({ key, line, p });
  });
  return out;
}
const occOn = d => evLive().filter(e => MK.occurs(e, d)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
function nextOcc(e, from, max = 400) { for (let i = 0; i <= max; i++) { const d = MK.addDays(from, i); if (MK.occurs(e, d)) return d; } return null; }
function todos() {
  const out = [];
  for (const n of live()) n.text.split('\n').forEach((line, i) => {
    const m = line.match(MK.TODO_RE); if (!m) return;
    const done = !!(m[1] && m[1].trim());
    const p = MK.parse(line, new Date(n.c));
    out.push({ n, i, done, text: MK.title(line, p && !p.amb ? p : null).replace(/^일정$/, line.replace(MK.TODO_RE, '')), raw: line.replace(MK.TODO_RE, ''), due: p ? p.date : null });
  });
  return out;
}
const pend = new Set();   // 오늘 화면에서 막 체크해서 '확인'을 기다리는 할 일
function toggleTodo(noteId, i) {
  const n = noteById(noteId); const L = n.text.split('\n');
  L[i] = L[i].replace(MK.TODO_RE, m => /\[\s?\]/.test(m) ? m.replace(/\[\s?\]/, '[x]') : m.replace(/\[[xXvV]\]/, '[ ]'));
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
function chipsFor(text, base) {
  const out = [];
  text.split('\n').forEach(line => {
    const td = MK.TODO_RE.test(line);
    const p = MK.parse(line, base || now());
    if (td) { out.push(`<span class="chip todo">${L('할 일', 'To-do')}${p ? ' · ' + esc(L(fmtDay(p.date) + '까지', 'due ' + fmtDay(p.date))) : ''}</span>`); return; }
    if (!p) return;
    const lab = p.end ? `${shortD(p.date)} ~ ${shortD(p.end)} (${dayN(spanDays(p.date, p.end))})` : `${fmtDay(p.date)} ${tLabel(p.time)}${p.repeat ? ' · ' + rep(p.repeat) : ''}`;
    out.push(p.amb ? `<span class="chip amb">${L('확인 필요', 'Please check')} · ${esc(lab)}</span>` : `<span class="chip ev">${p.kind === 'anniv' ? L('기념일', 'Anniversary') : L('일정', 'Event')} · ${esc(lab)}</span>`);
  });
  for (const t of MK.tags(text)) out.push(`<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`);
  for (const p of MK.people(text)) out.push(`<span class="chip per" data-per="${esc(p)}">@${esc(p)}</span>`);
  return out.join('');
}
function evRow(e, ds, opts = {}) {
  const f = fmtT(e.time), past = opts.past, sh = evShared(e);
  const meta = [];
  if (sh) { const nn = noteById(e.noteId); meta.push(`<span class="chip shc"><b class="ini">${esc(initialOf(nn.by))}</b>${L('공유', 'Shared')}</span>`); }
  if (opts.showDay) meta.push(`<span class="chip">${esc(fmtDay(ds))}</span>`);
  if (e.repeat && e.kind !== 'anniv') meta.push(`<span class="chip">${rep(e.repeat)}</span>`);
  if (e.kind === 'anniv') meta.push(`<span class="chip">${L('기념일', 'Anniversary')}</span>`);
  if (e.end && !e.repeat) { const tot = spanDays(e.date, e.end), nth = spanDays(e.date, ds); meta.unshift(`<span class="chip ev">${shortD(e.date)} ~ ${shortD(e.end)} · ${L(`${nth}/${tot}일째`, `Day ${nth}/${tot}`)}</span>`); }
  e.tags.forEach(t => meta.push(`<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`));
  e.people.forEach(p => meta.push(`<span class="chip per" data-per="${esc(p)}">@${esc(p)}</span>`));
  const log = e.logs[ds] ? `<div class="log"><b>${L('기록', 'Log')}</b>${esc(e.logs[ds])}</div>` : '';
  return `<div class="evr ${e.kind === 'anniv' ? 'anniv' : ''} ${sh ? 'sh' : ''} ${past ? 'past' : ''}" role="button" tabindex="0" data-note="${e.noteId}">
    <div class="t">${f ? `<small>${f.ap}</small><b>${f.hm}</b>` : `<b class="all">${L('종일', 'All day')}</b>`}${e.endTime && !e.end ? `<small>~ ${esc(fmtT(e.endTime).hm)}</small>` : ''}</div>
    <div class="b"><div class="ttl">${esc(evTitle(e.title))}</div>${meta.length ? `<div class="chips">${meta.join('')}</div>` : ''}${log}</div></div>`;
}
function noteRow(n) {
  const NL = n.text.split('\n'), wr = noteRepeats(n).length > 0, h = stripTail(NL[0].replace(MK.TODO_RE, ''), wr) || NL[0].replace(MK.TODO_RE, '') || L('빈 메모', 'Empty note');
  const isDone = l => { const m = l.match(MK.TODO_RE); return !!(m && m[1] && m[1].trim()); };
  const rest = NL.slice(1).map(l => { const m = l.match(MK.TODO_RE); return m ? `<span class="${isDone(l) ? 'dn' : ''}">${m[1] && m[1].trim() ? '☑' : '☐'} ${esc(stripTail(l.replace(MK.TODO_RE, ''), wr))}</span>` : esc(stripTail(l, wr)); }).join(' ');
  const d = new Date(n.u), sameDay = MK.ymd(d) === MK.ymd(now());
  const when = sameDay ? (LANG === 'ko' ? `${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}` : tLabel(`${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}`)) : `${d.getMonth() + 1}/${d.getDate()}`;
  const nevs = evLive().filter(e => e.noteId === n.id), nev = nevs.length;
  const dot = nev ? `<i class="ndot ${isShared(n) ? 'shd' : nevs.every(e => e.kind === 'anniv') ? 'a' : ''}" role="img" aria-label="${L('일정 있음', 'Has events')}"></i>` : '';
  const shc = isShared(n) ? `<span class="chip shc"><b class="ini">${esc(initialOf(n.by))}</b>${L('공유', 'Shared')}</span>` : '';
  return `<button class="note" data-note="${n.id}"><div class="h"><span class="nt${isDone(NL[0]) ? ' dn' : ''}">${dot}${esc(h)}</span><small>${when}</small></div>
    ${NL.slice(1).join('').trim() ? `<div class="s">${rest}</div>` : ''}<div class="chips">${shc}${repChips(n)}${MK.tags(n.text).map(t => `<span class="chip tag">#${esc(t)}</span>`).join('')}${MK.people(n.text).map(t => `<span class="chip per">@${esc(t)}</span>`).join('')}</div></button>`;
}
function todoRow(t) {
  const over = t.due && !t.done && t.due < MK.ymd(todayD());
  if (t.done && pend.has(t.n.id + ':' + t.i)) return `<div class="todo pend"><button class="cb on" data-tg="${t.n.id}:${t.i}" aria-label="${L('체크 취소', 'Uncheck')}"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span><button class="btn sm okb" data-ok="${t.n.id}:${t.i}">${L('확인', 'Done')}</button></div>`;
  return `<div class="todo"><button class="cb ${t.done ? 'on' : ''}" data-tg="${t.n.id}:${t.i}" aria-label="${L('완료 표시', 'Mark done')}"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span>${t.due ? `<span class="due ${over ? 'over' : ''}">${over ? L('지남 · ', 'Overdue · ') : ''}${esc(fmtDay(t.due))}</span>` : ''}</div>`;
}

/* ---------- views ---------- */
function vToday() {
  const t = todayD(), ts = MK.ymd(t), hm = nowHM();
  const todayEv = occOn(t);
  const ann = annivSoon();
  const tds = todos().filter(x => !x.done || pend.has(x.n.id + ':' + x.i)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  let up = '';
  for (let i = 1; i <= 7; i++) {
    const d = MK.addDays(t, i), evs = occOn(d).filter(e => !(e.repeat === 'daily'));
    if (evs.length) up += `<div class="daylab">${esc(fmtDay(MK.ymd(d)))}${i <= 2 ? `<span>${d.getMonth() + 1}/${d.getDate()} ${WDS()[d.getDay()]}</span>` : ''}</div><div class="list">${evs.map(e => evRow(e, MK.ymd(d))).join('')}</div>`;
  }
  const recent = live().sort((a, b) => b.u - a.u).slice(0, 3);
  return `<h1 class="stk">${(d => esc(`${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}, ${d.toLocaleDateString('en-US', { weekday: 'long' })}`))(MK.fromYmd(ts))}</h1>
  ${S.sample ? `<div class="sample">${L('예시 메모가 들어 있어요.', 'Sample notes are included.')} <button data-act="clearSample">${L('예시 지우기', 'Clear samples')}</button></div>` : ''}
  <div class="composer"><textarea id="cmp" rows="3" placeholder="${L('생각나는 대로 콕!  예) 금요일 7시 교회 모임 #교회 @민수', 'Jot it down!  e.g. Friday 7pm church meetup #church @sam')}"></textarea>
    <div class="chips" id="cmpChips"></div>
    <div class="row">${spaceId ? `<button class="share-tg" data-act="cmpShare" aria-pressed="${cmpShare}"><i></i>${L('공유', 'Share')}</button>` : `<span class="muted kbhint">${L('⌘/Ctrl + Enter로 저장', '⌘/Ctrl + Enter to save')}</span>`}<button class="btn" data-act="saveCmp">${L('콕 저장', 'Save')}</button></div></div>
  ${ann.length ? `<h2><b>${L('다가오는 기념일', 'Upcoming anniversaries')}</b></h2><div class="dday">${ann.map(x => `<button data-note="${x.e.noteId}"><b>${x.n === 0 ? 'D-DAY' : 'D-' + x.n}</b><span>${esc(x.e.title)}</span></button>`).join('')}</div>` : ''}
  ${holPills(ts) ? `<div class="hols" style="margin-top:14px">${holPills(ts)}</div>` : ''}
  <h2><b>${L('오늘 일정', 'Today')}</b><span>${cnt(todayEv.length)}</span></h2>
  ${todayEv.length ? `<div class="list">${todayEv.map(e => evRow(e, ts, { past: e.time && e.time < hm })).join('')}</div>` : `<div class="empty">${L('오늘은 일정이 없어요. 위에 "내일 3시 치과"처럼 적어 보세요.', 'Nothing scheduled today. Try typing "tomorrow 3pm dentist" above.')}</div>`}
  <h2><b>${L('할 일', 'To-do')}</b><span>${cnt(tds.filter(x => !x.done).length)}</span></h2>
  ${tds.length ? `<div class="list">${tds.slice(0, 8).map(todoRow).join('')}</div>` : `<div class="empty">${L('메모에 <code>[ ] 우유 사기</code>처럼 적으면 여기 모여요.', 'Write <code>[ ] buy milk</code> in a note and it shows up here.')}</div>`}
  <h2><b>${L('다가오는 한 주 일정', 'Next 7 days')}</b></h2>${up || `<div class="empty">${L('앞으로 일주일 동안 일정이 없어요.', 'Nothing scheduled for the next week.')}</div>`}
  <h2><b>${L('최근 메모', 'Recent notes')}</b><button class="link" data-tab="notes">${L('전체 보기', 'See all')}</button></h2><div class="list">${recent.map(noteRow).join('') || `<div class="empty">${L('아직 메모가 없어요.', 'No notes yet.')}</div>`}</div>`;
}
function noteKinds(n) {
  const k = new Set(), evs = evLive().filter(e => e.noteId === n.id);
  if (evs.some(e => e.kind !== 'anniv')) k.add('event');
  if (evs.some(e => e.kind === 'anniv')) k.add('anniv');
  if (n.text.split('\n').some(l => /^\s*(?:[-*]\s*)?\[[ xXvV]?\]/.test(l))) k.add('todo');
  if (!k.size) k.add('plain');
  return k;
}
function vNotes() {
  const q = query.trim().toLowerCase();
  const base = live().filter(n => !q || n.text.toLowerCase().includes(q)).sort((a, b) => b.u - a.u);
  const kinds = new Map(base.map(n => [n.id, noteKinds(n)]));
  const FT = [['all', L('전체', 'All')], ['event', L('일정', 'Events')], ['todo', L('할 일', 'To-dos')], ['anniv', L('기념일', 'Anniversaries')], ['plain', L('메모', 'Notes')]];
  const cnt = k => k === 'all' ? base.length : base.filter(n => kinds.get(n.id).has(k)).length;
  if (nFilter !== 'all' && !cnt(nFilter)) nFilter = 'all';
  const ns = nFilter === 'all' ? base : base.filter(n => kinds.get(n.id).has(nFilter));
  return `<h1>${L('메모', 'Notes')}</h1><input class="search" id="q" type="search" placeholder="${L('검색  (#태그, @사람도 돼요)', 'Search  (#tags and @people work too)')}" value="${esc(query)}">
  <div class="kfilter" role="group" aria-label="${L('종류별 보기', 'Filter by type')}">${FT.filter(([k]) => k === 'all' || cnt(k)).map(([k, l]) => `<button data-nf="${k}" aria-pressed="${nFilter === k}">${l} <b>${cnt(k)}</b></button>`).join('')}</div>
  <p class="muted">${L(ns.length + '개의 메모', ns.length + (ns.length === 1 ? ' note' : ' notes'))}</p><div class="list">${ns.map(noteRow).join('') || `<div class="empty">${L('찾는 메모가 없어요.', 'No matching notes.')}</div>`}</div>`;
}
function vCal() {
  const t = todayD(); if (!calM) calM = new Date(t.getFullYear(), t.getMonth(), 1); if (!calSel) calSel = MK.ymd(t);
  const start = MK.addDays(calM, -calM.getDay());
  let cells = WDS().map(w => `<div class="wd">${w}</div>`).join('');
  const cnt = MK.addDays(start, 35).getMonth() === calM.getMonth() ? 42 : 35;
  for (let i = 0; i < cnt; i++) {
    const d = MK.addDays(start, i), ds = MK.ymd(d), evs = occOn(d);
    const hd = hols(ds);
    const isR = e => e.end && !e.repeat && e.end !== e.date, rg = evs.filter(isR), pts = evs.filter(e => !isR(e));
    const rs = rg.some(e => e.date === ds), re_ = rg.some(e => e.end === ds);
    const ln = rg.length ? `<span class="ln${rs && re_ ? ' cv' : rs ? ' s sv' : re_ ? ' e ev' : ''}${rg.every(evShared) ? ' shd' : ''}"></span>` : '';
    cells += `<button class="day ${d.getMonth() !== calM.getMonth() ? 'out' : ''} ${ds === MK.ymd(t) ? 'today' : ''} ${!calAll && ds === calSel ? 'sel' : ''} ${hd.some(h => h.off) ? 'hol' : ''}" data-day="${ds}" aria-label="${esc(fullDay(ds))}${hd.length ? ', ' + esc(hd.map(h => h.name).join(', ')) : ''}, ${L('일정 ' + evs.length + '개', evs.length + (evs.length === 1 ? ' event' : ' events'))}"><span>${d.getDate()}</span><div class="dots">${pts.slice(0, 3).map(e => `<i class="${evShared(e) ? 'shd' : e.kind === 'anniv' ? 'a' : ''}"></i>`).join('')}${pts.length > 3 ? '<b class="more">+</b>' : ''}</div>${ln}</button>`;
  }
  const sd = MK.fromYmd(calSel), evs = occOn(sd);
  let monthList = '', monthN = 0;
  if (calAll) {
    const ms = new Date(calM.getFullYear(), calM.getMonth(), 1), me2 = new Date(calM.getFullYear(), calM.getMonth() + 1, 0);
    for (let d = ms; d <= me2; d = MK.addDays(d, 1)) {
      const ds = MK.ymd(d), list = occOn(d).filter(e => e.repeat !== 'daily' && !(e.end && !e.repeat && ds !== MK.ymd(MK.fromYmd(e.date) > ms ? MK.fromYmd(e.date) : ms)));
      if (!list.length) continue; monthN += list.length;
      monthList += `<div class="daylab">${esc(fullDay(ds))}</div><div class="list">${list.map(e => evRow(e, ds)).join('')}</div>`;
    }
  }
  const made = live().filter(n => MK.ymd(new Date(n.c)) === calSel);
  return `<div class="cal-h"><button class="iconbtn" data-cal="-1" aria-label="${L('이전 달', 'Previous month')}"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>
    <button class="mt" data-cal="all" aria-pressed="${calAll}" aria-label="${L('이달 일정 전체 보기', 'Show all events this month')}"><b>${LANG === 'ko' ? `${calM.getFullYear()}년 ${calM.getMonth() + 1}월` : calM.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b></button>
    <button class="iconbtn" data-cal="1" aria-label="${L('다음 달', 'Next month')}"><svg class="i" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button></div>
  <div class="grid">${cells}</div>
  <h2><b>${calAll ? (LANG === 'ko' ? `${calM.getMonth() + 1}월 일정` : calM.toLocaleDateString('en-US', { month: 'long' }) + ' events') : esc(fullDay(calSel))}</b><button class="todaybtn${!calAll && calSel === MK.ymd(todayD()) ? ' dim' : ''}" data-cal="0" aria-label="${L('오늘로', 'Go to today')}"><svg viewBox="0 0 28 28" aria-hidden="true"><rect x="3" y="5" width="22" height="20" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 11h22" stroke="currentColor" stroke-width="2"/><path d="M9 3v4M19 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><text x="14" y="21.2" text-anchor="middle" font-size="10.5" font-weight="800" fill="currentColor" font-family="system-ui,sans-serif">${todayD().getDate()}</text></svg></button></h2>
  ${!calAll && holPills(calSel) ? `<div class="hols">${holPills(calSel)}</div>` : ''}
  ${calAll ? (monthN ? monthList : `<div class="empty">${L('이달에는 일정이 없어요.', 'No events this month.')}</div>`) : evs.length ? `<div class="list">${evs.map(e => evRow(e, calSel)).join('')}</div>` : `<div class="empty">${L('이날은 일정이 없어요.', 'No events this day.')}</div>`}
  ${!calAll ? `<button class="btn line addday" data-act="addDay">+ ${L('이 날 추가', 'Add on this day')}</button>` : ''}
  ${!calAll && made.length ? `<h2><b style="font-weight:400">${(d => LANG === 'ko' ? `${d.getMonth() + 1}월 ${d.getDate()}일에 쓴 메모` : `Notes from ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)(MK.fromYmd(calSel))}</b></h2><div class="list">${made.map(noteRow).join('')}</div>` : ''}`;
}
function vCol() {
  const tags = allTags(), ppl = allPeople(), t = todayD();
  const pRow = ([p, c]) => {
    const evs = evLive().filter(e => e.people.includes(p)).map(e => ({ e, d: nextOcc(e, t, 120) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    const nx = evs[0], ann = evs.find(x => x.e.kind === 'anniv');
    const dd = ann ? Math.round((ann.d - t) / 864e5) : null;
    return `<button class="person" data-per="${esc(p)}"><span class="av">${esc([...p][0])}</span><span class="pn">@${esc(p)}<small>${nx ? L('다음: ', 'Next: ') + esc(fmtDay(MK.ymd(nx.d))) + ' ' + esc(evTitle(nx.e.title)) : L('메모 ' + c + '개', c + (c === 1 ? ' note' : ' notes'))}</small></span>${dd !== null && dd <= 60 ? `<span class="pd">${dd === 0 ? 'D-DAY' : 'D-' + dd}</span>` : ''}</button>`;
  };
  return `<h1>${L('모음', 'Browse')}</h1><h2><b>${L('태그', 'Tags')}</b><span>${cnt(tags.length)}</span></h2>
  ${tags.length ? `<div class="tagcloud">${tags.map(([g, c]) => `<button data-tag="${esc(g)}">#${esc(g)}<small>${c}</small></button>`).join('')}</div>` : `<div class="empty">${L('메모에 #교회 처럼 쓰면 태그가 생겨요.', 'Write #church in a note to create a tag.')}</div>`}
  <h2><b>${L('사람', 'People')}</b><span>${L(ppl.length + '명', String(ppl.length))}</span></h2>
  ${ppl.length ? `<div class="list">${ppl.map(pRow).join('')}</div>` : `<div class="empty">${L('메모에 @민수 처럼 쓰면 사람 페이지가 생겨요.', 'Write @sam in a note to create a person page.')}</div>`}`;
}

/* ---------- sheets ---------- */
function openSheet(ctx) { sheetCtx = ctx; $('#sheet').hidden = false; renderSheet(); $('#sheet').scrollTop = 0; }
function closeSheet() { sheetCtx = null; $('#sheet').hidden = true; render(); }
function renderSheet() {
  if (!sheetCtx) return;
  const c = sheetCtx;
  $('#sheetIn').innerHTML = c.type === 'note' ? shNote(c) : c.type === 'col' ? shCol(c) : shSettings();
  if (c.type === 'note' && c.edit) { const ta = $('#ed'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}
const backLabel = () => ({ today: L('오늘', 'Today'), notes: L('메모', 'Notes'), cal: L('달력', 'Calendar'), col: L('모음', 'Browse') }[tab] || L('뒤로', 'Back'));
const backBtn = () => `<button class="backb" data-act="close" aria-label="${L(backLabel() + '(으)로 돌아가기', 'Back to ' + backLabel())}"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>${backLabel()}</span></button>`;
const REP_W = '(?:매일|매주|매달|매월|매년|격주|격월|분기\\s*마다|반\\s*년\\s*마다|\\d{1,2}\\s*(?:주일|일|주|개월|달|년)\\s*마다|every\\s+(?:other\\s+)?(?:day|week|month|year)s?|every\\s+\\d{1,2}\\s+(?:day|week|month|year)s?|daily|weekly|monthly|yearly|quarterly)';
const tailRE = /(?:(?:^|\s+)[@#][\p{L}\p{N}_]+)+\s*$/u, tailRepRE = new RegExp('(?:(?:^|\\s+)(?:[@#][\\p{L}\\p{N}_]+|' + REP_W + '))+\\s*$', 'iu');
const noteRepeats = n => [...new Set(evLive().filter(e => e.noteId === n.id && e.repeat && e.kind !== 'anniv').map(e => e.repeat))];
const stripTail = (l, wr) => l.replace(wr ? tailRepRE : tailRE, '');
const repChips = n => noteRepeats(n).map(r => `<span class="chip">${esc(rep(r))}</span>`).join('');
function lineHTML(line, i, n) {
  const orig = line; line = stripTail(line, noteRepeats(n).length > 0); if (!line.trim() && orig.trim()) return '';
  const m = line.match(MK.TODO_RE);
  const p = m ? null : MK.parse(line, new Date(n.c));
  let h = esc(m ? line.replace(MK.TODO_RE, '') : line);
  if (p) for (const s of [...new Set(p.spans)].sort((a, b) => b.length - a.length)) if (s) h = h.split(esc(s)).join(`\u0001${esc(s)}\u0002`);
  h = h.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
  h = h.replace(/#([\p{L}\p{N}_]+)/gu, '<a data-tag="$1">#$1</a>').replace(/@([\p{L}\p{N}_]+)/gu, '<a data-per="$1">@$1</a>');
  if (m) { const done = !!(m[1] && m[1].trim()); return `<div class="nl td ${done ? 'done' : ''}"><button class="cb ${done ? 'on' : ''}" data-tg="${n.id}:${i}" aria-label="${L('완료 표시', 'Mark done')}"></button><span class="tx">${h}</span></div>`; }
  return `<div class="nl">${h || ' '}</div>`;
}
function shNote(c) {
  const n = noteById(c.id); if (!n) return '';
  if (c.edit) return `<div class="sh-top">${backBtn()}<div class="sp"></div><button class="btn ghost sm" data-act="cancelEdit">${L('취소', 'Cancel')}</button><button class="btn sm" data-act="saveEdit">${L('저장', 'Save')}</button></div>
    <textarea class="editor" id="ed" aria-label="${L('메모 내용', 'Note text')}">${esc(n.text)}</textarea><div class="chips" id="edChips" style="margin-top:8px">${chipsFor(n.text, new Date(n.c))}</div>
    <p class="muted">${L('날짜를 고쳐 쓴 줄은 새 일정으로 다시 만들어져요.', 'Lines whose date you change become new events.')}</p>`;
  const evs = evLive().filter(e => e.noteId === n.id).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const sg = suggestions(n);
  const d = new Date(n.c), u = new Date(n.u);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div><button class="btn line sm" data-act="edit">${L('편집', 'Edit')}</button><button class="btn danger sm" data-act="trash">${L('삭제', 'Delete')}</button></div>
  <div class="nbody">${n.text.split('\n').map((l, i) => lineHTML(l, i, n)).join('')}</div>
  ${MK.tags(n.text).length + MK.people(n.text).length + noteRepeats(n).length ? `<div class="chips" style="margin:8px 0">${repChips(n)}${MK.tags(n.text).map(t => `<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join('')}${MK.people(n.text).map(t => `<span class="chip per" data-per="${esc(t)}">@${esc(t)}</span>`).join('')}</div>` : ''}
  <p class="muted">${isShared(n) && n.by ? esc(nameOf(n.by)) + ' · ' : ''}${LANG === 'ko' ? `${d.getMonth() + 1}/${d.getDate()} ${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}에 씀${n.u - n.c > 60000 ? ` · ${u.getMonth() + 1}/${u.getDate()} 수정` : ''}` : `Written ${d.getMonth() + 1}/${d.getDate()} ${tLabel(MK.pad(d.getHours()) + ':' + MK.pad(d.getMinutes()))}${n.u - n.c > 60000 ? ` · Edited ${u.getMonth() + 1}/${u.getDate()}` : ''}`}</p>
  ${spaceId ? (n.by && user && n.by !== user.uid ? `<div class="sharebox on"><div><b>${L('공유된 메모', 'Shared note')}</b><span>${L(esc(nameOf(n.by)) + '님이 공유한 메모예요. 같이 고칠 수 있어요.', 'Shared by ' + esc(nameOf(n.by)) + '. You can edit it together.')}</span></div></div>`
    : `<div class="sharebox ${isShared(n) ? 'on' : ''}"><div><b>${isShared(n) ? L('공유 중', 'Shared') : L('나만 보는 메모', 'Private note')}</b><span>${hasShTag(n.text) ? L('#우리, #함께, #공유 태그가 있어서 공유돼요.', 'Shared because of a #share, #shared or #together tag.') : isShared(n) ? L((space ? esc(space.name) : '일정 공유') + ' 사람들이 함께 봐요.', 'Visible to everyone in ' + (space ? esc(space.name) : 'the shared space') + '.') : L('켜면 가족 공간 사람들도 보고 고칠 수 있어요.', 'Turn on to let people in your shared space view and edit it.')}</span></div><button class="share-tg" data-act="noteShare" aria-pressed="${isShared(n)}"><i></i>${L('함께', 'Share')}</button></div>`) : ''}
  ${sg.map(s => `<div class="box"><div class="tt">${L('애매한 날짜가 있어요', 'Unclear date')}</div><div class="muted" style="margin-bottom:8px">${L(`“${esc(s.line.trim())}” → ${esc(fmtDay(s.p.date))} ${esc(tLabel(s.p.time))}로 넣을까요? 넣은 뒤에 날짜를 고칠 수 있어요.`, `Add “${esc(s.line.trim())}” as ${esc(fmtDay(s.p.date))} ${esc(tLabel(s.p.time))}? You can change the date afterwards.`)}</div>
    <div class="btns"><button class="btn sm" data-acc="${s.key}">${L('일정으로 추가', 'Add as event')}</button><button class="btn sm ghost" data-ign="${s.key}">${L('무시', 'Ignore')}</button></div></div>`).join('')}
  ${evs.length ? `<div class="edh">${L('이 메모에서 만든 일정 · ' + evs.length + '개', 'Events from this note · ' + evs.length)}</div>` : ''}
  ${evs.map(e => `<div class="edc${e.time || e.endTime ? '' : ' ad'}"><div class="edt">${esc(evTitle(e.title))}</div>
    <div class="edr"><label>${L('종일', 'All day')}</label><button class="sw" data-act="allday" data-id="${e.id}" aria-pressed="${!(e.time || e.endTime)}" aria-label="${L('종일', 'All day')}"></button></div>
    <div class="edr"><label>${L('시작', 'Start')}</label><input type="date" value="${e.date}" data-ef="${e.id}|date" aria-label="${L('시작 날짜', 'Start date')}"><input type="time" value="${e.time || ''}" data-ef="${e.id}|time" aria-label="${L('시작 시간', 'Start time')}"></div>
    <div class="edr"><label>${L('끝', 'End')}</label><input type="date" value="${e.end || ''}" data-ef="${e.id}|end" aria-label="${L('끝나는 날', 'End date')}"><input type="time" value="${e.endTime || ''}" data-ef="${e.id}|endTime" aria-label="${L('끝나는 시간', 'End time')}"></div>
    <div class="edr"><label>${L('반복', 'Repeat')}</label><div class="reps">${[['', L('안 함', 'None')], ['daily', rep('daily')], ['weekly', rep('weekly')], ['biweekly', rep('biweekly')], ['monthly', rep('monthly')], ['yearly', rep('yearly')]].map(([v, l]) => `<button data-act="rep" data-id="${e.id}" data-v="${v}" aria-pressed="${(e.repeat || '') === v}">${l}</button>`).join('')}<button data-act="repCustom" data-id="${e.id}" aria-pressed="${!!repParts(e.repeat) || repCustom === e.id}">${repParts(e.repeat) ? rep(e.repeat) : L('직접 입력', 'Custom')}</button></div></div>
    ${repCustom === e.id ? (c => `<div class="edr"><label></label><div class="repc"><input id="repN" type="number" inputmode="numeric" min="1" max="99" value="${c ? c.n : 3}" aria-label="${L('간격', 'Interval')}"><select id="repU" aria-label="${L('단위', 'Unit')}">${['d', 'w', 'm', 'y'].map(u => `<option value="${u}" ${(c ? c.u : 'm') === u ? 'selected' : ''}>${L(UNIT[u][0], UNIT[u][1] + 's')}</option>`).join('')}</select><span class="muted">${L('마다', 'each')}</span><button class="btn sm" data-act="repApply" data-id="${e.id}">${L('적용', 'Apply')}</button></div></div>`)(repParts(e.repeat)) : ''}
    <div class="edb"><button class="btn sm line" data-ics="${e.id}">${L('내 캘린더에 넣기', 'Add to my calendar')}</button><button class="btn sm ghost" data-unev="${e.id}">${L('일정에서 빼기', 'Remove event')}</button></div>
    ${Object.entries(e.logs).sort().map(([ds, t]) => `<div class="log"><b>${esc(fmtDay(ds))}</b>${esc(t)}</div>`).join('')}</div>`).join('')}`;
}
function shCol(c) {
  const isT = c.kind === 'tag', key = c.key, t = todayD();
  const evs = evLive().filter(e => (isT ? e.tags : e.people).includes(key));
  const occ = [];
  for (let i = 0; i < 60 && occ.length < 12; i++) { const d = MK.addDays(t, i); for (const e of evs) if (MK.occurs(e, d)) occ.push({ e, ds: MK.ymd(d) }); }
  const logs = evs.flatMap(e => Object.entries(e.logs).map(([ds, tx]) => ({ e, ds, tx }))).sort((a, b) => b.ds.localeCompare(a.ds));
  const re = new RegExp((isT ? '#' : '@') + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}_])', 'u');
  const ns = live().filter(n => re.test(n.text)).sort((a, b) => b.u - a.u);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div></div>
  <h1>${isT ? '#' : '@'}${esc(key)}</h1>
  <h2><b>${L('다가오는 일정', 'Upcoming')}</b><span>${L('60일', '60 days')}</span></h2>${occ.length ? `<div class="list">${occ.map(o => evRow(o.e, o.ds, { showDay: true })).join('')}</div>` : `<div class="empty">${L('다가오는 일정이 없어요.', 'Nothing upcoming.')}</div>`}
  ${logs.length ? `<h2><b>${L('지난 기록', 'Past logs')}</b></h2>${logs.map(l => `<div class="log"><b>${esc(fmtDay(l.ds))} · ${esc(evTitle(l.e.title))}</b>${esc(l.tx)}</div>`).join('')}` : ''}
  <h2><b>${L('메모', 'Notes')}</b><span>${cnt(ns.length)}</span></h2><div class="list">${ns.map(noteRow).join('')}</div>`;
}
function shSpace() {
  const tg = L('#우리, #함께, #공유', '#share, #shared, #together');
  if (!spaceId) return `<div class="set"><h3>${L('일정 공유', 'Shared space')}</h3><p>${L('일정 공유를 만들고 초대하면, "공유"를 켠 메모나 "#우리" "#함께" "#공유"를 붙인 메모를 서로 보고 고칠 수 있어요. 최대 6명.', 'Create a shared space and invite people. Notes with sharing switched on, or tagged #share, #shared or #together, can be viewed and edited by everyone in it. Up to 6 people.')}</p>
    <div class="btns"><input class="search" id="spName" value="${L('우리 가족', 'Our Family')}" aria-label="${L('공간 이름', 'Space name')}" style="margin:0;flex:1;min-width:140px"><button class="btn sm" data-act="spCreate">${L('일정 공유 만들기', 'Create shared space')}</button></div></div>`;
  const mem = space ? space.members.map(id => `<span class="mem"><b class="ini big">${esc(initialOf(id))}</b>${esc(nameOf(id))}${id === user.uid ? L(' (나)', ' (me)') : ''}</span>`).join('') : `<span class="muted">${L('불러오는 중…', 'Loading…')}</span>`;
  const full = space && space.members.length >= 6;
  return `<div class="set"><h3>${L('일정 공유', 'Shared space')} · ${esc(space ? space.name : '')}</h3><p>${L('"공유"를 켠 메모와 ' + tg + ' 메모가 여기 사람들과 공유돼요. 달력에서는 파란색이에요.', 'Notes with sharing on and notes tagged ' + tg + ' are shared with everyone here. They show in blue on the calendar.')}</p>
    <div class="mems">${mem}</div>
    <div class="btns" style="margin-top:10px">${full ? `<span class="muted">${L('6명이 모두 찼어요.', 'The space is full (6 people).')}</span>` : `<button class="btn sm kakao" data-act="spInvite">${L('카톡으로 초대', 'Send invite')}</button><button class="btn line sm" data-act="spInviteLink">${L('초대 링크 복사', 'Copy invite link')}</button>`}<button class="btn sm danger" data-act="spLeave">${L('공유 취소', 'Stop sharing')}</button></div></div>`;
}
function shSettings() {
  const sk = S.skin || 'auto';
  const skins = [['auto', L('자동', 'Auto'), 'linear-gradient(90deg,#fff 50%,#111 50%)'], ['light', L('기본', 'Light'), '#fff'], ['dark', L('다크', 'Dark'), '#16171a'], ['paper', L('종이', 'Paper'), '#f7f2e6'], ['mint', L('민트', 'Mint'), '#dcf3e8']];
  const tr = S.notes.filter(n => n.del).sort((a, b) => b.del - a.del);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div></div><h1>${L('설정', 'Settings')}</h1>
  <!-- 응원하기(Buy Me a Coffee): 링크 준비되면 다시 켜기
  <div class="set"><h3>메모콕 응원하기</h3><p>메모콕은 광고 없이 무료예요. 마음에 드시면 커피 한 잔으로 응원해 주세요. (출시 때 실제 링크로 연결돼요.)</p><a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="https://www.buymeacoffee.com" target="_blank" rel="noopener">Buy Me a Coffee</a></div>
  -->
  <div class="set"><h3>${L('메모콕 공유하기', 'Share MemoKok')}</h3><p>${L('가족이나 친구에게 메모콕을 알려 주세요.', 'Tell your family and friends about MemoKok.')}</p>
    <div class="btns"><button class="btn sm kakao" data-act="kakao">${L('카카오톡으로 보내기', 'Share the app')}</button><button class="btn line sm" data-act="qr">${L('QR 코드 보기', 'Show QR code')}</button><button class="btn line sm" data-act="copyLink">${L('링크 복사', 'Copy link')}</button></div></div>
  ${user ? shSpace() : ''}
  <div class="set"><h3>${L('공휴일 표시', 'Holidays')}</h3><p>${L('달력에 공휴일과 기념일을 보여 줘요. 쉬는 날은 빨간 숫자로 나와요.', 'Show holidays and special days on the calendar. Days off are shown in red.')}</p><div class="segs">${[['off', L('끔', 'Off')], ['us', L('🇺🇸 미국', '🇺🇸 US')], ['kr', L('🇰🇷 한국', '🇰🇷 Korea')], ['both', L('미국+한국', 'US + Korea')]].map(([v, l]) => `<button data-hol="${v}" aria-pressed="${holMode() === v}">${l}</button>`).join('')}</div></div>
  <div class="set"><h3>${L('화면 테마', 'Theme')}</h3><p>${L('자동은 기기 설정을 따라가요.', 'Auto follows your device setting.')}</p><div class="skins">${skins.map(([v, l, bg]) => `<button data-skin="${v}" aria-pressed="${sk === v}"><i style="background:${bg}"></i>${l}</button>`).join('')}</div></div>
  <div class="set help"><h3>${L('쓰는 법', 'How to use')}</h3>${LANG === 'ko' ? `<ul>
    <li><code>내일 오후 3시 치과</code>, <code>담주 화욜 세시 반</code>, <code>Tuesday 6pm gym</code> → 일정</li>
    <li><code>매주 수요일 7시</code>, <code>매달 1일</code>, <code>3개월마다 에어필터 12/20</code> → 반복 일정</li>
    <li><code>@엄마 생신 3/15</code> → 매년 기념일, 2주 전부터 D-day</li>
    <li><code>3시쯤?</code>, <code>토요일이나 일요일</code> → 애매하면 물어봐요</li>
    <li><code>[ ] 우유 사기</code> → 할 일, <code>#교회</code> → 태그, <code>@민수</code> → 사람</li></ul>` : `<ul>
    <li><code>tomorrow 3pm dentist</code>, <code>Tuesday 6pm gym</code>, <code>내일 오후 3시 치과</code> → event</li>
    <li><code>every Monday 7pm</code>, <code>every 3 months filter Dec 20</code>, <code>매주 수요일 7시</code> → repeating event</li>
    <li><code>Jan 23 - 30 cruise</code> → multi-day event</li>
    <li><code>@Mom birthday 3/15</code> → yearly anniversary with a D-day countdown</li>
    <li><code>around 3pm?</code>, <code>Saturday or Sunday</code> → asks you to confirm when unsure</li>
    <li><code>[ ] buy milk</code> → to-do, <code>#church</code> → tag, <code>@sam</code> → person</li></ul>`}</div>
  <div class="set"><h3>${L('내 데이터', 'My data')}</h3><p>${L('언제든 전부 들고 나갈 수 있어요.', 'You can take everything with you at any time.')}</p>
    <div class="btns"><button class="btn line sm" data-act="expMd">${L('메모 내보내기 (텍스트)', 'Export notes (text)')}</button><button class="btn line sm" data-act="expIcs">${L('일정 내보내기 (.ics)', 'Export events (.ics)')}</button></div></div>
  <div class="set"><h3>${L('휴지통', 'Trash')}</h3><p>${L('지운 메모는 30일 뒤에 완전히 사라져요.', 'Deleted notes are removed for good after 30 days.')}</p>
    ${tr.length ? `<div class="list">${tr.map(n => `<div class="todo"><span class="tx">${esc(n.text.split('\n')[0] || L('빈 메모', 'Empty note'))}<br><span class="muted">${L(Math.max(0, 30 - Math.floor((Date.now() - n.del) / 864e5)) + '일 남음', Math.max(0, 30 - Math.floor((Date.now() - n.del) / 864e5)) + ' days left')}</span></span><button class="btn sm ghost" data-restore="${n.id}">${L('복원', 'Restore')}</button><button class="btn sm danger" data-purge="${n.id}">${L('영구 삭제', 'Delete forever')}</button></div>`).join('')}</div>` : `<div class="empty">${L('휴지통이 비어 있어요.', 'Trash is empty.')}</div>`}</div>
  <div class="set"><h3>${L('초기화', 'Reset')}</h3><p>${L('이 기기에 저장된 내용을 지워요.', 'Erase everything stored on this device.')}</p><div class="btns"><button class="btn sm danger" data-act="wipe">${L('모두 지우기', 'Erase all')}</button>${user ? `<button class="btn sm danger" data-act="delAcct">${L('계정 삭제', 'Delete account')}</button>` : ''}</div></div>
  ${user ? `<div class="set"><button class="btn line sm" data-act="logout">${L('로그아웃', 'Log out')}</button></div>` : ''}
  <p class="muted">MemoKok v${APP_VERSION} · ${L('날짜 인식은 기기 안에서만 처리돼요.', 'Dates are recognized on your device only.')}</p>`;
}

/* ---------- export ---------- */
function icsOf(evs) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MemoKok//KO', 'CALSCALE:GREGORIAN'];
  const st = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const fr = { daily: 'FREQ=DAILY', weekly: 'FREQ=WEEKLY', biweekly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' };
  for (const e of evs) {
    const d = e.date.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${e.id}@memokok`, `DTSTAMP:${st}`, `SUMMARY:${e.title.replace(/[\\;,]/g, m => '\\' + m)}`);
    const multi = e.end && !e.repeat, ed = (multi ? e.end : e.date).replace(/-/g, ''), hm = t => t.replace(':', '') + '00';
    if (e.time || e.endTime) {
      const st = e.time || '00:00'; let et = e.endTime;
      if (!et) { if (multi) et = '23:59'; else { const [h, m] = st.split(':').map(Number), eh = Math.min(23, h + 1); et = `${MK.pad(eh)}:${MK.pad(eh === h ? 59 : m)}`; } }
      L.push(`DTSTART:${d}T${hm(st)}`, `DTEND:${ed}T${hm(et)}`);
      if (e.time) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e.title.replace(/[\\;,]/g, m => '\\' + m), 'TRIGGER:-PT10M', 'END:VALARM');
    }
    else if (multi) L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${MK.ymd(MK.addDays(MK.fromYmd(e.end), 1)).replace(/-/g, '')}`);
    else L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${MK.ymd(MK.addDays(MK.fromYmd(e.date), 1)).replace(/-/g, '')}`);
    if (e.repeat) { const c = repParts(e.repeat); L.push('RRULE:' + (c ? `FREQ=${{ d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' }[c.u]};INTERVAL=${c.n}` : fr[e.repeat])); }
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

/* ---------- family space ---------- */
function onSpaceDoc(sp) {
  if (!sp || !user || !sp.members.includes(user.uid)) { detachSpace(); toast(L('일정 공유에서 나왔어요.', 'You left the shared space.')); return; }
  space = sp; render();
}
function attachSpace(id) {
  spaceId = id;
  S.notes.forEach(n => { if (n.shareOn || hasShTag(n.text)) shareRule(n); });
  Cloud.subscribeSpace(id, onSpaceDoc, applyRemote);
  save(); render();
}
function detachSpace() {
  spaceId = null; space = null;
  const mine = n => !n.by || !user || n.by === user.uid;
  for (const n of S.notes.filter(n => n.shared && !mine(n))) dropEv(n.id);
  S.notes = S.notes.filter(n => !(n.shared && !mine(n)));
  S.notes.forEach(n => { n.shared = false; });
  saveLocal(); render();
}
async function leaveSpace() {
  const id = spaceId; if (!id) return;
  try { await Cloud.leaveSpace(id, user.uid); } catch (e) { toast(L('공유를 취소하지 못했어요. (', 'Could not stop sharing. (') + (e.code || e.message) + ')'); return; }
  detachSpace(); save(); toast(L('일정 공유를 취소했어요. 내가 쓴 메모는 나만 보는 메모로 남아요.', 'Sharing stopped. Your notes stay private.'));
}
async function makeInvite() {
  try { const code = await Cloud.createInvite(spaceId, space ? space.name : L('우리 가족', 'Our Family'), user.uid, me().name); return APP + '#join-' + code; }
  catch (e) { toast(L('초대 링크를 만들지 못했어요. (', 'Could not create the invite link. (') + (e.code || e.message) + ')', null, null, 8000); return null; }
}
let invUrl = '';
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
  if (ok) done(); else if (navigator.clipboard) navigator.clipboard.writeText(invUrl).then(done, fail); else fail();
}
function shareInvite(url) {
  const nm = space ? space.name : L('우리 가족', 'Our Family');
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
  const url = await makeInvite(); if (!url) return;
  invUrl = url; preloadKakao();
  $('#dlgIn').innerHTML = `<h3 style="margin:0 0 4px">${L('초대 링크', 'Invite link')}</h3><p class="muted" style="margin:0 0 10px">${L('아래 버튼으로 보내거나 링크를 복사해 붙여 넣으세요. 받은 사람이 링크를 열면 참여할 수 있어요.', 'Send it with a button below, or copy the link and paste it into a message. Whoever opens it can join.')}</p><input readonly id="invTx" class="search" value="${esc(url)}" style="margin:0 0 10px">
    <div class="btns"><button class="btn sm kakao" data-act="invKakao">${L('카톡으로 보내기', 'Send')}</button><button class="btn sm" data-act="invCopy">${L('링크 복사', 'Copy link')}</button><button class="btn sm ghost" data-act="dlgClose">${L('닫기', 'Close')}</button></div>`;
  $('#dlg').hidden = false;
}
async function checkInvite() {
  let code = null; try { code = localStorage.getItem('mk.join'); } catch (e) {}
  if (!code || !user) return;
  let inv = null; try { inv = await Cloud.readInvite(code); } catch (e) {}
  if (!inv) { try { localStorage.removeItem('mk.join'); } catch (e) {} toast(L('초대 링크가 올바르지 않거나 만료됐어요.', 'This invite link is invalid or has expired.')); return; }
  invite = { code, ...inv };
  const already = spaceId && spaceId === inv.spaceId;
  const nmE = esc(inv.spaceName);
  $('#dlgIn').innerHTML = already ? `<h3 style="margin:0 0 6px">${L(`이미 '${nmE}' 공간에 있어요`, `You're already in '${nmE}'`)}</h3><div class="btns"><button class="btn sm" data-act="joinNo">${L('확인', 'OK')}</button></div>`
    : spaceId ? `<h3 style="margin:0 0 6px">${L(`'${nmE}' 공간 초대`, `Invitation to '${nmE}'`)}</h3><p class="muted">${L('지금 다른 일정 공유에 들어가 있어요. 설정에서 지금 공유를 나간 뒤 초대 링크를 다시 열어 주세요.', 'You are already in another shared space. Leave it in Settings, then open the invite link again.')}</p><div class="btns"><button class="btn sm" data-act="joinNo">${L('확인', 'OK')}</button></div>`
    : `<h3 style="margin:0 0 6px">${L(`'${nmE}' 공간에 참여할까요?`, `Join '${nmE}'?`)}</h3><p class="muted">${L(`${esc(inv.inviter)}님이 초대했어요. 참여하면 "공유" 메모와 일정을 서로 보고 고칠 수 있어요. 내 다른 메모는 계속 나만 봐요.`, `${esc(inv.inviter)} invited you. If you join, you can view and edit shared notes and events together. Your other notes stay private.`)}</p>
      <div class="btns"><button class="btn sm" data-act="joinYes">${L('참여하기', 'Join')}</button><button class="btn sm ghost" data-act="joinNo">${L('다음에', 'Not now')}</button></div>`;
  $('#dlg').hidden = false;
}
async function joinSpace() {
  if (!invite) return;
  try { await Cloud.joinSpace(invite.spaceId, user.uid, me()); }
  catch (e) { toast(L('참여하지 못했어요. 공간이 가득 찼거나 초대가 만료됐을 수 있어요. (', 'Could not join. The space may be full or the invite expired. (') + (e.code || e.message) + ')', null, null, 9000); return; }
  try { localStorage.removeItem('mk.join'); } catch (e) {}
  $('#dlg').hidden = true; const nm = invite.spaceName; invite = null;
  attachSpace((await Cloud.getSpaceId(user.uid)));
  toast(L(`'${nm}' 공간에 참여했어요.`, `Joined '${nm}'.`));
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
  const ta = $('#cmp'); const text = ta.value.replace(/\s+$/, ''); if (!text.trim()) { ta.focus(); return; }
  const n = { id: uid(), text, c: Date.now(), u: Date.now(), del: null, ign: [], acc: [], by: user ? user.uid : null, shareOn: cmpShare };
  shareRule(n); cmpShare = false; S.notes.unshift(n); const r = syncNote(n); save(); ta.value = ''; render();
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
    '[ ] 세탁기 수리 업체 전화\n[ ] 금요일까지 세금 서류 제출 #지출\n[x] 현관 전구 교체',
    `${md(y)} 오전 10시 거래처 미팅 @박사장 #일\n견적서를 다시 보내 달라고 하심`,
    '매달 1일 렌트비 #지출',
    'Thursday 6pm gym #운동',
    '다음 주 화요일 3시쯤 @김집사 심방 #교회',
    `@엄마 생신 ${md(a)}\n선물은 스카프 생각 중 #가족`,
    '토요일 12시 @민수 점심\n이사 고민 중이라고 함. 동네 추천해 주기',
    '매주 수요일 저녁 7시 성경공부 #교회\n이번 주 범위는 요한복음 3장',
    '내일 오후 3시 치과 정기검진 #건강\n[ ] 보험카드 챙기기'
  ];
  S = { notes: [], ev: {}, skin: S ? S.skin : 'auto', sample: true, seeded: true };
  texts.forEach((tx, i) => { const n = { id: uid() + i, text: tx, c: base - (texts.length - i) * 3600e3, u: base - (texts.length - i) * 3600e3, del: null, ign: [], acc: [] }; S.notes.unshift(n); });
  S.notes.forEach(n => syncNote(n));
  save();
}
function applySkin() { const s = S.skin || 'auto'; if (s === 'auto') document.documentElement.removeAttribute('data-skin'); else document.documentElement.dataset.skin = s; }

/* ---------- render ---------- */
function vGate() {
  if (!booted && !authErr) return `<div class="gate-in"><img class="mark" src="icons/icon-192.png" alt="" width="72" height="72"><p class="muted">${L('불러오는 중…', 'Loading…')}</p></div>`;
  return `<div class="gate-in"><img class="mark" src="icons/icon-192.png" alt="" width="72" height="72"><h1>${L('메모콕', 'MemoKok')}</h1><p class="lead">${L('적기만 하면 일정이 되는 메모', 'Write it, and it’s scheduled')}</p>
    <p class="muted gtxt">${L('“금요일 7시 교회 모임”이라고 쓰면<br>달력에 콕, 일정이 잡혀요.<br>시간, 요일, 날짜를 자동으로 인식해요.<br>태그(#, @)를 사용하면 더 편해요.', 'Type “Friday 7pm church meetup” and<br>it lands on your calendar.<br>Times, weekdays and dates are recognized automatically.<br>Tags (#, @) make it even easier.')}</p>
    <div class="gate-btns"><button class="btn gbtn" data-act="login">${L('Google로 계속하기', 'Continue with Google')}</button>${Cloud.apple ? `<button class="btn gbtn dark" data-act="loginApple">${L('Apple로 계속하기', 'Continue with Apple')}</button>` : ''}</div>
    ${authErr ? `<p class="err">${esc(authErr)}</p>` : ''}</div>`;
}
function render() {
  const v = $('#view');
  const gate = Cloud.enabled && !user;
  document.body.classList.toggle('gate', gate);
  if (gate) { v.innerHTML = vGate(); return; }
  const keep = document.activeElement && document.activeElement.id === 'q';
  const draft = $('#cmp') ? $('#cmp').value : '';
  v.innerHTML = tab === 'today' ? vToday() : tab === 'notes' ? vNotes() : tab === 'cal' ? vCal() : vCol();
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  if ($('#cmp')) { $('#cmp').value = draft; $('#cmpChips').innerHTML = chipsFor(draft); }
  if (keep) { const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  if (sheetCtx) renderSheet();
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act],[data-tab],[data-note],[data-tag],[data-per],[data-tg],[data-ok],[data-day],[data-cal],[data-acc],[data-ign],[data-ics],[data-unev],[data-skin],[data-hol],[data-restore],[data-purge],[data-rsave],[data-rskip],[data-lang],[data-nf]');
  if (!el) { if (ev.target.id === 'dlg') $('#dlg').hidden = true; return; }
  const d = el.dataset;
  if (d.lang) { setLang(d.lang); return; }
  if (d.ok) { pend.delete(d.ok); render(); return; }
  if (d.tg) {
    const [id, i] = d.tg.split(':'), inToday = !!el.closest('.todo');
    toggleTodo(id, +i);
    if (inToday) { const n = noteById(id), m = n && n.text.split('\n')[+i].match(MK.TODO_RE); if (m && m[1] && m[1].trim()) pend.add(d.tg); else pend.delete(d.tg); render(); }
    return;
  }
  if (d.nf) { nFilter = d.nf; render(); return; }
  if (d.tab) { tab = d.tab; if (sheetCtx) { sheetCtx = null; $('#sheet').hidden = true; } render(); window.scrollTo(0, 0); return; }
  if (d.tag) { openSheet({ type: 'col', kind: 'tag', key: d.tag }); return; }
  if (d.per) { openSheet({ type: 'col', kind: 'per', key: d.per }); return; }
  if (d.note && !d.act) { openSheet({ type: 'note', id: d.note }); return; }
  if (d.day) { calAll = (calSel === d.day && !calAll); calSel = d.day; render(); return; }
  if (d.cal) { const t = todayD(); if (d.cal === 'all') calAll = true; else if (d.cal === '0') { calM = new Date(t.getFullYear(), t.getMonth(), 1); calSel = MK.ymd(t); calAll = false; } else moveMonth(+d.cal); render(); return; }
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
    case 'saveCmp': saveComposer(); break;
    case 'addDay': {
      const d = MK.fromYmd(calSel), y = d.getFullYear() !== todayD().getFullYear();
      const txt = LANG === 'ko' ? `${y ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) }) + ' ';
      tab = 'today'; render(); window.scrollTo(0, 0);
      const c = $('#cmp'); if (c) { c.value = txt; $('#cmpChips').innerHTML = chipsFor(txt); c.focus(); c.setSelectionRange(txt.length, txt.length); }
      break;
    }
    case 'settings': openSheet({ type: 'set' }); break;
    case 'close': closeSheet(); break;
    case 'edit': sheetCtx.edit = true; renderSheet(); break;
    case 'cancelEdit': sheetCtx.edit = false; renderSheet(); break;
    case 'saveEdit': {
      const tx = $('#ed').value.replace(/\s+$/, '');
      if (!tx.trim()) { toast(L('빈 메모는 저장할 수 없어요. 지우려면 삭제를 눌러 주세요.', 'An empty note can’t be saved. Tap Delete to remove it.')); return; }
      n.text = tx; n.u = Date.now(); shareRule(n); const r = syncNote(n); sheetCtx.edit = false; save(); render();
      toast(r.created.length ? L(`일정 ${r.created.length}개를 새로 만들었어요.`, `${r.created.length} new event${r.created.length > 1 ? 's' : ''} created.`) : L('저장했어요.', 'Saved.')); break;
    }
    case 'trash': { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = L('정말 삭제할까요?', 'Delete this note?'); setTimeout(() => { if (el.isConnected && el.dataset.sure) { delete el.dataset.sure; el.textContent = L('삭제', 'Delete'); } }, 4000); break; } const id = n.id; n.del = Date.now(); save(); closeSheet(); toast(L('휴지통으로 옮겼어요.', 'Moved to trash.'), L('되돌리기', 'Undo'), () => { noteById(id).del = null; save(); render(); }); break; }
    case 'clearSample': S = { notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }; save(); render(); toast(L('예시를 지웠어요. 이제 직접 써 보세요.', 'Samples cleared. Now write your own!')); break;
    case 'wipe': if (el.dataset.sure) { S = { notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }; save(); closeSheet(); } else { el.dataset.sure = 1; el.textContent = L('정말 모두 지울까요?', 'Erase everything?'); } break;
    case 'expMd': showExport(L('메모 내보내기', 'Export notes'), live().sort((a, b) => a.c - b.c).map(x => `## ${new Date(x.c).toLocaleString(LOC())}\n\n${x.text}\n`).join('\n'), L('모든 메모를 마크다운 텍스트로 모았어요.', 'All your notes gathered as Markdown text.'), { name: 'memokok-notes.md', type: 'text/markdown' }); break;
    case 'expIcs': showExport(L('일정 내보내기', 'Export events'), icsOf(evLive()), L('모든 일정(반복 포함)이 캘린더 파일 하나에 들어 있어요. 어떤 캘린더 앱에서든 열려요.', 'All events (including repeats) in one calendar file. Opens in any calendar app.'), { name: 'memokok-calendar.ics', type: 'text/calendar' }); break;
    case 'cmpShare': cmpShare = !cmpShare; el.setAttribute('aria-pressed', cmpShare); break;
    case 'noteShare': {
      if (hasShTag(n.text) && n.shared) { toast(L('#우리, #함께, #공유 태그를 지우면 나만 보는 메모가 돼요.', 'Remove the #share, #shared or #together tag to make it private.')); break; }
      n.shareOn = !isShared(n); shareRule(n); n.u = Date.now(); save(); render();
      toast(n.shared ? L('공유하는 메모가 됐어요.', 'This note is now shared.') : L('나만 보는 메모로 바꿨어요.', 'This note is now private.')); break;
    }
    case 'spCreate': { const nm = ($('#spName').value || L('우리 가족', 'Our Family')).trim().slice(0, 20); el.disabled = true;
      Cloud.createSpace(user.uid, nm, me()).then(id => { attachSpace(id); toast(L('일정 공유를 만들었어요. 이제 초대해 보세요.', 'Shared space created. Now invite someone.')); }, e => { el.disabled = false; toast(L('만들지 못했어요. (', 'Could not create it. (') + (e.code || e.message) + ')', null, null, 8000); }); break; }
    case 'spInvite': case 'spInviteLink': openInvite(); break;
    case 'invKakao': shareInvite(invUrl); break;
    case 'invCopy': copyInv(); break;
    case 'spLeave': if (el.dataset.sure) { leaveSpace(); } else { el.dataset.sure = 1; el.textContent = L('정말 공유를 취소할까요?', 'Stop sharing for real?'); } break;
    case 'joinYes': joinSpace(); break;
    case 'joinNo': invite = null; try { localStorage.removeItem('mk.join'); } catch (e) {} $('#dlg').hidden = true; break;
    case 'kakao': shareKakao(); break;
    case 'qr': showQR(); break;
    case 'copyLink': copyLink(); break;
    case 'dl': if (expFile) download(expFile.name, $('#expTx').value, expFile.type); break;
    case 'login': case 'loginApple': authErr = ''; el.disabled = true; Cloud.signIn(d.act === 'loginApple' ? 'apple' : 'google').catch(e => { authErr = L('로그인하지 못했어요. (', 'Could not log in. (') + (e.code || e.message) + ')'; render(); }); break;
    case 'allday': { const e = S.ev[el.dataset.id]; if (!e) break; if (e.time || e.endTime) { e.time = null; e.endTime = null; } else e.time = '09:00'; e.manual = true; save(); render(); break; }
    case 'repCustom': repCustom = repCustom === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'repApply': { const e = S.ev[el.dataset.id]; if (!e) break; const n = parseInt($('#repN').value, 10); if (!(n >= 1)) { $('#repN').focus(); break; } e.repeat = MK.normRep(n, $('#repU').value); e.manual = true; repCustom = null; save(); render(); break; }
    case 'rep': { const e = S.ev[el.dataset.id]; if (!e) break; repCustom = null; e.repeat = el.dataset.v || null; e.manual = true; save(); render(); break; }
    case 'logout': try { localStorage.removeItem('memokok.lastUser'); } catch (e) {} Cloud.signOut().then(() => location.reload()); break;
    case 'delAcct': if (el.dataset.sure) { el.textContent = L('삭제하는 중…', 'Deleting…'); Cloud.deleteAccount().then(() => { try { localStorage.removeItem(KEY); localStorage.removeItem('memokok.lastUser'); } catch (e) {} location.reload(); }, e => toast(L('계정을 삭제하지 못했어요. 다시 로그인한 뒤 시도해 주세요. (', 'Could not delete the account. Log in again and retry. (') + (e.code || e.message) + ')', null, null, 8000)); } else { el.dataset.sure = 1; el.textContent = L('메모와 계정을 모두 지울까요?', 'Delete all notes and your account?'); } break;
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
  if (ev.target.id === 'cmp') $('#cmpChips').innerHTML = chipsFor(ev.target.value);
  if (ev.target.id === 'ed') { const n = noteById(sheetCtx.id); $('#edChips').innerHTML = chipsFor(ev.target.value, new Date(n.c)); }
  if (ev.target.id === 'q') { query = ev.target.value; render(); }
});
document.addEventListener('change', ev => {
  const f = ev.target.dataset && ev.target.dataset.ef; if (!f) return;
  const [id, k] = f.split('|'), e = S.ev[id]; if (!e) return;
  const v = ev.target.value;
  if (k === 'date' && !v) return;
  if (k === 'date' && e.end && v >= e.end) e.end = null;
  if (k === 'end' && (!v || v <= e.date)) { e.end = null; e.manual = true; save(); render(); toast(L('하루 일정으로 바꿨어요.', 'Changed to a one-day event.')); return; }
  e[k] = v || null; e.manual = true; save(); render(); toast(L('일정을 고쳤어요.', 'Event updated.'));
});

// 메모 편집칸: 글 길이에 맞게 높이 조절
(function () {
  const fit = el => { if (el && el.id === 'ed') { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, window.innerHeight * 0.45) + 'px'; } };
  document.addEventListener('input', e => fit(e.target));
  document.addEventListener('focusin', e => fit(e.target));
  new MutationObserver(() => fit(document.getElementById('ed'))).observe(document.body, { childList: true, subtree: true });
})();

// 달을 넘기면 아래 일정 목록도 그 달로: 오늘이 있는 달이면 오늘, 아니면 1일 선택
function moveMonth(n) {
  calM = new Date(calM.getFullYear(), calM.getMonth() + n, 1);
  const t = todayD();
  const cur = calM.getFullYear() === t.getFullYear() && calM.getMonth() === t.getMonth();
  calSel = cur ? MK.ymd(t) : MK.ymd(calM); calAll = true;
}

// 달력 좌우로 밀어서 달 이동
(function () {
  let sx = 0, sy = 0, on = false;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0]; on = e.touches.length === 1 && !!e.target.closest('.grid, .cal-h'); sx = t.clientX; sy = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!on) return; on = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (!calM) return;
    moveMonth(dx < 0 ? 1 : -1); render();
  }, { passive: true });
})();

function applyRemote(list, meta) {
  let changed = false;
  const fromSpace = meta.src === 's';
  for (const c of list) {
    const loc = noteById(c.id);
    if (c.type === 'removed') {
      if (loc && isShared(loc) === fromSpace) { S.notes = S.notes.filter(n => n.id !== c.id); dropEv(c.id); changed = true; }
      continue;
    }
    const r = c.data;
    if (!loc || (r.rev || 0) > (loc.rev || 0)) {
      if (loc) S.notes = S.notes.filter(n => n.id !== c.id);
      const note = r.note; if (fromSpace) { note.shared = true; if (!note.by) note.by = r.by; }
      S.notes.push(note); dropEv(c.id); for (const e of r.ev || []) S.ev[e.id] = e; changed = true;
    }
  }
  if (meta.initialServer) {
    save();
  }
  if (changed) { saveLocal(); render(); }
}
function startSync(u) {
  Cloud.subscribe(u.uid, applyRemote);
  Cloud.getSpaceId(u.uid).then(id => { if (id) attachSpace(id); else if (S.notes.some(n => n.shared)) detachSpace(); }).finally(checkInvite);
}
function boot(u, cached) {
  user = u; booted = true;
  KEY = 'memokok.v1.' + (u ? u.uid : 'local');
  S = load();
  if (!S || !S.notes) S = { notes: [], ev: {}, skin: 'auto', sample: false, seeded: true };
  const cut = Date.now() - 30 * 864e5;
  S.notes = S.notes.filter(n => !n.del || n.del > cut);
  applySkin(); render();
  if (u && !cached) startSync(u);
}
function applyLang() {
  document.documentElement.lang = LANG;
  document.title = L('MemoKok 메모콕', 'MemoKok');
  const lt = $('#logoT'); if (lt) lt.innerHTML = LANG === 'ko' ? '메모콕 <span class="muted" style="font-weight:500">MemoKok</span>' : 'MemoKok';
  const names = { today: L('오늘', 'Today'), notes: L('메모', 'Notes'), cal: L('달력', 'Calendar'), col: L('모음', 'Browse') };
  document.querySelectorAll('.tabs button').forEach(b => { if (b.lastChild) b.lastChild.textContent = names[b.dataset.tab]; });
  const tb = $('.tabs'); if (tb) tb.setAttribute('aria-label', L('메뉴', 'Menu'));
  const v = $('#ver'); if (v) v.setAttribute('aria-label', L('버전', 'Version'));
  const st = document.querySelector('[data-act=settings]'); if (st) st.setAttribute('aria-label', L('설정', 'Settings'));
  const lb = $('#langBtn'); if (lb) { lb.textContent = LANG === 'ko' ? '🇰🇷' : '🇺🇸'; lb.dataset.lang = LANG === 'ko' ? 'en' : 'ko'; lb.setAttribute('aria-label', LANG === 'ko' ? 'English로 바꾸기' : 'Switch to Korean'); }
  document.dispatchEvent(new Event('mk:lang'));
}
function setLang(l) {
  if (l !== 'ko' && l !== 'en') return;
  LANG = l; try { localStorage.setItem('memokok.lang', l); } catch (e) {}
  applyLang(); render();
}
applyLang();
{ const m = location.hash.match(/^#join-([A-Z0-9]{6,20})$/); if (m) { try { localStorage.setItem('mk.join', m[1]); } catch (e) {} history.replaceState(null, '', location.pathname); } }
if (Cloud.enabled) {
  // 마지막으로 로그인한 계정을 기억해 두었다가, 로그인 확인을 기다리지 않고 기기에 저장된 메모를 바로 보여줘요.
  let lu = null; try { lu = JSON.parse(localStorage.getItem('memokok.lastUser') || 'null'); } catch (e) {}
  if (lu && lu.uid) { pendingUser = true; boot(lu, true); } else { S = { notes: [], ev: {}, skin: 'auto' }; render(); }
  Cloud.init((u, err) => {
    if (u) {
      try { localStorage.setItem('memokok.lastUser', JSON.stringify(u)); } catch (e) {}
      if (pendingUser && user && user.uid === u.uid) { pendingUser = false; user = u; startSync(u); } else { pendingUser = false; boot(u); }
    } else if (err && pendingUser) { /* 인터넷이 안 될 때는 기기에 저장된 메모를 그대로 써요 */ }
    else { pendingUser = false; user = null; booted = true; authErr = err || authErr; try { localStorage.removeItem('memokok.lastUser'); } catch (e) {} render(); }
  });
} else boot(null);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ── 빠른 입력 바: 키보드 위에 [ ] # @ 버튼 ──
(function quickBar() {
  const bar = document.createElement('div');
  bar.id = 'qbar'; bar.hidden = true;
  const barHTML = () => document.documentElement.lang === 'en'
    ? '<button type="button" data-q="chk" aria-label="Checkbox">☐ To-do</button><button type="button" data-q="#" aria-label="Tag">#<small>Tag</small></button><button type="button" data-q="@" aria-label="Person">@<small>Person</small></button>'
    : '<button type="button" data-q="chk" aria-label="체크박스">☐ 할 일</button><button type="button" data-q="#" aria-label="분류">#<small>분류</small></button><button type="button" data-q="@" aria-label="사람">@<small>사람</small></button>';
  bar.innerHTML = barHTML();
  document.addEventListener('mk:lang', () => { bar.innerHTML = barHTML(); });
  document.body.appendChild(bar);
  let cur = null;
  const isEd = el => el && el.tagName === 'TEXTAREA' && (el.id === 'cmp' || el.id === 'ed');
  const place = () => {
    const vv = window.visualViewport;
    const off = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    bar.style.bottom = off + 'px';
  };
  document.addEventListener('focusin', e => { if (isEd(e.target)) { cur = e.target; bar.hidden = false; place(); } });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isEd(document.activeElement)) { bar.hidden = true; cur = null; } }, 150));
  if (window.visualViewport) { visualViewport.addEventListener('resize', place); visualViewport.addEventListener('scroll', place); }
  bar.addEventListener('pointerdown', e => e.preventDefault());
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !cur) return;
    const t = cur, v = t.value, a = t.selectionStart, z = t.selectionEnd;
    let ins, pos;
    if (b.dataset.q === 'chk') {
      const ls = v.lastIndexOf('\n', a - 1) + 1;
      if (/^\s*\[( |x|X|v|V)?\]/.test(v.slice(ls))) return;
      t.value = v.slice(0, ls) + '[ ] ' + v.slice(ls); pos = a + 4;
    } else {
      ins = b.dataset.q; t.value = v.slice(0, a) + ins + v.slice(z); pos = a + 1;
    }
    t.setSelectionRange(pos, pos); t.focus();
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
})();

// 상단 고정 높이 측정 (날짜 제목을 헤더 바로 아래에 붙임)
(function () {
  const set = () => { const t = document.querySelector('.top'); if (t) document.documentElement.style.setProperty('--toph', (Math.ceil(t.getBoundingClientRect().height) - 1) + 'px'); };
  const t = document.querySelector('.top');
  if (t && window.ResizeObserver) new ResizeObserver(set).observe(t);
  window.addEventListener('resize', set); window.addEventListener('load', set); set();
})();
