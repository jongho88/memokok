// 일정 받기 페이지: /e/<code>  (code = 제목·날짜·시작·끝·마지막날·반복·메모를 \x1f로 이어 붙여 base64url)
// 받은 사람이 링크를 누르면 일정과 "아이폰 달력에 넣기" · "구글 캘린더에 넣기" 버튼이 있는 작은 페이지가 열려요.
// 문자·카톡 미리보기 카드(og:title)에 일정 제목과 날짜가 보여요. 메모콕 앱이 없어도 돼요.
const H = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = (v, re) => (typeof v === 'string' && re.test(v) ? v : '');
function decode(code) {
  try {
    const b = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const a = new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))).split('\x1f');
    const [t, d, s, e, n, r, x] = a;
    const ev = { t: String(t || '').slice(0, 200), d: ok(d, /^\d{8}$/), s: ok(s, /^\d{4}$/), e: ok(e, /^\d{4}$/), n: ok(n, /^\d{8}$/), r: ok(r, /^[A-Z0-9=;,]{1,120}$/), x: String(x || '').slice(0, 1000) };
    return ev.d ? ev : null;
  } catch { return null; }
}
const ko = s => /[\u3131-\uD79D]/.test(s);
function when(ev) {
  const K = ko(ev.t + ev.x), dt = v => new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)));
  const day = v => { const t = dt(v); return K ? `${t.getUTCMonth() + 1}/${t.getUTCDate()}(${'일월화수목금토'[t.getUTCDay()]})` : t.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
  const tm = v => { const h = +v.slice(0, 2), m = v.slice(2); return K ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m}` : `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
  if (ev.n && ev.n !== ev.d) return `${day(ev.d)} ~ ${day(ev.n)}`;
  return `${day(ev.d)} ${ev.s ? tm(ev.s) + (ev.e ? ' – ' + tm(ev.e) : '') : (K ? '종일' : 'All day')}`;
}
function links(ev, origin) {
  const q = new URLSearchParams({ t: ev.t, d: ev.d });
  if (ev.s) q.set('s', ev.s); if (ev.e) q.set('e', ev.e); if (ev.n) q.set('n', ev.n); if (ev.r) q.set('r', ev.r); if (ev.x) q.set('x', ev.x);
  const nd = v => { const t = new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8) + 1)); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
  const end = ev.n || ev.d;
  let dates;
  if (ev.s) { const h = +ev.s.slice(0, 2), et = ev.e || `${String(Math.min(23, h + 1)).padStart(2, '0')}${h >= 23 ? '59' : ev.s.slice(2)}`; dates = `${ev.d}T${ev.s}00/${end}T${et}00`; }
  else dates = `${ev.d}/${nd(end)}`;
  const g = new URLSearchParams({ action: 'TEMPLATE', text: ev.t, dates, details: ev.x });
  if (ev.r) g.set('recur', 'RRULE:' + ev.r);
  return { apple: `${origin}/add?${q}`, google: `https://calendar.google.com/calendar/render?${g}` };
}
export function onRequestGet({ request, params }) {
  const u = new URL(request.url), ev = decode(String(params.code || ''));
  const page = (title, desc, body) => new Response(`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${H(title)}</title><meta property="og:title" content="${H(title)}"><meta property="og:description" content="${H(desc)}"><meta property="og:site_name" content="메모콕 MemoKok"><meta property="og:type" content="website"><meta property="og:image" content="${u.origin}/icons/share.png"><meta name="theme-color" content="#ec4f2a">
<style>:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#f5f5f2;color:#16171a;font:17px/1.5 -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
main{max-width:440px;margin:0 auto;padding:28px 18px 40px}.logo{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px;color:#6b6e75}.logo i{width:10px;height:10px;border-radius:50%;background:#ec4f2a;box-shadow:0 0 0 4px #ffece5}
.card{background:#fff;border-radius:18px;padding:22px 20px;margin:18px 0 20px;box-shadow:0 1px 3px rgba(0,0,0,.06)}h1{font-size:24px;line-height:1.25;margin:0 0 8px}.w{color:#c23a19;font-weight:700}.x{color:#6b6e75;white-space:pre-line;margin-top:10px;font-size:16px}
a.b{display:flex;align-items:center;justify-content:center;gap:8px;min-height:54px;border-radius:14px;text-decoration:none;font-weight:700;margin-bottom:10px}a.p{background:#ec4f2a;color:#fff}a.s{background:#fff;color:#16171a;border:1px solid #e8e8e4}
p.m{color:#6b6e75;font-size:13px;text-align:center;margin-top:18px}p.m a{color:#6b6e75}</style></head><body><main><div class="logo"><i></i>메모콕</div>${body}<p class="m"><a href="${u.origin}/">메모콕으로 보냈어요 · memokok.pages.dev</a></p></main></body></html>`,
    { status: ev ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  if (!ev) return page('메모콕', '일정을 찾을 수 없어요', '<div class="card"><h1>일정을 찾을 수 없어요</h1><div class="x">링크가 잘렸거나 잘못된 것 같아요. 보낸 사람에게 다시 보내 달라고 해 주세요.</div></div>');
  const w = when(ev), k = links(ev, u.origin), K = ko(ev.t + ev.x);
  return page(`${ev.t} · ${w}`, ev.x || (K ? '눌러서 내 달력에 넣기' : 'Tap to add to your calendar'),
    `<div class="card"><h1>${H(ev.t)}</h1><div class="w">${H(w)}</div>${ev.x ? `<div class="x">${H(ev.x)}</div>` : ''}</div>
<a class="b p" href="${H(k.apple)}">${K ? '아이폰 달력에 넣기' : 'Add to Apple Calendar'}</a><a class="b s" href="${H(k.google)}">${K ? '구글 캘린더에 넣기' : 'Add to Google Calendar'}</a>`);
}
