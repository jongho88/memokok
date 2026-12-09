// 메모 한 줄 읽기(MK.read) 테스트: node tests/line-reader.test.cjs
// 기준 날짜는 2026년 12월 8일(화) 오전 10시예요. 예문은 line-reader.cases.json에 있어요.
const fs = require('fs'), path = require('path');
const MK = require(path.join(__dirname, '..', 'parser.js'));
const { now, cases } = JSON.parse(fs.readFileSync(path.join(__dirname, 'line-reader.cases.json'), 'utf8'));
const at = new Date(now);
const pick = r => ({
  todo: r.todo,
  when: r.when && { date: r.when.date, end: r.when.end, time: r.when.time, repeat: r.when.repeat, amb: r.when.amb, kind: r.when.kind },
  title: r.title, body: r.body, tags: r.tags, people: r.people
});
let fail = 0;
for (const c of cases) {
  const got = JSON.stringify(pick(MK.read(c.line, at))), want = JSON.stringify(pick(c));
  if (got !== want) { fail++; console.log('✗ ' + c.line + '\n   기대: ' + want + '\n   결과: ' + got); }
}
console.log(fail ? `${fail}/${cases.length} 실패` : `${cases.length}개 모두 통과`);
process.exit(fail ? 1 : 0);
