// /e/<code> 일정 받기 페이지 (functions/e/[code].js)
const assert = require('assert');
(async () => {
  const { onRequestGet } = await import('../functions/e/[code].js');
  const enc = a => Buffer.from(a.join('\x1f')).toString('base64url');
  const get = async code => { const r = onRequestGet({ request: new Request('https://memokok.pages.dev/e/' + code), params: { code } }); return [r.status, await r.text()]; };
  let [st, h] = await get(enc(['이종화 장로님 부부 모임', '20261217', '1900', '', '', '', '장소: Kyoto <b>']));
  assert.equal(st, 200);
  assert(h.includes('<meta property="og:title" content="이종화 장로님 부부 모임 · 12/17(목) 오후 7:00">'), h);
  assert(h.includes('장소: Kyoto &lt;b&gt;'));
  assert(h.includes('href="https://memokok.pages.dev/add?t=%EC%9D%B4'));
  assert(h.includes('dates=20261217T190000%2F20261217T200000'));
  assert(!/메모콕|og:image/.test(h.replace(/https:\/\/memokok\.pages\.dev/g, '')), '받는 사람 화면에는 앱 이름·카드 그림이 없어요');
  [st, h] = await get(enc(['Dentist', '20270105']));
  assert(h.includes('Dentist · Tue, Jan 5 All day') && h.includes('Add to Apple Calendar'), h.match(/<title>.*<\/title>/)[0]);
  [st, h] = await get(enc(['여행', '20261224', '', '', '20261226']));
  assert(h.includes('12/24(목) ~ 12/26(토)'));
  [st] = await get('zzz'); assert.equal(st, 404);
  console.log('e-page: all passed');
})().catch(e => { console.error(e); process.exit(1); });
