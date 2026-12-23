const MK = (() => {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromYmd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
  const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const WK = { '일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6 };
  const WE = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
  const ME = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const MONRE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const WERE = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)';
  const NAT = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10, '열한': 11, '열두': 12 };
  // 할 일: [ ] / [x] 또는 네모 글자 ☐ / ☑ (입력창의 '할 일' 버튼은 ☐ 를 넣어요)
  const TODO_RE = /^\s*(?:[-*•]\s*)?(?:\[( |x|X|v|V)?\]|([☐☑✅]))\s*/u;
  // 분류(#태그): 글자 앞이 띄어쓰기·문장 시작·괄호일 때만, 숫자만으로 된 것은 뺀다 (주소 #107, 이슈 #12 는 분류가 아님)
  const TAG_RE = /(?<![\p{L}\p{N}_#&])#(?!\d+(?![\p{L}\p{N}_]))([\p{L}\p{N}_]+)/gu;
  const PPL_RE = /@([\p{L}\p{N}_]+)/gu;

  const weekOf = (today, k, wd) => { const mon = addDays(today, -((today.getDay() + 6) % 7)); return addDays(mon, 7 * k + ((wd + 6) % 7)); };
  function wkday(today, wd, mod) {
    mod = (mod || '').replace(/\s/g, '').toLowerCase();
    if (/다다음주/.test(mod)) return weekOf(today, 2, wd);
    if (/다음주|담주|next/.test(mod)) return weekOf(today, 1, wd);
    if (/이번주|금주|this/.test(mod)) return weekOf(today, 0, wd);
    return addDays(today, (wd - today.getDay() + 7) % 7);
  }
  function md(today, mo, d) {
    if (!(mo >= 0 && mo < 12 && d >= 1 && d <= 31)) return null;
    let x = new Date(today.getFullYear(), mo, d);
    if (x.getMonth() !== mo) return null;
    if (x < addDays(today, -7)) x = new Date(today.getFullYear() + 1, mo, d);
    return x;
  }
  function dayOnly(today, d) {
    if (!(d >= 1 && d <= 31)) return null;
    let x = new Date(today.getFullYear(), today.getMonth(), d);
    if (x < today) x = new Date(today.getFullYear(), today.getMonth() + 1, d);
    return x;
  }

  // 끝나는 날 계산: 월이 없으면 시작과 같은 달(끝 날이 더 작으면 다음 달), 월이 있으면 시작 이후로 맞춤
  function fixEnd(s, mo, d) {
    if (!s) return null;
    let y = s.getFullYear(), m = mo == null ? s.getMonth() : mo, e = new Date(y, m, d);
    if (e.getMonth() !== m) return null;
    if (e <= s) { e = mo == null ? new Date(y, m + 1, d) : new Date(y + 1, m, d); }
    return e;
  }
  // 반복을 뜻하는 말은 여기 한 곳에만 있어요. parse()가 읽을 때와 read()가 본문 끝에서 지울 때 같은 목록을 써요.
  const RP = {
    nUnit: /(\d{1,2})\s*(주일|일|주|개월|달|년)\s*(?:마다|에\s*한\s*번|간격)/,
    quarter: /분기\s*마다|분기별|\bquarterly\b/i,
    half: /반\s*년\s*마다|반기\s*마다|반기별/,
    biMonth: /격월(?:\s*마다)?|every\s+other\s+month/i,
    biYear: /every\s+other\s+year/i,
    nUnitEn: /every\s+(\d{1,2})\s+(day|week|month|year)s?\b/i,
    daily: /매일|날마다|every\s*day|\bdaily\b/i,
    biWeek: /격주|every\s+other\s+week|\bbi-?weekly\b/i,
    weekly: /매주|every\s+week\b|\bweekly\b/i,
    monthly: /매달|매월|every\s+month|\bmonthly\b/i,
    yearly: /매년|해마다|every\s+year|\byearly\b|\bannually\b/i
  };
  const MARK = '(?!)'; // v1.18: #·@ 표시는 없앴어요 — 글 끝의 #·@ 도 보통 글자로 남겨요
  const TAIL_MARKS = new RegExp('(?:(?:^|\\s+)' + MARK + ')+\\s*$', 'u');
  const TAIL_MARKS_REPEAT = new RegExp('(?:(?:^|\\s+)(?:' + MARK + '|' + Object.values(RP).map(r => r.source).join('|') + '))+\\s*$', 'iu');
  const NU = { '일': 'd', '주일': 'w', '주': 'w', '개월': 'm', '달': 'm', '년': 'y' };
  // ── 반복 규칙: 반복 값의 모양("weekly", "every:3:m")을 아는 곳은 여기 하나예요 ──
  const UNITS = { d: ['일', 'day', 'DAILY'], w: ['주', 'week', 'WEEKLY'], m: ['개월', 'month', 'MONTHLY'], y: ['년', 'year', 'YEARLY'] };
  const NAMED = { daily: [1, 'd', '매일', 'Daily'], weekly: [1, 'w', '매주', 'Weekly'], biweekly: [2, 'w', '격주', 'Biweekly'], monthly: [1, 'm', '매달', 'Monthly'], yearly: [1, 'y', '매년', 'Yearly'] };
  const parts = r => { if (NAMED[r]) return { n: NAMED[r][0], u: NAMED[r][1] }; const m = /^every:(\d+):([dwmy])$/.exec(r || ''); return m ? { n: +m[1], u: m[2] } : null; };
  const normRep = (n, u) => {
    n = Math.max(1, Math.min(99, Math.round(+n) || 1));
    if (n === 1) return { d: 'daily', w: 'weekly', m: 'monthly', y: 'yearly' }[u];
    if (n === 2 && u === 'w') return 'biweekly';
    return `every:${n}:${u}`;
  };
  const isRange = ev => !!(ev.end && !ev.repeat && ev.end !== ev.date);
  const Repeat = {
    choices: Object.keys(NAMED),                       // 편집 화면에 칩으로 보이는 반복
    units: Object.keys(UNITS),                         // 직접 입력의 단위
    make: normRep,                                     // (3, 'm') → 'every:3:m', (1, 'w') → 'weekly'
    custom: r => NAMED[r] ? null : parts(r),           // 직접 입력한 반복이면 { n, u }
    label: (r, lang) => { if (NAMED[r]) return NAMED[r][lang === 'en' ? 3 : 2]; const c = parts(r); return !c ? '' : lang === 'en' ? `Every ${c.n} ${UNITS[c.u][1]}s` : `${c.n}${UNITS[c.u][0]}마다`; },
    unitLabel: (u, lang) => lang === 'en' ? UNITS[u][1] + 's' : UNITS[u][0],
    rrule: r => { const c = parts(r); return c ? `FREQ=${UNITS[c.u][2]}${c.n > 1 ? ';INTERVAL=' + c.n : ''}` : ''; },
    isRange,                                           // 여러 날에 걸친 기간 일정인가
    occurs(ev, d) {                                    // 이 일정이 d 날짜에 있나
      const s = fromYmd(ev.date);
      if (d < s) return false;
      if (isRange(ev)) return d <= fromYmd(ev.end);
      const c = parts(ev.repeat);
      if (!c) return ymd(d) === ev.date;
      const days = Math.round((d - s) / 864e5);
      if (c.u === 'd') return days % c.n === 0;
      if (c.u === 'w') return d.getDay() === s.getDay() && days % (7 * c.n) === 0;
      if (c.u === 'm') return d.getDate() === s.getDate() && ((d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth()) % c.n === 0;
      return d.getDate() === s.getDate() && d.getMonth() === s.getMonth() && (d.getFullYear() - s.getFullYear()) % c.n === 0;
    }
  };
  // 앞에 붙는 시간 말 + 숫자. 한국어 말(오후 등)은 "2:30"처럼 콜론이 있어야 하고(점심 2인분 같은 오해 방지), AM/PM은 "PM 3"도 돼요.
  const PTIME_RE = /(오전|오후|아침|점심|저녁|밤|새벽|낮|\b(?:AM|PM|A\.M\.|P\.M\.))\s*(\d{1,2})(?:(?<=(?:AM|PM|M\.)\s*\d{1,2})(?!:)|:([0-5]\d))(?!\d)(?!\s*시)/i;
  function parse(line, now = new Date()) {
    if (!line || !line.trim()) return null;
    const today = sod(now), spans = [];
    let date = null, time = null, repeat = null, amb = false, kind = 'event', m;
    const hit = re => { const r = line.match(re); if (r) spans.push(r[0].trim()); return r; };
    if (/어제|그저께|지난\s*주|yesterday|last\s+week/i.test(line)) return null;

    let ir;
    if ((ir = hit(RP.nUnit))) repeat = normRep(+ir[1], NU[ir[2]]);
    else if (hit(RP.quarter)) repeat = 'every:3:m';
    else if (hit(RP.half)) repeat = 'every:6:m';
    else if (hit(RP.biMonth)) repeat = 'every:2:m';
    else if (hit(RP.biYear)) repeat = 'every:2:y';
    else if ((ir = hit(RP.nUnitEn))) repeat = normRep(+ir[1], { day: 'd', week: 'w', month: 'm', year: 'y' }[ir[2].toLowerCase()]);
    if (hit(RP.daily)) repeat = 'daily';
    if (hit(RP.biWeek)) repeat = 'biweekly';
    else if (hit(RP.weekly)) repeat = 'weekly';
    if (hit(RP.monthly)) repeat = 'monthly';
    if (hit(RP.yearly)) repeat = 'yearly';
    if (new RegExp('every\\s+' + WERE + '\\b', 'i').test(line)) { if (!repeat) repeat = 'weekly'; spans.push('every'); }
    if (/(생일|생신|기념일|birthday|b-?day|anniversary)/i.test(line)) kind = 'anniv';

    // 기간 일정: "1월 23일 ~ 30일", "1/23-1/30", "23일부터 30일까지", "Jan 23 - 30"
    let end = null;
    if (!repeat) {
      const A = '[~\\-–—]', rng = (a, b) => { const s = a, e0 = b; return s && e0 ? [s, e0] : null; };
      let r, s0 = null, e0 = null, mo2;
      if ((r = hit(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})\s*[~–—]\s*(\d{4})[-./](\d{1,2})[-./](\d{1,2})/))) { s0 = new Date(+r[1], r[2] - 1, +r[3]); e0 = new Date(+r[4], r[5] - 1, +r[6]); }
      else if ((r = hit(new RegExp('(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일?\\s*(?:' + A + '|부터)\\s*(?:(\\d{1,2})\\s*월\\s*)?(\\d{1,2})\\s*일?(?:\\s*까지)?')))) { s0 = md(today, r[1] - 1, +r[2]); e0 = fixEnd(s0, r[3] ? r[3] - 1 : null, +r[4]); }
      else if ((r = hit(/(?<![\d/:])(\d{1,2})\/(\d{1,2})\s*일?\s*[~\-–—]\s*(?:(\d{1,2})\/)?(\d{1,2})(?![\d/])(?:\s*일(?!\s*요일|욜))?/))) { s0 = md(today, r[1] - 1, +r[2]); e0 = fixEnd(s0, r[3] ? r[3] - 1 : null, +r[4]); }
      else if ((r = hit(/(?<![\d월])(\d{1,2})\s*일\s*부터\s*(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일\s*까지/))) { s0 = dayOnly(today, +r[1]); e0 = s0 && fixEnd(s0, r[2] ? r[2] - 1 : null, +r[3]); }
      else if ((r = hit(new RegExp('\\b' + MONRE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*' + A + '\\s*(?:' + MONRE + '\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b', 'i')))) {
        s0 = md(today, ME[r[1].slice(0, 3).toLowerCase()], +r[2]);
        const m2 = r[3] ? ME[r[3].slice(0, 3).toLowerCase()] : null; e0 = s0 && fixEnd(s0, m2, +r[4]);
      }
      // 요일 범위: "다음주 월~금", "월요일~금요일", "Mon - Fri"
      if (!s0 && (r = hit(/(다다음\s*주|다음\s*주|담주|이번\s*주|금주)?\s*(?<![가-힣\d])([일월화수목금토])(?:요일|욜)?\s*[~\-–—]\s*([일월화수목금토])(?:요일|욜)?(?![가-힣])/))) {
        if (WK[r[2]] !== WK[r[3]]) { s0 = wkday(today, WK[r[2]], r[1]); e0 = addDays(s0, (WK[r[3]] - WK[r[2]] + 7) % 7); }
      } else if (!s0 && (r = hit(new RegExp('\\b(next|this)?\\s*' + WERE + '\\s*[-–~]\\s*' + WERE + '\\b', 'i')))) {
        const a1 = WE[r[2].toLowerCase()], a2 = WE[r[3].toLowerCase()];
        if (a1 !== a2) { s0 = wkday(today, a1, r[1]); e0 = addDays(s0, (a2 - a1 + 7) % 7); }
      }
      // 요일 나열: "이번주 목 금 토", "다음주 월, 수, 금", "목요일 금요일 토요일"
      if (!s0 && !e0 && (r = line.match(/(다다음\s*주|다음\s*주|담주|이번\s*주|금주)?\s*(?<![가-힣\d])[일월화수목금토](?:요일|욜)?(?![가-힣])(?:\s*[,·/]?\s*[일월화수목금토](?:요일|욜)?(?![가-힣]))+/))) {
        const body = r[1] ? r[0].replace(r[1], '') : r[0], ds = [...body.matchAll(/([일월화수목금토])(요일|욜)?(?![가-힣])/g)];
        if (r[1] || ds.every(x => x[2]) || (ds.some(x => x[2]) && /[,·/]/.test(r[0]))) {
          const wds = ds.map(x => WK[x[1]]);
          if (new Set(wds).size === wds.length) {
            spans.push(r[0].trim()); s0 = wkday(today, wds[0], r[1]);
            if (wds.every((w, i) => i === 0 || w === (wds[i - 1] + 1) % 7)) e0 = addDays(s0, wds.length - 1);
            else { date = s0; amb = true; s0 = null; }
          }
        }
      }
      if (s0 && e0 && e0 > s0 && (e0 - s0) / 864e5 <= 120) { date = s0; end = e0; }
    }

    // 한글이 섞인 줄(한국어로 쓴 메모)에서 영어 today/tomorrow는 대개 가게·이름의 일부라("Pho Today에서") 날짜로 안 봐요.
    const enRel = () => !/[가-힣]/.test(line);
    const rels = [[/글피/, 3], [/(?:내일\s*)?모레/, 2], [/내일/, 1], [/\b(?:tomorrow|tmrw?)\b/i, 1, enRel], [/오늘/, 0], [/\b(?:today|tonight)\b/i, 0, enRel]];
    for (const [re, n, ok] of rels) { const r = line.match(re); if (r && (!ok || ok(r))) { spans.push(r[0].trim()); date = addDays(today, n); break; } }
    if (!date && (m = hit(/(\d{1,3})\s*일\s*(?:후|뒤)|in\s+(\d{1,3})\s+days?/i))) date = addDays(today, +(m[1] || m[2]));

    const koW = line.match(/(?:다다음\s*주|다음\s*주|담주|이번\s*주|금주)?\s*[일월화수목금토](?:요일|욜)/g) || [];
    const enW = line.match(new RegExp('\\b' + WERE + '\\b', 'gi')) || [];
    if (koW.length + enW.length > 1 && !end) amb = true;
    // 날짜를 직접 쓴 경우(12월 25일, 12/25, Dec 25)가 요일보다 먼저예요. 같이 쓴 요일은 제목에서만 빼고,
    // 요일이 날짜와 안 맞으면 "확인 필요"로 표시해요.
    if (!date && (m = hit(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/))) date = new Date(+m[1], m[2] - 1, +m[3]);
    // 미국식 월/일/년: 2/17/2027, 2/17/27, 2-17-2027, 2.17.2027 (두 자리 연도는 / 로 쓸 때만)
    if (!date && (m = hit(/(?<![\d/.:\-])(\d{1,2})(\/)(\d{1,2})\/(\d{4}|\d{2})(?![\d/.:\-])|(?<![\d/.:\-])(\d{1,2})([-.])(\d{1,2})\6(\d{4})(?![\d/.:\-])/))) { const mo = +(m[1] || m[5]), da = +(m[3] || m[7]), y = m[4] || m[8]; if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) date = new Date(y.length === 2 ? 2000 + +y : +y, mo - 1, da); }
    if (!date && (m = hit(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일?/))) date = m[1] ? new Date(+m[1], m[2] - 1, +m[3]) : md(today, m[2] - 1, +m[3]);
    if (!date && (m = hit(/(?<![\d/:])(\d{1,2})\/(\d{1,2})(?![\d/])(?:\s*일(?!\s*요일|욜))?/))) date = md(today, m[1] - 1, +m[2]);
    if (!date && (m = hit(new RegExp('\\b' + MONRE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b', 'i')))) date = md(today, ME[m[1].slice(0, 3).toLowerCase()], +m[2]);
    if (!date && (m = hit(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONRE + '\\b', 'i')))) date = md(today, ME[m[2].slice(0, 3).toLowerCase()], +m[1]);
    if (!date && (m = hit(/(?<![\d월])(\d{1,2})\s*일(?!\s*(?:후|뒤|간|동안|째|요일|마다|에\s*한))/))) date = dayOnly(today, +m[1]);
    if (date && !end && (m = hit(new RegExp('(?<![가-힣])([일월화수목금토])(?:요일|욜)|\\b' + WERE + '\\b', 'i')))) {
      const wd = m[1] ? WK[m[1]] : WE[m[2].toLowerCase()];
      if (wd !== date.getDay()) amb = true;
    }
    if (!date && (m = hit(/(다다음\s*주|다음\s*주|담주|이번\s*주|금주)?\s*([일월화수목금토])(?:요일|욜)/))) date = wkday(today, WK[m[2]], m[1]);
    if (!date && (m = hit(/(다다음\s*주|다음\s*주|담주|이번\s*주|금주)\s*([일월화수목금토])(?![가-힣])/))) date = wkday(today, WK[m[2]], m[1]);
    if (!date && (m = hit(new RegExp('\\b(next|this)?\\s*' + WERE + '\\b', 'i')))) date = wkday(today, WE[m[2].toLowerCase()], m[1]);
    if (!date && repeat === 'monthly' && (m = hit(/\b(\d{1,2})(?:st|nd|rd|th)\b/i))) date = dayOnly(today, +m[1]);

    if ((m = hit(/(오전|오후|아침|점심|저녁|밤|새벽|낮)?\s*(\d{1,2}|열한|열두|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*시(?!간|즌|리즈|작|험|장|청|계|댁|골|민|설|절)\s*(반|(\d{1,2})\s*분)?/))) {
      let h = NAT[m[2]] || +m[2], mi = m[3] === '반' ? 30 : (+m[4] || 0); const p = m[1] || '';
      if (/오후|저녁|밤|낮/.test(p) && h < 12) h += 12;
      else if (/오전|아침|새벽/.test(p) && h === 12) h = 0;
      else if (p === '점심' && h < 6) h += 12;
      else if (!p && h >= 1 && h <= 7) h += 12;
      if (p === '밤' && h === 24) h = 0;
      if (h <= 23 && mi <= 59) time = `${pad(h)}:${pad(mi)}`;
    } else if ((m = hit(PTIME_RE))) {
      // 앞에 붙은 오전·오후·저녁·PM 등 + 숫자: "오후 2:30", "저녁 7:30", "PM 12:30", "PM 3"
      let h = +m[2]; const mi = +(m[3] || 0), p = m[1];
      if (/^(오후|저녁|밤|낮|p)/i.test(p) && h < 12) h += 12;
      else if (/^(오전|아침|새벽|a)/i.test(p) && h === 12) h = 0;
      else if (p === '점심' && h < 6) h += 12;
      if (h <= 23 && mi <= 59) time = `${pad(h)}:${pad(mi)}`;
    } else if ((m = hit(/(?<![\d/:.])\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i))) {
      let h = +m[1]; const mi = +(m[2] || 0), pm = /p/i.test(m[3]);
      if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0;
      if (h <= 23 && mi <= 59) time = `${pad(h)}:${pad(mi)}`;
    } else if ((m = hit(/(?<![\d:/])([01]?\d|2[0-3]):([0-5]\d)(?!\d)(?:\s*분)?/))) {
      let h = +m[1]; if (/tonight/i.test(line) && h < 12) h += 12;
      time = `${pad(h)}:${m[2]}`;
    } else if (hit(/정오|\bnoon\b/i)) time = '12:00';

    if (/쯤|\?|아니면|또는|\bor\b|\babout\b|\baround\b|정도|미정|\btbd\b|(요일|욜)이나/i.test(line)) amb = true;
    if (!date && !time && !repeat) return null;
    let tonly = false;
    if (!date && time) { tonly = !repeat; date = time < `${pad(now.getHours())}:${pad(now.getMinutes())}` ? addDays(today, 1) : today; if (!repeat) amb = true; }
    if (!date && /^every:/.test(repeat || '')) amb = true;
    if (!date) date = today;
    if (kind === 'anniv' && !repeat) repeat = 'yearly';
    return { date: ymd(date), end: end ? ymd(end) : null, time, repeat, amb, kind, spans, tonly };
  }

  function title_(line, p) { return strip_(line, p) || (people(line).join(' ')) || '일정'; }
  function strip_(line, p) {
    let t = line.replace(TODO_RE, '');
    for (const s of (p ? p.spans : [])) t = t.split(s).join(' ');
    t = t.replace(TAIL_MARKS, '')
      .replace(/(^|\s)(at|on|by)(?=\s|$)/gi, '$1') // 앞뒤가 띄어쓰기일 때만 (AT&T, on-site 같은 말은 그대로)
      .replace(/\(\s*(?:[일월화수목금토](?:요일)?|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?)\s*\)/gi, ' ').replace(/\(\s*\)/g, ' ')
      .replace(/(^|\s)(에|에서|까지|부터|쯤|경|이나|나)(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ').replace(/^[\s,.:\-–~·]+|[\s,.:\-–~·?]+$/g, '').trim();
    return t;
  }
  // v1.18: #분류·@사람 기능은 없앴어요. #, @ 는 보통 글자예요 (함수는 빈 목록을 돌려줘요)
  const tags = () => [];
  const people = () => [];
  const hash = s => { let h = 5381; for (const c of s.trim()) h = ((h << 5) + h + c.codePointAt(0)) | 0; return (h >>> 0).toString(36); };

  // 메모 한 줄 읽기: 화면과 일정이 한 줄에 대해 알아야 할 것을 한 번에 돌려줘요.
  //   todo  : 할 일 줄이면 { done }, 아니면 null
  //   when  : 날짜·시간·기간·반복 (parse 결과), 없으면 null
  //   title : 일정이나 할 일에 쓸 제목
  //   body  : 화면에 보여줄 본문. 할 일 표시와 문장 끝의 #태그·@사람을 빼고,
  //           반복이 확실한 일정 줄이면 끝의 반복 말도 빼요 (칩으로 따로 보여주니까요).
  //   tags, people
  // 같은 문장은 같은 시각(분 단위)에 다시 읽지 않고 기억해 둔 결과를 돌려줘요. 돌려받은 결과는 고치지 말고 읽기만 해요.
  const readCache = new Map();
  function read(line, now = new Date()) {
    line = line || '';
    const ck = line + '\u0000' + ymd(now) + pad(now.getHours()) + pad(now.getMinutes());
    const hit_ = readCache.get(ck); if (hit_) return hit_;
    if (readCache.size > 5000) readCache.clear();
    const r = read_(line, now); readCache.set(ck, r); return r;
  }
  function read_(line, now) {
    const tm = line.match(TODO_RE), raw = tm ? line.replace(TODO_RE, '') : line;
    const todo = tm ? { done: !!((tm[1] && tm[1].trim()) || (tm[2] && tm[2] !== '☐')) } : null;
    const when = parse(raw, now);
    const sureRepeat = !todo && when && !when.amb && when.repeat;
    const title = todo
      ? (t => t === '일정' ? raw : t)(title_(line, when && !when.amb ? when : null))
      : when ? title_(line, when) : null;
    return { todo, when, title, body: raw.replace(sureRepeat ? TAIL_MARKS_REPEAT : TAIL_MARKS, ''), tags: tags(line), people: people(line) };
  }
  // 일정 날짜를 옮길 때 메모 글의 날짜도 같이 고쳐요. 고친 줄을 다시 읽어서 날짜만 바뀌고
  // 시간·반복·종류·태그·사람은 그대로일 때만 돌려줘요. 글로 고치기 애매하면(내일, 토요일, 기간 등) null.
  const KOW = '일월화수목금토', ENW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const ENM = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const like = (orig, word) => { const w = orig.length <= 4 ? word.slice(0, 3) : word; return orig === orig.toUpperCase() ? w.toUpperCase() : orig[0] === orig[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w; };
  const ord = d => d + ((d % 100 >= 11 && d % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] || 'th');
  // 시간 글자 고치기: "3시", "오후 3시 30분", "3시 반", "15:00", "3pm", "3:30 PM", "정오/noon"
  const KTIME = /(오전|오후|아침|점심|저녁|밤|새벽|낮)?(\s*)(\d{1,2}|열한|열두|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(\s*)시(?!간|즌|리즈|작|험|장|청|계|댁|골|민|설|절)((\s*)(반|(\d{1,2})\s*분))?/;
  const ETIME = /(?<![\d/:.])\b(\d{1,2})(?::(\d{2}))?(\s*)(a\.?m\.?|p\.?m\.?)(?![a-z])/i, HTIME = /(?<![\d:/])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/, NTIME = /정오|\bnoon\b/i;
  const AMW = ['오전', '아침', '새벽'], PMW = ['오후', '저녁', '밤', '낮', '점심'];
  function timeCands(x, t, en) {
    const cut = (m, rep) => { const a = x.slice(0, m.index), b = x.slice(m.index + m[0].length); return rep ? a + rep + b : (a.replace(/\s+$/, '') + (b.match(/^\s/) || !a ? b : ' ' + b)).replace(/^\s+/, a ? '' : ''); };
    const tidy = y => y.replace(/ {2,}/g, ' ').trim() === y.trim() ? y : y.replace(/ {2,}/g, ' ');
    let m;
    if (t === null) {
      for (const re of [KTIME, PTIME_RE, ETIME, HTIME, NTIME]) if ((m = x.match(re))) return [tidy(cut(m, ''))];
      return [x];
    }
    const h = +t.slice(0, 2), mi = +t.slice(3, 5), pm = h >= 12, h12 = h % 12 || 12;
    if (!x.match(KTIME) && (m = x.match(PTIME_RE))) { // "오후 2:30", "PM 12:30", "PM 3"
      const gap = m[0].slice(m[1].length).match(/^\s*/)[0], en = /^[ap]/i.test(m[1]);
      const body = m[3] != null || mi ? `${h12}:${pad(mi)}` : String(h12);
      const pre = en ? (m[1][0] === m[1][0].toUpperCase() ? (pm ? 'PM' : 'AM') : (pm ? 'pm' : 'am')) : (pm ? PMW : AMW).includes(m[1]) ? m[1] : (pm ? '오후' : '오전');
      return [cut(m, `${pre}${gap || ' '}${body}`)];
    }
    if ((m = x.match(KTIME))) {
      const minP = !mi ? '' : (mi === 30 && m[7] === '반' ? (m[6] || ' ') + '반' : ` ${mi}분`);
      const body = `${h12}${m[4]}시${minP}`, std = pm ? '오후' : '오전', out = [];
      // 오전/오후 같은 말이 없으면 m[2]는 숫자 앞 빈칸이라 그대로 둬요
      if (m[1] && (pm ? PMW : AMW).includes(m[1])) out.push(`${m[1]}${m[2]}${body}`);
      if (!m[1]) out.push(`${m[2]}${body}`);
      out.push(m[1] ? `${std}${m[2] || ' '}${body}` : `${m[2]}${std} ${body}`);
      return out.map(r => cut(m, r));
    }
    if ((m = x.match(ETIME))) {
      const ap = m[4].replace(/[ap]/i, c => { const z = pm ? 'p' : 'a'; return c === c.toUpperCase() ? z.toUpperCase() : z; });
      return [cut(m, `${h12}${mi || m[2] ? ':' + pad(mi) : ''}${m[3]}${ap}`)];
    }
    if ((m = x.match(HTIME))) return [cut(m, `${m[1].length === 2 ? pad(h) : h}:${pad(mi)}`)];
    if ((m = x.match(NTIME))) return [cut(m, en ? `${h12}${mi ? ':' + pad(mi) : ''}${pm ? 'pm' : 'am'}` : `${pm ? '오후' : '오전'} ${h12}시${mi ? ` ${mi}분` : ''}`)];
    return null; // 시간 글자가 없음 → 날짜 뒤에 넣기
  }
  // 일정 날짜(·시간)를 옮길 때 메모 글도 같이 고쳐요. 고친 줄을 다시 읽어서 날짜·시간만 바뀌고
  // 반복·종류·태그·사람은 그대로일 때만 돌려줘요. 글로 고치기 애매하면(날짜가 '토요일', 기간 등) null.
  // time: 생략하면 시간은 그대로, null이면 종일(시간 글자 지우기), "HH:MM"이면 그 시간으로.
  function moveDate(line, to, now = new Date(), time, opt = {}) {
    if (!line || TODO_RE.test(line)) return null;
    const p = parse(line, now); if (!p || p.end) return null;
    const wantT = time === undefined ? p.time : time;
    if (p.date === to && wantT === p.time) return line;
    const T = fromYmd(to), Y = T.getFullYear(), M = T.getMonth() + 1, D = T.getDate(), W = T.getDay();
    const en = !/[가-힣]/.test(line);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const ok = x => { const q = parse(x, now); return !!q && q.date === to && !q.end && q.time === wantT && q.repeat === p.repeat && q.kind === p.kind && (q.amb === p.amb || !q.amb) && same(tags(x), tags(line)) && same(people(x), people(line)); };
    // 요일도 같이 맞춰요. 한국어 요일은 먼저, 영어 요일 단어(wed, sat 등은 다른 뜻도 있어서)는 날짜만으로 안 될 때만.
    const wkKo = x => x.replace(/(?<![가-힣])([일월화수목금토])(요일|욜)/g, (_, a, b) => KOW[W] + b).replace(/\(([일월화수목금토])\)/g, () => `(${KOW[W]})`);
    const wkEn = x => x.replace(new RegExp('\\b' + WERE + '\\b', 'gi'), w => like(w, ENW[W]));
    // 날짜 글자 후보: [고친 줄, 날짜 글자 끝 위치]
    const c = []; let m;
    const at = (m, rep) => [line.slice(0, m.index) + rep + line.slice(m.index + m[0].length), m.index + rep.length];
    if (p.date === to) {
      for (const re of [/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/, /(?<![\d/.:\-])(\d{1,2})(\/)(\d{1,2})\/(\d{4}|\d{2})(?![\d/.:\-])|(?<![\d/.:\-])(\d{1,2})([-.])(\d{1,2})\6(\d{4})(?![\d/.:\-])/, /(?:\d{4}\s*년\s*)?\d{1,2}\s*월\s*\d{1,2}\s*일?/, /(?<![\d/:])\d{1,2}\/\d{1,2}(?![\d/])(?:\s*일(?!\s*요일|욜))?/, new RegExp('\\b' + MONRE + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b', 'i'), new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONRE + '\\b', 'i'), /(?<![\d월])\d{1,2}\s*일(?!\s*(?:후|뒤|간|동안|째|요일|마다|에\s*한))/, /글피|모레|내일|오늘|tomorrow|today|tonight/i])
        if ((m = line.match(re))) { c.push([line, m.index + m[0].length]); break; }
      if (!c.length) c.push([line, -1]);
    } else if ((m = line.match(/(\d{4})([-./])(\d{1,2})\2(\d{1,2})/))) { const f = (v, o) => o.length === 2 ? pad(v) : String(v); c.push(at(m, `${Y}${m[2]}${f(M, m[3])}${m[2]}${f(D, m[4])}`)); }
    else if ((m = line.match(/(?<![\d/.:\-])(\d{1,2})(\/)(\d{1,2})\/(\d{4}|\d{2})(?![\d/.:\-])|(?<![\d/.:\-])(\d{1,2})([-.])(\d{1,2})\6(\d{4})(?![\d/.:\-])/))) { const sep = m[2] || m[6], yl = (m[4] || m[8]).length; c.push(at(m, `${M}${sep}${D}${sep}${yl === 2 ? pad(Y % 100) : Y}`)); }
    else if ((m = line.match(/(?:(\d{4})(\s*)년(\s*))?(\d{1,2})(\s*)월(\s*)(\d{1,2})(\s*일)?/))) {
      const md_ = `${M}${m[5]}월${m[6]}${D}${m[8] || ''}`;
      if (!m[1]) c.push(at(m, md_));
      c.push(at(m, `${Y}${m[2] || ''}년${m[3] == null ? ' ' : m[3]}${md_}`));
    } else if ((m = line.match(/(?<![\d/:])(\d{1,2})\/(\d{1,2})(?![\d/])/))) c.push(at(m, `${M}/${D}`), at(m, `${Y}/${M}/${D}`));
    else if ((m = line.match(new RegExp('\\b' + MONRE + '(\\.?\\s+)(\\d{1,2})(st|nd|rd|th)?\\b', 'i')))) c.push(at(m, like(m[1], ENM[M - 1]) + m[2] + (m[4] ? ord(D) : D)));
    else if ((m = line.match(new RegExp('\\b(\\d{1,2})(st|nd|rd|th)?(\\s+(?:of\\s+)?)' + MONRE + '\\b', 'i')))) c.push(at(m, (m[2] ? ord(D) : D) + m[3] + like(m[4], ENM[M - 1])));
    else if ((m = line.match(/(?<![\d월])(\d{1,2})(\s*)일(?!\s*(?:후|뒤|간|동안|째|요일|마다|에\s*한))/))) c.push(at(m, `${D}${m[2]}일`), at(m, `${M}월 ${D}${m[2]}일`), at(m, `${Y}년 ${M}월 ${D}${m[2]}일`));
    // opt.rel: 날짜 글자가 '금요일', '내일'처럼 상대적인 말뿐이면 그 말을 날짜(12/12)로 바꿔요 (입력창에서만)
    if (opt.rel && !c.length && p.date !== to) {
      const rel = en ? new RegExp('\\b(?:(?:next|this)\\s+)?(?:' + WERE + ')\\b|\\btomorrow\\b|\\btoday\\b', 'i')
        : /(?:(?:다다음|다음|이번|담)\s*주\s*)?(?<![가-힣])[일월화수목금토](?:요일|욜)|글피|모레|내일|오늘/;
      if ((m = line.match(rel))) c.push(at(m, en ? `${ENM[M - 1][0].toUpperCase()}${ENM[M - 1].slice(1)} ${D}` : `${M}/${D}`));
    }
    const ins = (x, pos) => { // 시간 글자가 없으면 날짜 글자 바로 뒤에 넣기
      if (pos < 0 || !wantT) return [];
      const h = +wantT.slice(0, 2), mi = +wantT.slice(3, 5), h12 = h % 12 || 12, pm = h >= 12;
      const tx = en ? `${h12}${mi ? ':' + pad(mi) : ''}${pm ? 'pm' : 'am'}` : `${pm ? '오후' : '오전'} ${h12}시${mi ? ` ${mi}분` : ''}`;
      const a = x.slice(0, pos), b = x.slice(pos);
      return [a + ' ' + tx + (/^\s/.test(b) || !b ? '' : ' ') + b];
    };
    for (const [x0, pos] of c) for (const x of [wkKo(x0), x0, wkEn(x0)]) {
      const tc = wantT === p.time ? [x] : timeCands(x, wantT, en) || ins(x, pos);
      for (const y of tc) if (ok(y)) return y;
    }
    return null;
  }
  // 상대 날짜를 실제 날짜로: "내일 7시 병원" → "12/24(목) 7시 병원". 며칠 뒤 메모를 다시 봐도 날짜가 맞게.
  // 반복("매주 화요일")·기간·날짜 없는 줄은 그대로. 바꾼 뒤에도 같은 날짜·시간으로 읽힐 때만 바꿔요.
  function absolutize(line, now = new Date()) {
    const tm = (line || '').match(TODO_RE), pre = tm ? tm[0] : '', body = (line || '').slice(pre.length);
    const p = parse(body, now); if (!p || p.repeat || p.end) return line;
    const en = !/[가-힣]/.test(body);
    const re = en ? new RegExp('\\b(?:(?:next|this)\\s+)?(?:' + WERE + ')\\b|\\btomorrow\\b|\\btoday\\b|\\bin\\s+\\d+\\s+days?\\b', 'i')
      : /(?:(?:다다음|다음|이번|담)\s*주\s*)?(?<![가-힣])[일월화수목금토](?:요일|욜)|내일\s*모레|글피|모레|내일|오늘|\d+\s*일\s*(?:후|뒤)/;
    const m = body.match(re); if (!m) return line;
    const T = fromYmd(p.date), M = T.getMonth() + 1, D = T.getDate();
    const yr = T.getFullYear() !== now.getFullYear() ? (en ? `, ${T.getFullYear()}` : '') : '';
    const rep = en ? `${ENM[M - 1][0].toUpperCase()}${ENM[M - 1].slice(1)} ${D}${yr}` : `${T.getFullYear() !== now.getFullYear() ? T.getFullYear() + '/' : ''}${M}/${D}(${KOW[T.getDay()]})`;
    const x = body.slice(0, m.index) + rep + body.slice(m.index + m[0].length);
    const q = parse(x, now);
    return q && q.date === p.date && q.time === p.time && !q.repeat ? pre + x : line;
  }
  // 메모 한 개 읽기: 일정 목록을 돌려줘요. 한 메모 안에서 날짜만 있는 줄("부부 모임 17일")과
  // 시간만 있는 줄("장소: Kyoto 7시")은 한 일정으로 묶어요 (날짜 줄에 가장 가까운 시간 줄 하나).
  //   key   : 일정 열쇠. 혼자면 줄 hash, 묶이면 "날짜줄hash+시간줄hash"
  //   li/ti : 날짜(주) 줄 번호 / 묶인 시간 줄 번호(-1)
  //   when  : 날짜는 날짜 줄, 시간은 시간 줄에서
  //   parts : [{ i, text }] 일정에 속한 줄을 날짜·시간 글자를 빼고 (빈 글자면 '')
  function readNote(text, now = new Date()) {
    const lines = (text || '').split('\n'), rs = lines.map(l => read(l, now));
    const isEv = i => rs[i].when && !rs[i].todo;
    const D = [], T = [];
    rs.forEach((r, i) => { if (!isEv(i)) return; const w = r.when;
      if (w.tonly) T.push(i); else if (!w.time && !w.end) D.push(i); });
    const pair = new Map(), used = new Set();
    for (const t of T) {
      let best = -1;
      for (const d of D) if (!pair.has(d) && (best < 0 || Math.abs(d - t) < Math.abs(best - t) || (Math.abs(d - t) === Math.abs(best - t) && d < t))) best = d;
      if (best >= 0) { pair.set(best, t); used.add(t); }
    }
    const out = [];
    rs.forEach((r, i) => {
      if (!isEv(i) || used.has(i)) return;
      const t = pair.has(i) ? pair.get(i) : -1;
      const w = t < 0 ? r.when : { ...r.when, time: rs[t].when.time, spans: [...r.when.spans] };
      const parts = [{ i, text: strip_(lines[i], r.when) }];
      if (t >= 0) parts.push({ i: t, text: strip_(lines[t], rs[t].when) });
      parts.sort((a, b) => a.i - b.i);
      const own = t < 0 ? r.title : (parts.map(x => x.text).find(Boolean) || [...r.people, ...rs[t].people].join(' ') || '일정');
      const uniq = a => [...new Set(a)];
      out.push({ key: t < 0 ? hash(lines[i]) : hash(lines[i]) + '+' + hash(lines[t]), li: i, ti: t, when: w, title: own,
        tags: uniq([...r.tags, ...(t < 0 ? [] : rs[t].tags)]), people: uniq([...r.people, ...(t < 0 ? [] : rs[t].people)]), parts });
    });
    return out;
  }
  return { read, readNote, absolutize, parse, moveDate, title: title_, tags, people, hash, Repeat, ymd, fromYmd, sod, addDays, pad, TODO_RE };
})();
if (typeof module !== 'undefined') module.exports = MK;
