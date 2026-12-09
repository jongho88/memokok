// 기기 저장·로그인 기다리기·동기화(store.js) 테스트: node tests/store.test.mjs
// 진짜 Firebase와 localStorage 대신, 메모리에서 도는 가짜 서버와 가짜 저장소를 끼워서 확인해요.
import { createStore } from '../store.js';

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get: k => m.has(k) ? m.get(k) : null, set: (k, v) => m.set(k, v), remove: k => m.delete(k), map: m };
};
const fakeCloud = (enabled = true) => {
  const log = [];
  const c = {
    enabled, log, authCb: null, remoteCb: null,
    init(cb) { c.authCb = cb; log.push('init'); },
    subscribe(uid, cb) { c.remoteCb = cb; log.push('subscribe:' + uid); },
    push(data, uid, after, sid) { log.push('push:' + uid + ':' + data.notes.length + (sid ? ':' + sid : '')); },
    signOut() { log.push('signOut'); return Promise.resolve(); },
    deleteAccount() { log.push('deleteAccount'); return Promise.resolve(); }
  };
  return c;
};
const U = { uid: 'u1', name: '종호' };
const saved = (notes) => JSON.stringify({ notes, ev: {}, skin: 'auto', seeded: true });
const note = (id, text, extra = {}) => ({ id, text, c: 1, u: 1, rev: 1, ign: [], acc: [], ...extra });

let fail = 0, n = 0;
const check = (name, ok) => { n++; if (!ok) { fail++; console.log('✗ ' + name); } };

// 1) 지난번에 로그인했던 기기: 로그인 확인 전에 메모가 바로 열리고, 확인 전에는 서버로 안 올려요
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([note('a', '저장된 메모')]) });
  const cl = fakeCloud(), syncs = [];
  const s = createStore({ storage: st, cloud: cl });
  s.start({ onSync: u => syncs.push(u.uid) });
  check('1. 확인 전에 메모가 열림', s.ready && s.data.notes[0].text === '저장된 메모');
  s.data.notes.push(note('b', '대기 중에 쓴 메모')); s.save();
  check('1. 확인 전에는 서버로 안 올림', !cl.log.some(l => l.startsWith('push')));
  check('1. 대신 기기에는 저장됨', JSON.parse(st.get('memokok.v1.u1')).notes.length === 2);
  cl.authCb(U);
  check('1. 같은 계정 확인 → 동기화 시작', cl.log.includes('subscribe:u1') && syncs[0] === 'u1');
  check('1. 확인 뒤 메모 유지', s.data.notes.length === 2);
  s.save();
  check('1. 확인 뒤에는 서버로 올림', cl.log.includes('push:u1:2'));
}
// 2) 로그아웃된 상태로 확인됨: 기억을 지우고 로그인 화면
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([note('a', 'x')]) });
  const cl = fakeCloud(); const s = createStore({ storage: st, cloud: cl }); s.start();
  cl.authCb(null);
  check('2. 사용자 없음', s.user === null && s.ready);
  check('2. 기억한 계정 지움', st.get('memokok.lastUser') === null);
  check('2. 동기화 안 함', !cl.log.some(l => l.startsWith('subscribe')));
}
// 3) 인터넷이 안 됨: 기기에 저장된 메모를 그대로 씀
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([note('a', '오프라인 메모')]) });
  const cl = fakeCloud(); const s = createStore({ storage: st, cloud: cl }); s.start();
  cl.authCb(null, '서버에 연결하지 못했어요.');
  check('3. 로그인 화면으로 안 감', s.user && s.user.uid === 'u1');
  check('3. 메모 그대로', s.data.notes[0].text === '오프라인 메모');
  check('3. 기억한 계정 유지', st.get('memokok.lastUser') !== null);
}
// 4) 처음 쓰는 기기: 로그인 확인 전에는 열리지 않고, 로그인되면 그 계정 메모로 열림
{
  const st = memStorage(); const cl = fakeCloud(); const s = createStore({ storage: st, cloud: cl }); s.start();
  check('4. 확인 전에는 준비 안 됨', !s.ready);
  cl.authCb(U);
  check('4. 로그인 뒤 열림', s.ready && s.user.uid === 'u1' && s.data.notes.length === 0);
  check('4. 계정 기억', JSON.parse(st.get('memokok.lastUser')).uid === 'u1');
  check('4. 동기화 시작', cl.log.includes('subscribe:u1'));
}
// 5) 다른 계정으로 확인됨: 그 계정 메모로 다시 열림
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([note('a', 'u1 메모')]), 'memokok.v1.u2': saved([note('z', 'u2 메모')]) });
  const cl = fakeCloud(); const s = createStore({ storage: st, cloud: cl }); s.start();
  cl.authCb({ uid: 'u2' });
  check('5. u2 메모로 바뀜', s.data.notes[0].text === 'u2 메모');
}
// 6) 서버에서 온 변경 합치기: 새 메모, 더 새 버전, 삭제
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([note('a', '옛 글', { rev: 1 }), note('d', '지울 글')]) });
  const cl = fakeCloud(); let changes = 0;
  const s = createStore({ storage: st, cloud: cl }); s.start({ onChange: () => changes++ }); cl.authCb(U);
  const before = changes;
  cl.remoteCb([
    { id: 'a', data: { rev: 2, note: note('a', '새 글', { rev: 2 }), ev: [] } },
    { id: 'n', data: { rev: 1, note: note('n', '다른 기기에서 쓴 글'), ev: [{ id: 'n:1', noteId: 'n' }] } },
    { id: 'd', type: 'removed' }
  ], { src: 'u' });
  check('6. 더 새 버전으로 바뀜', s.data.notes.find(x => x.id === 'a').text === '새 글');
  check('6. 새 메모 추가', s.data.notes.some(x => x.id === 'n') && s.data.ev['n:1']);
  check('6. 삭제 반영', !s.data.notes.some(x => x.id === 'd'));
  check('6. 화면 다시 그림', changes > before);
  check('6. 기기에도 저장', JSON.parse(st.get('memokok.v1.u1')).notes.length === 2);
  cl.remoteCb([{ id: 'a', data: { rev: 1, note: note('a', '더 옛 글', { rev: 1 }) } }], { src: 'u' });
  check('6. 옛 버전은 무시', s.data.notes.find(x => x.id === 'a').text === '새 글');
}
// 7) 30일 넘은 휴지통은 열 때 비움
{
  const old = Date.now() - 31 * 864e5, recent = Date.now() - 2 * 864e5;
  const st = memStorage({ 'memokok.v1.local': saved([note('o', '오래된 휴지통', { del: old }), note('r', '최근 휴지통', { del: recent }), note('k', '살아있음')]) });
  const s = createStore({ storage: st, cloud: fakeCloud(false) }); s.start();
  check('7. 서버 없이 바로 열림', s.ready && s.user === null);
  check('7. 30일 지난 것만 비움', s.data.notes.map(x => x.id).join() === 'r,k');
}
// 8) 로그아웃·계정 삭제는 기억을 지움
{
  const st = memStorage({ 'memokok.lastUser': JSON.stringify(U), 'memokok.v1.u1': saved([]) });
  const cl = fakeCloud(); const s = createStore({ storage: st, cloud: cl }); s.start(); cl.authCb(U);
  await s.deleteAccount();
  check('8. 계정 삭제 → 기기 메모와 기억 지움', st.get('memokok.v1.u1') === null && st.get('memokok.lastUser') === null);
  const st2 = memStorage({ 'memokok.lastUser': JSON.stringify(U) }); const s2 = createStore({ storage: st2, cloud: fakeCloud() });
  await s2.signOut();
  check('8. 로그아웃 → 기억 지움', st2.get('memokok.lastUser') === null);
}
console.log(fail ? `${fail}/${n} 실패` : `${n}개 모두 통과`);
process.exit(fail ? 1 : 0);
