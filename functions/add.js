// 일정 받기 링크: /add?t=제목&d=20261217&s=1900&e=2000&n=20261219&r=FREQ%3DWEEKLY&x=메모
// 받은 사람이 링크를 누르면 달력 파일(text/calendar)을 돌려줘서, 아이폰은 "캘린더에 추가" 화면이, 안드로이드는 달력 앱이 열려요.
// (Cloudflare Pages Functions — 메모콕 앱이 없어도 돼요)
const esc = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
const ok = (v, re) => (v && re.test(v) ? v : '');
const nextDay = d => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
export function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams;
  const t = (q.get('t') || '일정').slice(0, 200), x = (q.get('x') || '').slice(0, 1000);
  const d = ok(q.get('d'), /^\d{8}$/), s = ok(q.get('s'), /^\d{4}$/), e = ok(q.get('e'), /^\d{4}$/), n = ok(q.get('n'), /^\d{8}$/);
  const r = ok(q.get('r'), /^[A-Z0-9=;,]{1,120}$/);
  if (!d) return new Response('잘못된 링크예요.', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const end = n || d, L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MemoKok//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${d}${s}-${Math.random().toString(36).slice(2)}@memokok`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, `SUMMARY:${esc(t)}`];
  if (s) {
    let et = e; if (!et) { const h = Math.min(23, +s.slice(0, 2) + 1); et = String(h).padStart(2, '0') + (h === +s.slice(0, 2) ? '59' : s.slice(2)); }
    L.push(`DTSTART:${d}T${s}00`, `DTEND:${end}T${et}00`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t)}`, 'TRIGGER:-PT10M', 'END:VALARM');
  } else L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nextDay(end)}`);
  if (r) L.push('RRULE:' + r);
  if (x) L.push('DESCRIPTION:' + esc(x));
  L.push('END:VEVENT', 'END:VCALENDAR');
  return new Response(L.join('\r\n'), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="memokok.ics"', 'cache-control': 'no-store' } });
}
