// 메모 한 개 읽기(MK.readNote) 테스트: node tests/note-reader.test.cjs
// 날짜만 있는 줄과 시간만 있는 줄은 한 일정으로 묶여요.
const path = require('path');
const MK = require(path.join(__dirname, '..', 'parser.js'));
const NOW = new Date(2026, 11, 15, 11, 50); // 2026-12-15 화요일
let fail = 0, n = 0;
const check = (text, want) => {
  n++; const got = MK.readNote(text, NOW).map(e => [e.when.date, e.when.time, e.title, e.parts.map(p => p.text)]);
  if (JSON.stringify(got) !== JSON.stringify(want)) { fail++; console.log(`✗ ${JSON.stringify(text)}\n   기대: ${JSON.stringify(want)}\n   결과: ${JSON.stringify(got)}`); }
};
// 날짜는 첫 줄, 시간은 둘째 줄 → 일정 하나
check('이종화 장로님 하고 저녁식사 부부 모임 17일\n장소: Kyoto Japanese Restaurant 7시 @이종화',
  [['2026-12-17', '19:00', '이종화 장로님 하고 저녁식사 부부 모임', ['이종화 장로님 하고 저녁식사 부부 모임', '장소: Kyoto Japanese Restaurant @이종화']]]);
// 순서가 반대여도
check('저녁 7시\n부부 모임 12월 17일', [['2026-12-17', '19:00', '부부 모임', ['', '부부 모임']]]);
// 날짜·시간이 한 줄에 다 있으면 그대로
check('주일 식사 약속 12월 20일 오전 11시\n장소: Hunan Manor', [['2026-12-20', '11:00', '주일 식사 약속', ['주일 식사 약속']]]);
// 시간이 이미 있는 날짜 줄은 묶지 않아요
check('회의 12/20 3시\n보고서 1시', [['2026-12-20', '15:00', '회의', ['회의']], ['2026-12-15', '13:00', '보고서', ['보고서']]]);
// 날짜 줄이 둘이면 시간 줄은 가까운 쪽에
check('회의 12/20\n발표 12/22\n3시', [['2026-12-20', null, '회의', ['회의']], ['2026-12-22', '15:00', '발표', ['발표', '']]]);
// 미국식 월/일/년
check('병원 2/17/2027', [['2027-02-17', null, '병원', ['병원']]]);
check('병원 2/17/27 오후 3시', [['2027-02-17', '15:00', '병원', ['병원']]]);
check('병원 2-17-2027\n치과 2.18.2027', [['2027-02-17', null, '병원', ['병원']], ['2027-02-18', null, '치과', ['치과']]]);
check('버전 1.17.55 배포', []);
// 주소의 #107, 이슈 #12 는 분류가 아니에요. 글자가 있는 #건강 은 분류예요
const tg = t => MK.tags(t);
n++; if (JSON.stringify(tg('3900 Park Ave #107, Edison, NJ 08820 X-Ray 폐')) !== '[]') { fail++; console.log('✗ 주소 #107'); }
n++; if (JSON.stringify(tg('issue #12 fix')) !== '[]') { fail++; console.log('✗ #12'); }
n++; if (JSON.stringify(tg('병원 #건강 2/17')) !== '[]') { fail++; console.log('✗ #건강 (분류 기능 없앰)'); }
n++; if (JSON.stringify(tg('A#B')) !== '[]') { fail++; console.log('✗ A#B'); }
// 상대 날짜 → 실제 날짜 (저장할 때)
for (const [a, b] of [['내일 7시 병원', '12/16(수) 7시 병원'], ['모레 회의', '12/17(목) 회의'], ['[ ] 금요일 서류 내기', '[ ] 12/18(금) 서류 내기'], ['다음주 화요일 치과', '12/22(화) 치과'], ['매주 화요일 수영', '매주 화요일 수영'], ['12/24 병원', '12/24 병원'], ['장소 7시', '장소 7시']]) {
  n++; const got = MK.absolutize(a, NOW); if (got !== b) { fail++; console.log(`✗ absolutize ${a} → ${got} (기대 ${b})`); }
}
// 네모 글자 할 일
for (const [l, d] of [['☐ 우유 사기', false], ['☑ 우유 사기', true], ['[ ] 우유', false]]) { n++; const r = MK.read(l, NOW); if (!r.todo || r.todo.done !== d || !r.title.startsWith('우유')) { fail++; console.log('✗ 네모 할 일', l, JSON.stringify(r.todo), r.title); } }
console.log(fail ? `${fail}/${n}개 실패` : `${n}개 모두 통과`);
process.exit(fail ? 1 : 0);
