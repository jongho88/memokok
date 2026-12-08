import { Cloud, appUrl, kakaoJsKey } from './cloud.js';
import { holidaysOn } from './holidays.js';
const APP_VERSION = '1.5.10';
{
document.getElementById('ver').textContent = 'v' + APP_VERSION;
const $ = s => document.querySelector(s);
const hasShTag = t => MK.tags(t).some(x => x === '우리' || x === '함께' || x === '공유');
const shortD = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const holMode = () => { try { return localStorage.getItem('memokok.hol') || 'both'; } catch (e) { return 'both'; } };
const holPills = ds => holidaysOn(ds, holMode()).map(h => `<span class="hol${h.off ? ' off' : ''}">${h.c === 'us' ? '🇺🇸 ' : h.c === 'kr' ? '🇰🇷 ' : ''}${esc(h.name)}</span>`).join('');
let KEY = 'memokok.v1.local', user = null, authErr = '', booted = false;
let spaceId = null, space = null, cmpShare = false, invite = null;
const WD = '일월화수목금토';
const REP = { daily: '매일', weekly: '매주', biweekly: '격주', monthly: '매달', yearly: '매년' };
let S = null, tab = 'today', calM = null, calSel = null, query = '', sheetCtx = null;

function load() { try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r); } catch (e) {} return null; }
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function save() { saveLocal(); if (user) Cloud.push(S, user.uid, saveLocal, spaceId); }
const me = () => ({ name: (user && (user.name || (user.email || '').split('@')[0])) || '나' });
const initialOf = uid => { const m = space && space.memberInfo && space.memberInfo[uid]; return [...((m && m.name) || '?')][0]; };
const nameOf = uid => { const m = space && space.memberInfo && space.memberInfo[uid]; return (m && m.name) || '가족'; };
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
  const base = `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
  return diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : base;
}
const fullDay = s => { const d = MK.fromYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };
function fmtT(t) { if (!t) return null; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? '오전' : '오후'; h = h % 12 || 12; return { ap, hm: `${h}:${MK.pad(m)}` }; }
const tLabel = t => { const f = fmtT(t); return f ? `${f.ap} ${f.hm}` : '종일'; };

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
    if (td) { out.push(`<span class="chip todo">할 일${p ? ' · ' + esc(fmtDay(p.date)) + '까지' : ''}</span>`); return; }
    if (!p) return;
    const lab = p.end ? `${shortD(p.date)} ~ ${shortD(p.end)} (${Math.round((MK.fromYmd(p.end) - MK.fromYmd(p.date)) / 864e5) + 1}일)` : `${fmtDay(p.date)} ${p.time ? tLabel(p.time) : '종일'}${p.repeat ? ' · ' + REP[p.repeat] : ''}`;
    out.push(p.amb ? `<span class="chip amb">확인 필요 · ${esc(lab)}</span>` : `<span class="chip ev">${p.kind === 'anniv' ? '기념일' : '일정'} · ${esc(lab)}</span>`);
  });
  for (const t of MK.tags(text)) out.push(`<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`);
  for (const p of MK.people(text)) out.push(`<span class="chip per" data-per="${esc(p)}">@${esc(p)}</span>`);
  return out.join('');
}
function evRow(e, ds, opts = {}) {
  const f = fmtT(e.time), past = opts.past, sh = evShared(e);
  const meta = [];
  if (sh) { const nn = noteById(e.noteId); meta.push(`<span class="chip shc"><b class="ini">${esc(initialOf(nn.by))}</b>공유</span>`); }
  if (opts.showDay) meta.push(`<span class="chip">${esc(fmtDay(ds))}</span>`);
  if (e.repeat && e.kind !== 'anniv') meta.push(`<span class="chip">${REP[e.repeat]}</span>`);
  if (e.kind === 'anniv') meta.push(`<span class="chip">기념일</span>`);
  if (e.end && !e.repeat) { const tot = Math.round((MK.fromYmd(e.end) - MK.fromYmd(e.date)) / 864e5) + 1, nth = Math.round((MK.fromYmd(ds) - MK.fromYmd(e.date)) / 864e5) + 1; meta.unshift(`<span class="chip ev">${shortD(e.date)} ~ ${shortD(e.end)} · ${nth}/${tot}일째</span>`); }
  e.people.forEach(p => meta.push(`<span class="chip per" data-per="${esc(p)}">@${esc(p)}</span>`));
  e.tags.forEach(t => meta.push(`<span class="chip tag" data-tag="${esc(t)}">#${esc(t)}</span>`));
  const log = e.logs[ds] ? `<div class="log"><b>기록</b>${esc(e.logs[ds])}</div>` : '';
  return `<div class="evr ${e.kind === 'anniv' ? 'anniv' : ''} ${sh ? 'sh' : ''} ${past ? 'past' : ''}" role="button" tabindex="0" data-note="${e.noteId}">
    <div class="t">${f ? `<small>${f.ap}</small><b>${f.hm}</b>` : '<b class="all">종일</b>'}${e.endTime && !e.end ? `<small>~ ${esc(fmtT(e.endTime).hm)}</small>` : ''}</div>
    <div class="b"><div class="ttl">${esc(e.title)}</div>${meta.length ? `<div class="chips">${meta.join('')}</div>` : ''}${log}</div></div>`;
}
function noteRow(n) {
  const L = n.text.split('\n'), h = L[0].replace(MK.TODO_RE, '') || '빈 노트';
  const isDone = l => { const m = l.match(MK.TODO_RE); return !!(m && m[1] && m[1].trim()); };
  const rest = L.slice(1).map(l => { const m = l.match(MK.TODO_RE); return m ? `<span class="${isDone(l) ? 'dn' : ''}">${m[1] && m[1].trim() ? '☑' : '☐'} ${esc(l.replace(MK.TODO_RE, ''))}</span>` : esc(l); }).join(' ');
  const d = new Date(n.u), sameDay = MK.ymd(d) === MK.ymd(now());
  const when = sameDay ? `${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}` : `${d.getMonth() + 1}/${d.getDate()}`;
  const nevs = evLive().filter(e => e.noteId === n.id), nev = nevs.length;
  const dot = nev ? `<i class="ndot ${isShared(n) ? 'shd' : nevs.every(e => e.kind === 'anniv') ? 'a' : ''}" role="img" aria-label="일정 있음"></i>` : '';
  const shc = isShared(n) ? `<span class="chip shc"><b class="ini">${esc(initialOf(n.by))}</b>공유</span>` : '';
  return `<button class="note" data-note="${n.id}"><div class="h"><span class="nt${isDone(L[0]) ? ' dn' : ''}">${dot}${esc(h)}</span><small>${when}</small></div>
    ${L.slice(1).join('').trim() ? `<div class="s">${rest}</div>` : ''}<div class="chips">${shc}${MK.tags(n.text).map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div></button>`;
}
function todoRow(t) {
  const over = t.due && !t.done && t.due < MK.ymd(todayD());
  if (t.done && pend.has(t.n.id + ':' + t.i)) return `<div class="todo pend"><button class="cb on" data-tg="${t.n.id}:${t.i}" aria-label="체크 취소"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span><button class="btn sm okb" data-ok="${t.n.id}:${t.i}">확인</button></div>`;
  return `<div class="todo"><button class="cb ${t.done ? 'on' : ''}" data-tg="${t.n.id}:${t.i}" aria-label="완료 표시"></button>
    <span class="tx" data-note="${t.n.id}">${esc(t.text)}</span>${t.due ? `<span class="due ${over ? 'over' : ''}">${over ? '지남 · ' : ''}${esc(fmtDay(t.due))}</span>` : ''}</div>`;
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
    if (evs.length) up += `<div class="daylab">${esc(fmtDay(MK.ymd(d)))}${i <= 2 ? `<span>${d.getMonth() + 1}/${d.getDate()} ${WD[d.getDay()]}</span>` : ''}</div><div class="list">${evs.map(e => evRow(e, MK.ymd(d))).join('')}</div>`;
  }
  const recent = live().sort((a, b) => b.u - a.u).slice(0, 3);
  return `<h1 class="stk">${(d => esc(`${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}, ${d.toLocaleDateString('en-US', { weekday: 'long' })}`))(MK.fromYmd(ts))}</h1>
  ${S.sample ? `<div class="sample">예시 노트가 들어 있어요. <button data-act="clearSample">예시 지우기</button></div>` : ''}
  <div class="composer"><textarea id="cmp" rows="3" placeholder="생각나는 대로 콕!  예) 금요일 7시 교회 모임 #교회 @민수"></textarea>
    <div class="chips" id="cmpChips"></div>
    <div class="row">${spaceId ? `<button class="share-tg" data-act="cmpShare" aria-pressed="${cmpShare}"><i></i>공유</button>` : '<span class="muted kbhint">⌘/Ctrl + Enter로 저장</span>'}<button class="btn" data-act="saveCmp">콕 저장</button></div></div>
  ${ann.length ? `<h2><b>다가오는 기념일</b></h2><div class="dday">${ann.map(x => `<button data-note="${x.e.noteId}"><b>${x.n === 0 ? 'D-DAY' : 'D-' + x.n}</b><span>${esc(x.e.title)}</span></button>`).join('')}</div>` : ''}
  ${holPills(ts) ? `<div class="hols" style="margin-top:14px">${holPills(ts)}</div>` : ''}
  <h2><b>오늘 일정</b><span>${todayEv.length}개</span></h2>
  ${todayEv.length ? `<div class="list">${todayEv.map(e => evRow(e, ts, { past: e.time && e.time < hm })).join('')}</div>` : `<div class="empty">오늘은 일정이 없어요. 위에 "내일 3시 치과"처럼 적어 보세요.</div>`}
  <h2><b>할 일</b><span>${tds.filter(x => !x.done).length}개</span></h2>
  ${tds.length ? `<div class="list">${tds.slice(0, 8).map(todoRow).join('')}</div>` : `<div class="empty">노트에 <code>[ ] 우유 사기</code>처럼 적으면 여기 모여요.</div>`}
  <h2><b>다가오는 한 주 일정</b></h2>${up || '<div class="empty">앞으로 일주일 동안 일정이 없어요.</div>'}
  <h2><b>최근 노트</b><button class="link" data-tab="notes">전체 보기</button></h2><div class="list">${recent.map(noteRow).join('') || '<div class="empty">아직 노트가 없어요.</div>'}</div>`;
}
function vNotes() {
  const q = query.trim().toLowerCase();
  const ns = live().filter(n => !q || n.text.toLowerCase().includes(q)).sort((a, b) => b.u - a.u);
  return `<h1>노트</h1><input class="search" id="q" type="search" placeholder="검색  (#태그, @사람도 돼요)" value="${esc(query)}">
  <p class="muted">${ns.length}개의 노트</p><div class="list">${ns.map(noteRow).join('') || '<div class="empty">찾는 노트가 없어요.</div>'}</div>`;
}
function vCal() {
  const t = todayD(); if (!calM) calM = new Date(t.getFullYear(), t.getMonth(), 1); if (!calSel) calSel = MK.ymd(t);
  const start = MK.addDays(calM, -calM.getDay());
  let cells = [...WD].map(w => `<div class="wd">${w}</div>`).join('');
  const cnt = MK.addDays(start, 35).getMonth() === calM.getMonth() ? 42 : 35;
  for (let i = 0; i < cnt; i++) {
    const d = MK.addDays(start, i), ds = MK.ymd(d), evs = occOn(d);
    const hd = holidaysOn(ds, holMode());
    cells += `<button class="day ${d.getMonth() !== calM.getMonth() ? 'out' : ''} ${ds === MK.ymd(t) ? 'today' : ''} ${ds === calSel ? 'sel' : ''} ${hd.some(h => h.off) ? 'hol' : ''}" data-day="${ds}" aria-label="${esc(fullDay(ds))}${hd.length ? ', ' + esc(hd.map(h => h.name).join(', ')) : ''}, 일정 ${evs.length}개"><span>${d.getDate()}</span><div class="dots">${evs.slice(0, 3).map(e => `<i class="${evShared(e) ? 'shd' : e.kind === 'anniv' ? 'a' : ''}${e.end && !e.repeat && ds !== e.date && ds !== e.end ? ' mid' : ''}"></i>`).join('')}${evs.length > 3 ? '<b class="more">+</b>' : ''}</div></button>`;
  }
  const sd = MK.fromYmd(calSel), evs = occOn(sd);
  const made = live().filter(n => MK.ymd(new Date(n.c)) === calSel);
  return `<div class="cal-h"><button class="iconbtn" data-cal="-1" aria-label="이전 달"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>
    <b>${calM.getFullYear()}년 ${calM.getMonth() + 1}월</b>
    <button class="iconbtn" data-cal="1" aria-label="다음 달"><svg class="i" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button></div>
  <div class="grid">${cells}</div>
  <h2><b>${esc(fullDay(calSel))}</b><button class="todaybtn${calSel === MK.ymd(todayD()) ? ' dim' : ''}" data-cal="0" aria-label="오늘로"><svg viewBox="0 0 28 28" aria-hidden="true"><rect x="3" y="5" width="22" height="20" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 11h22" stroke="currentColor" stroke-width="2"/><path d="M9 3v4M19 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><text x="14" y="21.2" text-anchor="middle" font-size="10.5" font-weight="800" fill="currentColor" font-family="system-ui,sans-serif">${todayD().getDate()}</text></svg></button></h2>
  ${holPills(calSel) ? `<div class="hols">${holPills(calSel)}</div>` : ''}
  ${evs.length ? `<div class="list">${evs.map(e => evRow(e, calSel)).join('')}</div>` : '<div class="empty">이날은 일정이 없어요.</div>'}
  ${made.length ? `<h2><b style="font-weight:400">${(d => `${d.getMonth() + 1}월 ${d.getDate()}일에 쓴 노트`)(MK.fromYmd(calSel))}</b></h2><div class="list">${made.map(noteRow).join('')}</div>` : ''}`;
}
function vCol() {
  const tags = allTags(), ppl = allPeople(), t = todayD();
  const pRow = ([p, c]) => {
    const evs = evLive().filter(e => e.people.includes(p)).map(e => ({ e, d: nextOcc(e, t, 120) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    const nx = evs[0], ann = evs.find(x => x.e.kind === 'anniv');
    const dd = ann ? Math.round((ann.d - t) / 864e5) : null;
    return `<button class="person" data-per="${esc(p)}"><span class="av">${esc([...p][0])}</span><span class="pn">@${esc(p)}<small>${nx ? '다음: ' + esc(fmtDay(MK.ymd(nx.d))) + ' ' + esc(nx.e.title) : '노트 ' + c + '개'}</small></span>${dd !== null && dd <= 60 ? `<span class="pd">${dd === 0 ? 'D-DAY' : 'D-' + dd}</span>` : ''}</button>`;
  };
  return `<h1>모음</h1><h2><b>태그</b><span>${tags.length}개</span></h2>
  ${tags.length ? `<div class="tagcloud">${tags.map(([g, c]) => `<button data-tag="${esc(g)}">#${esc(g)}<small>${c}</small></button>`).join('')}</div>` : '<div class="empty">노트에 #교회 처럼 쓰면 태그가 생겨요.</div>'}
  <h2><b>사람</b><span>${ppl.length}명</span></h2>
  ${ppl.length ? `<div class="list">${ppl.map(pRow).join('')}</div>` : '<div class="empty">노트에 @민수 처럼 쓰면 사람 페이지가 생겨요.</div>'}`;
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
const backLabel = () => ({ today: '오늘', notes: '노트', cal: '달력', col: '모음' }[tab] || '뒤로');
const backBtn = () => `<button class="backb" data-act="close" aria-label="${backLabel()}(으)로 돌아가기"><svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>${backLabel()}</span></button>`;
function lineHTML(line, i, n) {
  const m = line.match(MK.TODO_RE);
  const p = m ? null : MK.parse(line, new Date(n.c));
  let h = esc(m ? line.replace(MK.TODO_RE, '') : line);
  if (p) for (const s of [...new Set(p.spans)].sort((a, b) => b.length - a.length)) if (s) h = h.split(esc(s)).join(`\u0001${esc(s)}\u0002`);
  h = h.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
  h = h.replace(/#([\p{L}\p{N}_]+)/gu, '<a data-tag="$1">#$1</a>').replace(/@([\p{L}\p{N}_]+)/gu, '<a data-per="$1">@$1</a>');
  if (m) { const done = !!(m[1] && m[1].trim()); return `<div class="nl td ${done ? 'done' : ''}"><button class="cb ${done ? 'on' : ''}" data-tg="${n.id}:${i}" aria-label="완료 표시"></button><span class="tx">${h}</span></div>`; }
  return `<div class="nl">${h || ' '}</div>`;
}
function shNote(c) {
  const n = noteById(c.id); if (!n) return '';
  if (c.edit) return `<div class="sh-top">${backBtn()}<div class="sp"></div><button class="btn ghost sm" data-act="cancelEdit">취소</button><button class="btn sm" data-act="saveEdit">저장</button></div>
    <textarea class="editor" id="ed" aria-label="노트 내용">${esc(n.text)}</textarea><div class="chips" id="edChips" style="margin-top:8px">${chipsFor(n.text, new Date(n.c))}</div>
    <p class="muted">날짜를 고쳐 쓴 줄은 새 일정으로 다시 만들어져요.</p>`;
  const evs = evLive().filter(e => e.noteId === n.id).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const sg = suggestions(n);
  const d = new Date(n.c), u = new Date(n.u);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div><button class="btn line sm" data-act="edit">편집</button><button class="btn danger sm" data-act="trash">삭제</button></div>
  <div class="nbody">${n.text.split('\n').map((l, i) => lineHTML(l, i, n)).join('')}</div>
  <p class="muted">${isShared(n) && n.by ? esc(nameOf(n.by)) + ' · ' : ''}${d.getMonth() + 1}/${d.getDate()} ${MK.pad(d.getHours())}:${MK.pad(d.getMinutes())}에 씀${n.u - n.c > 60000 ? ` · ${u.getMonth() + 1}/${u.getDate()} 수정` : ''}</p>
  ${spaceId ? (n.by && user && n.by !== user.uid ? `<div class="sharebox on"><div><b>공유된 노트</b><span>${esc(nameOf(n.by))}님이 공유한 노트예요. 같이 고칠 수 있어요.</span></div></div>`
    : `<div class="sharebox ${isShared(n) ? 'on' : ''}"><div><b>${isShared(n) ? '공유 중' : '나만 보는 노트'}</b><span>${hasShTag(n.text) ? '#우리, #함께, #공유 태그가 있어서 공유돼요.' : isShared(n) ? (space ? esc(space.name) : '일정 공유') + ' 사람들이 함께 봐요.' : '켜면 가족 공간 사람들도 보고 고칠 수 있어요.'}</span></div><button class="share-tg" data-act="noteShare" aria-pressed="${isShared(n)}"><i></i>함께</button></div>`) : ''}
  ${sg.map(s => `<div class="box"><div class="tt">애매한 날짜가 있어요</div><div class="muted" style="margin-bottom:8px">“${esc(s.line.trim())}” → ${esc(fmtDay(s.p.date))} ${esc(tLabel(s.p.time))}로 넣을까요? 넣은 뒤에 날짜를 고칠 수 있어요.</div>
    <div class="btns"><button class="btn sm" data-acc="${s.key}">일정으로 추가</button><button class="btn sm ghost" data-ign="${s.key}">무시</button></div></div>`).join('')}
  ${evs.length ? `<div class="edh">이 노트에서 만든 일정 · ${evs.length}개</div>` : ''}
  ${evs.map(e => `<div class="edc${e.time || e.endTime ? '' : ' ad'}"><div class="edt">${esc(e.title)}</div>
    <div class="edr"><label>종일</label><button class="sw" data-act="allday" data-id="${e.id}" aria-pressed="${!(e.time || e.endTime)}" aria-label="종일"></button></div>
    <div class="edr"><label>시작</label><input type="date" value="${e.date}" data-ef="${e.id}|date" aria-label="시작 날짜"><input type="time" value="${e.time || ''}" data-ef="${e.id}|time" aria-label="시작 시간"></div>
    <div class="edr"><label>끝</label><input type="date" value="${e.end || ''}" data-ef="${e.id}|end" aria-label="끝나는 날"><input type="time" value="${e.endTime || ''}" data-ef="${e.id}|endTime" aria-label="끝나는 시간"></div>
    <div class="edr"><label>반복</label><div class="reps">${[['', '안 함'], ['daily', '매일'], ['weekly', '매주'], ['biweekly', '격주'], ['monthly', '매달'], ['yearly', '매년']].map(([v, l]) => `<button data-act="rep" data-id="${e.id}" data-v="${v}" aria-pressed="${(e.repeat || '') === v}">${l}</button>`).join('')}</div></div>
    <div class="edb"><button class="btn sm line" data-ics="${e.id}">내 캘린더에 넣기</button><button class="btn sm ghost" data-unev="${e.id}">일정에서 빼기</button></div>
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
  <h2><b>다가오는 일정</b><span>60일</span></h2>${occ.length ? `<div class="list">${occ.map(o => evRow(o.e, o.ds, { showDay: true })).join('')}</div>` : '<div class="empty">다가오는 일정이 없어요.</div>'}
  ${logs.length ? `<h2><b>지난 기록</b></h2>${logs.map(l => `<div class="log"><b>${esc(fmtDay(l.ds))} · ${esc(l.e.title)}</b>${esc(l.tx)}</div>`).join('')}` : ''}
  <h2><b>노트</b><span>${ns.length}개</span></h2><div class="list">${ns.map(noteRow).join('')}</div>`;
}
function shSpace() {
  if (!spaceId) return `<div class="set"><h3>일정 공유</h3><p>일정 공유를 만들고 초대하면, "공유"를 켠 노트나 "#우리" "#함께" "#공유"를 붙인 노트를 서로 보고 고칠 수 있어요. 최대 6명.</p>
    <div class="btns"><input class="search" id="spName" value="우리 가족" aria-label="공간 이름" style="margin:0;flex:1;min-width:140px"><button class="btn sm" data-act="spCreate">일정 공유 만들기</button></div></div>`;
  const mem = space ? space.members.map(id => `<span class="mem"><b class="ini big">${esc(initialOf(id))}</b>${esc(nameOf(id))}${id === user.uid ? ' (나)' : ''}</span>`).join('') : '<span class="muted">불러오는 중…</span>';
  const full = space && space.members.length >= 6;
  return `<div class="set"><h3>일정 공유 · ${esc(space ? space.name : '')}</h3><p>"공유"를 켠 노트와 #우리, #함께, #공유 노트가 여기 사람들과 공유돼요. 달력에서는 파란색이에요.</p>
    <div class="mems">${mem}</div>
    <div class="btns" style="margin-top:10px">${full ? '<span class="muted">6명이 모두 찼어요.</span>' : '<button class="btn sm kakao" data-act="spInvite">카톡으로 초대</button><button class="btn line sm" data-act="spInviteLink">초대 링크 복사</button>'}<button class="btn sm danger" data-act="spLeave">공간 나가기</button></div></div>`;
}
function shSettings() {
  const sk = S.skin || 'auto';
  const skins = [['auto', '자동', 'linear-gradient(90deg,#fff 50%,#111 50%)'], ['light', '기본', '#fff'], ['dark', '다크', '#16171a'], ['paper', '종이', '#f7f2e6'], ['mint', '민트', '#dcf3e8']];
  const tr = S.notes.filter(n => n.del).sort((a, b) => b.del - a.del);
  return `<div class="sh-top">${backBtn()}<div class="sp"></div></div><h1>설정</h1>
  <!-- 응원하기(Buy Me a Coffee): 링크 준비되면 다시 켜기
  <div class="set"><h3>메모콕 응원하기</h3><p>메모콕은 광고 없이 무료예요. 마음에 드시면 커피 한 잔으로 응원해 주세요. (출시 때 실제 링크로 연결돼요.)</p><a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="https://www.buymeacoffee.com" target="_blank" rel="noopener">Buy Me a Coffee</a></div>
  -->
  <div class="set"><h3>메모콕 공유하기</h3><p>가족이나 친구에게 메모콕을 알려 주세요.</p>
    <div class="btns"><button class="btn sm kakao" data-act="kakao">카카오톡으로 보내기</button><button class="btn line sm" data-act="qr">QR 코드 보기</button><button class="btn line sm" data-act="copyLink">링크 복사</button></div></div>
  ${user ? shSpace() : ''}
  <div class="set"><h3>공휴일 표시</h3><p>달력에 공휴일과 기념일을 보여 줘요. 쉬는 날은 빨간 숫자로 나와요.</p><div class="segs">${[['off', '끔'], ['us', '🇺🇸 미국'], ['kr', '🇰🇷 한국'], ['both', '미국+한국']].map(([v, l]) => `<button data-hol="${v}" aria-pressed="${holMode() === v}">${l}</button>`).join('')}</div></div>
  <div class="set"><h3>화면 테마</h3><p>자동은 기기 설정을 따라가요.</p><div class="skins">${skins.map(([v, l, bg]) => `<button data-skin="${v}" aria-pressed="${sk === v}"><i style="background:${bg}"></i>${l}</button>`).join('')}</div></div>
  <div class="set help"><h3>쓰는 법</h3><ul>
    <li><code>내일 오후 3시 치과</code>, <code>담주 화욜 세시 반</code>, <code>Tuesday 6pm gym</code> → 일정</li>
    <li><code>매주 수요일 7시</code>, <code>매달 1일</code>, <code>every Monday</code> → 반복 일정</li>
    <li><code>@엄마 생신 3/15</code> → 매년 기념일, 2주 전부터 D-day</li>
    <li><code>3시쯤?</code>, <code>토요일이나 일요일</code> → 애매하면 물어봐요</li>
    <li><code>[ ] 우유 사기</code> → 할 일, <code>#교회</code> → 태그, <code>@민수</code> → 사람</li></ul></div>
  <div class="set"><h3>내 데이터</h3><p>언제든 전부 들고 나갈 수 있어요.</p>
    <div class="btns"><button class="btn line sm" data-act="expMd">노트 내보내기 (텍스트)</button><button class="btn line sm" data-act="expIcs">일정 내보내기 (.ics)</button></div></div>
  <div class="set"><h3>휴지통</h3><p>지운 노트는 30일 뒤에 완전히 사라져요.</p>
    ${tr.length ? `<div class="list">${tr.map(n => `<div class="todo"><span class="tx">${esc(n.text.split('\n')[0] || '빈 노트')}<br><span class="muted">${Math.max(0, 30 - Math.floor((Date.now() - n.del) / 864e5))}일 남음</span></span><button class="btn sm ghost" data-restore="${n.id}">복원</button><button class="btn sm danger" data-purge="${n.id}">영구 삭제</button></div>`).join('')}</div>` : '<div class="empty">휴지통이 비어 있어요.</div>'}</div>
  <div class="set"><h3>초기화</h3><p>이 기기에 저장된 내용을 지워요.</p><div class="btns"><button class="btn sm danger" data-act="wipe">모두 지우기</button>${user ? '<button class="btn sm danger" data-act="delAcct">계정 삭제</button>' : ''}</div></div>
  ${user ? `<div class="set"><button class="btn line sm" data-act="logout">로그아웃</button></div>` : ''}
  <p class="muted">MemoKok v${APP_VERSION} · 날짜 인식은 기기 안에서만 처리돼요.</p>`;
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
    if (e.repeat) L.push('RRULE:' + fr[e.repeat]);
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
    <div class="btns" style="margin-top:10px">${expFile ? '<button class="btn sm" data-act="dl">파일로 받기</button>' : ''}<button class="btn sm ${expFile ? 'ghost' : ''}" data-act="copy">복사</button><button class="btn sm ghost" data-act="dlgClose">닫기</button></div>`;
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
        content: { title: '메모콕 MemoKok', description: '적기만 하면 일정이 되는 노트. “금요일 7시 모임”이라고 쓰면 달력에 콕!', imageUrl: APP + 'icons/share.png', imageWidth: 800, imageHeight: 400, link },
        buttons: [{ title: '메모콕 열기', link }]
      });
      return;
    } catch (e) { console.error(e); }
  }
  if (navigator.share) { navigator.share({ title: '메모콕', text: '적기만 하면 일정이 되는 노트, 메모콕', url: APP }).catch(() => {}); return; }
  copyLink();
}
function copyLink() { (navigator.clipboard ? navigator.clipboard.writeText(APP) : Promise.reject()).then(() => toast('링크를 복사했어요. 카톡에 붙여 넣으면 돼요.'), () => toast(APP, null, null, 8000)); }
async function showQR() {
  $('#dlgIn').innerHTML = `<div class="qrbox"><h3>메모콕 QR 코드</h3><div id="qr" class="qr"><p class="muted">만드는 중…</p></div>
    <p class="muted">다른 휴대폰 카메라로 찍으면 메모콕이 열려요.</p><p class="qrurl">${esc(APP)}</p>
    <div class="btns" style="justify-content:center"><button class="btn sm ghost" data-act="dlgClose">닫기</button></div></div>`;
  $('#dlg').hidden = false;
  try {
    if (!window.qrcode) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js');
    const q = qrcode(0, 'M'); q.addData(APP); q.make();
    $('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  } catch (e) { $('#qr').innerHTML = '<p class="muted">QR 코드를 만들지 못했어요. 인터넷 연결을 확인해 주세요.</p>'; }
}

/* ---------- family space ---------- */
function onSpaceDoc(sp) {
  if (!sp || !user || !sp.members.includes(user.uid)) { detachSpace(); toast('일정 공유에서 나왔어요.'); return; }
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
  try { await Cloud.leaveSpace(id, user.uid); } catch (e) { toast('나가지 못했어요. (' + (e.code || e.message) + ')'); return; }
  detachSpace(); save(); toast('일정 공유에서 나왔어요. 내가 쓴 노트는 나만 보는 노트로 남아요.');
}
async function makeInvite() {
  try { const code = await Cloud.createInvite(spaceId, space ? space.name : '우리 가족', user.uid, me().name); return APP + '#join-' + code; }
  catch (e) { toast('초대 링크를 만들지 못했어요. (' + (e.code || e.message) + ')', null, null, 8000); return null; }
}
async function shareInvite(url) {
  const nm = space ? space.name : '우리 가족';
  if (kakaoJsKey) {
    try {
      if (!window.Kakao) await loadScript('https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js');
      if (!Kakao.isInitialized()) Kakao.init(kakaoJsKey);
      const link = { mobileWebUrl: url, webUrl: url };
      Kakao.Share.sendDefault({ objectType: 'feed', content: { title: `메모콕 '${nm}' 공간 초대`, description: `${me().name}님이 노트와 일정을 같이 쓰자고 초대했어요.`, imageUrl: APP + 'icons/share.png', imageWidth: 800, imageHeight: 400, link }, buttons: [{ title: '초대 받기', link }] });
      return;
    } catch (e) { console.error(e); }
  }
  if (navigator.share) { navigator.share({ title: '메모콕 초대', text: `메모콕 '${nm}' 공간에 초대해요`, url }).catch(() => {}); return; }
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('초대 링크를 복사했어요.'), () => toast(url, null, null, 10000));
}
async function checkInvite() {
  let code = null; try { code = localStorage.getItem('mk.join'); } catch (e) {}
  if (!code || !user) return;
  let inv = null; try { inv = await Cloud.readInvite(code); } catch (e) {}
  if (!inv) { try { localStorage.removeItem('mk.join'); } catch (e) {} toast('초대 링크가 올바르지 않거나 만료됐어요.'); return; }
  invite = { code, ...inv };
  const already = spaceId && spaceId === inv.spaceId;
  $('#dlgIn').innerHTML = already ? `<h3 style="margin:0 0 6px">이미 '${esc(inv.spaceName)}' 공간에 있어요</h3><div class="btns"><button class="btn sm" data-act="joinNo">확인</button></div>`
    : spaceId ? `<h3 style="margin:0 0 6px">'${esc(inv.spaceName)}' 공간 초대</h3><p class="muted">지금 다른 일정 공유에 들어가 있어요. 설정에서 지금 공유를 나간 뒤 초대 링크를 다시 열어 주세요.</p><div class="btns"><button class="btn sm" data-act="joinNo">확인</button></div>`
    : `<h3 style="margin:0 0 6px">'${esc(inv.spaceName)}' 공간에 참여할까요?</h3><p class="muted">${esc(inv.inviter)}님이 초대했어요. 참여하면 "공유" 노트와 일정을 서로 보고 고칠 수 있어요. 내 다른 노트는 계속 나만 봐요.</p>
      <div class="btns"><button class="btn sm" data-act="joinYes">참여하기</button><button class="btn sm ghost" data-act="joinNo">다음에</button></div>`;
  $('#dlg').hidden = false;
}
async function joinSpace() {
  if (!invite) return;
  try { await Cloud.joinSpace(invite.spaceId, user.uid, me()); }
  catch (e) { toast('참여하지 못했어요. 공간이 가득 찼거나 초대가 만료됐을 수 있어요. (' + (e.code || e.message) + ')', null, null, 9000); return; }
  try { localStorage.removeItem('mk.join'); } catch (e) {}
  $('#dlg').hidden = true; const nm = invite.spaceName; invite = null;
  attachSpace((await Cloud.getSpaceId(user.uid)));
  toast(`'${nm}' 공간에 참여했어요.`);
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
    toast(`${e.kind === 'anniv' ? '기념일' : '일정'} 추가: ${fmtDay(e.date)}${e.end ? ' ~ ' + shortD(e.end) : ''} ${e.time ? tLabel(e.time) : ''} ${e.title}${r.created.length > 1 ? ` 외 ${r.created.length - 1}개` : ''}`, '취소', () => {
      for (const x of r.created) { n.ign.push(x.key); delete S.ev[x.id]; } save(); render(); toast('일정을 뺐어요. 노트는 그대로 있어요.');
    });
  } else if (r.sugg.length) {
    const s = r.sugg[0];
    toast(`“${MK.title(s.line, s.p)}” ${fmtDay(s.p.date)} ${tLabel(s.p.time)}로 넣을까요?`, '일정으로 추가', () => { n.acc.push(s.key); syncNote(n); save(); render(); toast('추가했어요. 노트에서 날짜를 고칠 수 있어요.'); }, 8000);
  } else toast('노트를 저장했어요.');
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
  if (!booted && !authErr) return `<div class="gate-in"><img class="mark" src="icons/icon-192.png" alt="" width="72" height="72"><p class="muted">불러오는 중…</p></div>`;
  return `<div class="gate-in"><img class="mark" src="icons/icon-192.png" alt="" width="72" height="72"><h1>메모콕</h1><p class="lead">적기만 하면 일정이 되는 노트</p>
    <p class="muted gtxt">“금요일 7시 교회 모임”이라고 쓰면<br>달력에 콕, 일정이 잡혀요.<br>시간, 요일, 날짜를 자동으로 인식해요.<br>태그(#, @)를 사용하면 더 편해요.</p>
    <div class="gate-btns"><button class="btn gbtn" data-act="login">Google로 계속하기</button>${Cloud.apple ? '<button class="btn gbtn dark" data-act="loginApple">Apple로 계속하기</button>' : ''}</div>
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
  const el = ev.target.closest('[data-act],[data-tab],[data-note],[data-tag],[data-per],[data-tg],[data-ok],[data-day],[data-cal],[data-acc],[data-ign],[data-ics],[data-unev],[data-skin],[data-hol],[data-restore],[data-purge],[data-rsave],[data-rskip]');
  if (!el) { if (ev.target.id === 'dlg') $('#dlg').hidden = true; return; }
  const d = el.dataset;
  if (d.ok) { pend.delete(d.ok); render(); return; }
  if (d.tg) {
    const [id, i] = d.tg.split(':'), inToday = !!el.closest('.todo');
    toggleTodo(id, +i);
    if (inToday) { const n = noteById(id), m = n && n.text.split('\n')[+i].match(MK.TODO_RE); if (m && m[1] && m[1].trim()) pend.add(d.tg); else pend.delete(d.tg); render(); }
    return;
  }
  if (d.tab) { tab = d.tab; if (sheetCtx) { sheetCtx = null; $('#sheet').hidden = true; } render(); window.scrollTo(0, 0); return; }
  if (d.tag) { openSheet({ type: 'col', kind: 'tag', key: d.tag }); return; }
  if (d.per) { openSheet({ type: 'col', kind: 'per', key: d.per }); return; }
  if (d.note && !d.act) { openSheet({ type: 'note', id: d.note }); return; }
  if (d.day) { calSel = d.day; render(); return; }
  if (d.cal) { const t = todayD(); if (d.cal === '0') { calM = new Date(t.getFullYear(), t.getMonth(), 1); calSel = MK.ymd(t); } else moveMonth(+d.cal); render(); return; }
  if (d.rsave || d.rskip) {
    const [id, ds] = (d.rsave || d.rskip).split('|'), e = S.ev[id]; if (!e) return;
    if (d.rsave) { const inp = document.querySelector(`[data-rf="${CSS.escape(id + '|' + ds)}"]`); const v = inp.value.trim(); if (!v) { inp.focus(); return; } e.logs[ds] = v; toast('기록했어요. 노트와 사람 페이지에서 볼 수 있어요.'); }
    else e.skips.push(ds);
    save(); render(); return;
  }
  const n = sheetCtx && sheetCtx.type === 'note' ? noteById(sheetCtx.id) : null;
  if (d.acc && n) { n.acc.push(d.acc); syncNote(n); save(); render(); toast('일정에 넣었어요. 아래에서 날짜를 고칠 수 있어요.'); return; }
  if (d.ign && n) { n.ign.push(d.ign); save(); render(); return; }
  if (d.unev) { const e = S.ev[d.unev]; const nn = noteById(e.noteId); nn.ign.push(e.key); delete S.ev[e.id]; save(); render(); toast('일정에서 뺐어요. 노트 글은 그대로예요.'); return; }
  if (d.ics) { const e = S.ev[d.ics]; if (download(fname(e.title) + '.ics', icsOf([e]), 'text/calendar')) toast('캘린더 파일을 열면 내 캘린더에 추가돼요. 10분 전 알림도 함께 들어가요.', null, null, 6000); else showExport('내 캘린더에 넣기', icsOf([e]), '복사해서 .ics 파일로 저장한 뒤 열어 주세요.'); return; }
  if (d.hol) { try { localStorage.setItem('memokok.hol', d.hol); } catch (e) {} render(); renderSheet(); return; }
  if (d.skin) { S.skin = d.skin; applySkin(); save(); renderSheet(); return; }
  if (d.restore) { noteById(d.restore).del = null; save(); renderSheet(); toast('노트를 복원했어요.'); return; }
  if (d.purge) { if (el.dataset.sure) { S.notes = S.notes.filter(x => x.id !== d.purge); for (const e of Object.values(S.ev)) if (e.noteId === d.purge) delete S.ev[e.id]; save(); renderSheet(); } else { el.dataset.sure = 1; el.textContent = '정말 삭제?'; } return; }
  switch (d.act) {
    case 'saveCmp': saveComposer(); break;
    case 'settings': openSheet({ type: 'set' }); break;
    case 'close': closeSheet(); break;
    case 'edit': sheetCtx.edit = true; renderSheet(); break;
    case 'cancelEdit': sheetCtx.edit = false; renderSheet(); break;
    case 'saveEdit': {
      const tx = $('#ed').value.replace(/\s+$/, '');
      if (!tx.trim()) { toast('빈 노트는 저장할 수 없어요. 지우려면 삭제를 눌러 주세요.'); return; }
      n.text = tx; n.u = Date.now(); shareRule(n); const r = syncNote(n); sheetCtx.edit = false; save(); render();
      toast(r.created.length ? `일정 ${r.created.length}개를 새로 만들었어요.` : '저장했어요.'); break;
    }
    case 'trash': { const id = n.id; n.del = Date.now(); save(); closeSheet(); toast('휴지통으로 옮겼어요.', '되돌리기', () => { noteById(id).del = null; save(); render(); }); break; }
    case 'clearSample': S = { notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }; save(); render(); toast('예시를 지웠어요. 이제 직접 써 보세요.'); break;
    case 'wipe': if (el.dataset.sure) { S = { notes: [], ev: {}, skin: S.skin, sample: false, seeded: true }; save(); closeSheet(); } else { el.dataset.sure = 1; el.textContent = '정말 모두 지울까요?'; } break;
    case 'expMd': showExport('노트 내보내기', live().sort((a, b) => a.c - b.c).map(x => `## ${new Date(x.c).toLocaleString('ko-KR')}\n\n${x.text}\n`).join('\n'), '모든 노트를 마크다운 텍스트로 모았어요.', { name: 'memokok-notes.md', type: 'text/markdown' }); break;
    case 'expIcs': showExport('일정 내보내기', icsOf(evLive()), '모든 일정(반복 포함)이 캘린더 파일 하나에 들어 있어요. 어떤 캘린더 앱에서든 열려요.', { name: 'memokok-calendar.ics', type: 'text/calendar' }); break;
    case 'cmpShare': cmpShare = !cmpShare; el.setAttribute('aria-pressed', cmpShare); break;
    case 'noteShare': {
      if (hasShTag(n.text) && n.shared) { toast('#우리, #함께, #공유 태그를 지우면 나만 보는 노트가 돼요.'); break; }
      n.shareOn = !isShared(n); shareRule(n); n.u = Date.now(); save(); render();
      toast(n.shared ? '공유하는 노트가 됐어요.' : '나만 보는 노트로 바꿨어요.'); break;
    }
    case 'spCreate': { const nm = ($('#spName').value || '우리 가족').trim().slice(0, 20); el.disabled = true;
      Cloud.createSpace(user.uid, nm, me()).then(id => { attachSpace(id); toast('일정 공유를 만들었어요. 이제 초대해 보세요.'); }, e => { el.disabled = false; toast('만들지 못했어요. (' + (e.code || e.message) + ')', null, null, 8000); }); break; }
    case 'spInvite': case 'spInviteLink': makeInvite().then(url => {
        if (!url) return;
        if (d.act === 'spInviteLink') { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('초대 링크를 복사했어요. 카톡에 붙여 넣으세요.'), () => toast(url, null, null, 10000)); }
        else shareInvite(url);
      }); break;
    case 'spLeave': if (el.dataset.sure) { leaveSpace(); } else { el.dataset.sure = 1; el.textContent = '정말 나갈까요?'; } break;
    case 'joinYes': joinSpace(); break;
    case 'joinNo': invite = null; try { localStorage.removeItem('mk.join'); } catch (e) {} $('#dlg').hidden = true; break;
    case 'kakao': shareKakao(); break;
    case 'qr': showQR(); break;
    case 'copyLink': copyLink(); break;
    case 'dl': if (expFile) download(expFile.name, $('#expTx').value, expFile.type); break;
    case 'login': case 'loginApple': authErr = ''; el.disabled = true; Cloud.signIn(d.act === 'loginApple' ? 'apple' : 'google').catch(e => { authErr = '로그인하지 못했어요. (' + (e.code || e.message) + ')'; render(); }); break;
    case 'allday': { const e = S.ev[el.dataset.id]; if (!e) break; if (e.time || e.endTime) { e.time = null; e.endTime = null; } else e.time = '09:00'; e.manual = true; save(); render(); break; }
    case 'rep': { const e = S.ev[el.dataset.id]; if (!e) break; e.repeat = el.dataset.v || null; e.manual = true; save(); render(); break; }
    case 'logout': Cloud.signOut().then(() => location.reload()); break;
    case 'delAcct': if (el.dataset.sure) { el.textContent = '삭제하는 중…'; Cloud.deleteAccount().then(() => { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }, e => toast('계정을 삭제하지 못했어요. 다시 로그인한 뒤 시도해 주세요. (' + (e.code || e.message) + ')', null, null, 8000)); } else { el.dataset.sure = 1; el.textContent = '노트와 계정을 모두 지울까요?'; } break;
    case 'copy': { const tx = $('#expTx'); tx.select(); (navigator.clipboard ? navigator.clipboard.writeText(tx.value) : Promise.reject()).then(() => toast('복사했어요.'), () => toast('텍스트를 길게 눌러 직접 복사해 주세요.')); break; }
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
  if (k === 'end' && (!v || v <= e.date)) { e.end = null; e.manual = true; save(); render(); toast('하루 일정으로 바꿨어요.'); return; }
  e[k] = v || null; e.manual = true; save(); render(); toast('일정을 고쳤어요.');
});

// 노트 편집칸: 글 길이에 맞게 높이 조절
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
  calSel = (calM.getFullYear() === t.getFullYear() && calM.getMonth() === t.getMonth()) ? MK.ymd(t) : MK.ymd(calM);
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
function boot(u) {
  user = u; booted = true;
  KEY = 'memokok.v1.' + (u ? u.uid : 'local');
  S = load();
  if (!S || !S.notes) S = { notes: [], ev: {}, skin: 'auto', sample: false, seeded: true };
  const cut = Date.now() - 30 * 864e5;
  S.notes = S.notes.filter(n => !n.del || n.del > cut);
  applySkin(); render();
  if (u) {
    Cloud.subscribe(u.uid, applyRemote);
    Cloud.getSpaceId(u.uid).then(id => { if (id) attachSpace(id); else if (S.notes.some(n => n.shared)) detachSpace(); }).finally(checkInvite);
  }
}
{ const m = location.hash.match(/^#join-([A-Z0-9]{6,20})$/); if (m) { try { localStorage.setItem('mk.join', m[1]); } catch (e) {} history.replaceState(null, '', location.pathname); } }
if (Cloud.enabled) {
  S = { notes: [], ev: {}, skin: 'auto' }; render();
  Cloud.init((u, err) => { if (u) boot(u); else { user = null; booted = true; authErr = err || authErr; render(); } });
} else boot(null);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ── 빠른 입력 바: 키보드 위에 [ ] # @ 버튼 ──
(function quickBar() {
  const bar = document.createElement('div');
  bar.id = 'qbar'; bar.hidden = true;
  bar.innerHTML = '<button type="button" data-q="chk" aria-label="체크박스">☐ 할 일</button><button type="button" data-q="#" aria-label="분류">#<small>분류</small></button><button type="button" data-q="@" aria-label="사람">@<small>사람</small></button>';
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
