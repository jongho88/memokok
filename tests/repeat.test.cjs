// 반복 규칙(MK.Repeat) 테스트: node tests/repeat.test.cjs
// repeat.cases.json의 labels: 반복 값별 한국어·영어 이름표와 캘린더 내보내기(RRULE)
//                     occ: 일정별로 2026년 11월 1일부터 900일 동안 나타나는 날짜(앞 40개)와 기간 일정 여부
const fs = require('fs'), path = require('path');
const MK = require(path.join(__dirname, '..', 'parser.js'));
const { labels, occ } = JSON.parse(fs.readFileSync(path.join(__dirname, 'repeat.cases.json'), 'utf8'));
let fail = 0, n = 0;
const check = (name, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { fail++; console.log('✗ ' + name + '\n   기대: ' + JSON.stringify(want) + '\n   결과: ' + JSON.stringify(got)); } };
for (const l of labels) {
  check(l.repeat + ' 한국어', MK.Repeat.label(l.repeat, 'ko'), l.ko);
  check(l.repeat + ' 영어', MK.Repeat.label(l.repeat, 'en'), l.en);
  check(l.repeat + ' RRULE', 'RRULE:' + MK.Repeat.rrule(l.repeat), l.rrule);
}
const from = new Date(2026, 10, 1), days = Array.from({ length: 900 }, (_, i) => MK.addDays(from, i));
for (const o of occ) {
  const name = JSON.stringify(o.ev);
  check(name + ' 기간 여부', MK.Repeat.isRange(o.ev), o.range);
  check(name + ' 날짜', days.filter(d => MK.Repeat.occurs(o.ev, d)).map(MK.ymd).slice(0, 40), o.dates);
}
// 만들기: 숫자와 단위 → 반복 값
check('make 1주', MK.Repeat.make(1, 'w'), 'weekly');
check('make 2주', MK.Repeat.make(2, 'w'), 'biweekly');
check('make 3개월', MK.Repeat.make(3, 'm'), 'every:3:m');
check('custom 매주', MK.Repeat.custom('weekly'), null);
check('custom 3개월', MK.Repeat.custom('every:3:m'), { n: 3, u: 'm' });
console.log(fail ? `${fail}/${n} 실패` : `${n}개 모두 통과`);
process.exit(fail ? 1 : 0);
