// 일정 공유(space.js) 테스트: node tests/space.test.mjs
// 진짜 Firebase와 localStorage 대신, 메모리에서 도는 가짜 서버와 가짜 저장소를 끼워서 확인해요.
import { createSpaceModule } from '../space.js';

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get: k => m.has(k) ? m.get(k) : null, set: (k, v) => m.set(k, v), remove: k => m.delete(k), map: m };
};
const fakeCloud = () => {
  const log = [];
  const spaces = new Map(); // id -> { name, members, memberInfo }
  const invites = new Map(); // code -> { spaceId, spaceName, inviter, by }
  let nextId = 1, onSpaceCb = null, onDocsCb = null, fail = {};
  const c = {
    log, spaces, invites,
    fail(name) { fail[name] = true; },
    subscribeSpace(id, onSpace, onDocs) { log.push('subscribeSpace:' + id); onSpaceCb = onSpace; onDocsCb = onDocs; },
    pushSpaceDoc(sp) { onSpaceCb(sp); }, // 서버에서 space 문서가 바뀐 척
    async createSpace(uid, name, me) {
      if (fail.createSpace) throw new Error('createSpace fail');
      const id = 's' + (nextId++); spaces.set(id, { id, name, members: [uid], memberInfo: { [uid]: me } }); log.push('createSpace:' + id); return id;
    },
    async createInvite(sid, spaceName, uid, inviter) {
      if (fail.createInvite) throw new Error('createInvite fail');
      const code = 'CODE' + (nextId++); invites.set(code, { spaceId: sid, spaceName, inviter, by: uid }); log.push('createInvite:' + code); return code;
    },
    async readInvite(code) { return invites.get(code) || null; },
    async joinSpace(sid, uid, me) {
      if (fail.joinSpace) throw new Error('joinSpace fail');
      const sp = spaces.get(sid); sp.members.push(uid); sp.memberInfo[uid] = me; log.push('joinSpace:' + sid + ':' + uid);
    },
    async leaveSpace(sid, uid) {
      if (fail.leaveSpace) throw new Error('leaveSpace fail');
      const sp = spaces.get(sid); if (sp) sp.members = sp.members.filter(m => m !== uid); log.push('leaveSpace:' + sid + ':' + uid);
    },
    async getSpaceId(uid) { for (const sp of spaces.values()) if (sp.members.includes(uid)) return sp.id; return null; }
  };
  return c;
};

const U1 = { uid: 'u1' }, U2 = { uid: 'u2' };
let fail = 0, n = 0;
const check = (name, ok) => { n++; if (!ok) { fail++; console.log('✗ ' + name); } };

// 1) 공간 만들기 → 바로 붙음 (subscribeSpace 호출, onAttach 콜백)
{
  const cl = fakeCloud(); const attached = [];
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://memokok.pages.dev/', onAttach: id => attached.push(id) });
  const id = await sp.create('우리 가족');
  check('1. 공간이 만들어짐', cl.log.includes('createSpace:' + id));
  check('1. 바로 구독 시작', cl.log.includes('subscribeSpace:' + id));
  check('1. spaceId 반영', sp.spaceId === id);
  check('1. onAttach 호출', attached[0] === id);
}
// 2) space 문서가 오면 space 값이 채워지고 onChange 호출
{
  const cl = fakeCloud(); let changes = 0;
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/', onChange: () => changes++ });
  const id = await sp.create('우리 가족');
  cl.pushSpaceDoc({ id, name: '우리 가족', members: [U1.uid], memberInfo: { u1: { name: '종호' } } });
  check('2. space 값 반영', sp.space && sp.space.name === '우리 가족');
  check('2. onChange 호출됨', changes === 1);
}
// 3) 명단에서 빠지면(쫓겨나면) 저절로 detach + onKicked, onDetach도 호출
{
  const cl = fakeCloud(); let kicked = 0, detached = 0;
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/', onKicked: () => kicked++, onDetach: () => detached++ });
  const id = await sp.create('우리 가족');
  cl.pushSpaceDoc({ id, name: '우리 가족', members: [U2.uid], memberInfo: {} }); // u1이 명단에 없음
  check('3. spaceId 비워짐', sp.spaceId === null);
  check('3. space 비워짐', sp.space === null);
  check('3. onKicked 호출', kicked === 1);
  check('3. onDetach도 호출', detached === 1);
}
// 4) space 문서가 사라짐(null)도 같은 식으로 처리
{
  const cl = fakeCloud(); let kicked = 0;
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/', onKicked: () => kicked++ });
  await sp.create('우리 가족');
  cl.pushSpaceDoc(null);
  check('4. 사라진 공간도 나가진 걸로 처리', sp.spaceId === null && kicked === 1);
}
// 5) 직접 나가기: 서버에 알리고 로컬도 정리 (onDetach 호출), onKicked은 호출 안 함
{
  const cl = fakeCloud(); let kicked = 0, detached = 0;
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/', onKicked: () => kicked++, onDetach: () => detached++ });
  const id = await sp.create('우리 가족');
  await sp.leave();
  check('5. 서버에 나가기 알림', cl.log.includes('leaveSpace:' + id + ':u1'));
  check('5. spaceId 비워짐', sp.spaceId === null);
  check('5. onDetach 호출', detached === 1);
  check('5. onKicked은 호출 안 됨', kicked === 0);
}
// 6) 나가기 실패 → spaceId 그대로, 에러가 올라감
{
  const cl = fakeCloud(); cl.fail('leaveSpace');
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const id = await sp.create('우리 가족');
  let threw = false; try { await sp.leave(); } catch (e) { threw = true; }
  check('6. 실패하면 에러를 던짐', threw);
  check('6. spaceId 그대로 남음', sp.spaceId === id);
}
// 7) 초대 링크 만들기: space 이름이 있으면 그 이름, 없으면 fallback
{
  const cl = fakeCloud();
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://memokok.pages.dev/' });
  const id = await sp.create('우리 가족');
  cl.pushSpaceDoc({ id, name: '우리 가족', members: [U1.uid], memberInfo: { u1: { name: '종호' } } });
  const url = await sp.makeInvite('기본 이름');
  check('7. 링크에 join- 코드가 들어감', /#join-CODE\d+$/.test(url));
  check('7. invUrl에도 저장됨', sp.invUrl === url);
  const code = url.split('#join-')[1];
  check('7. 초대에 space 이름이 들어감(이미 만들어진 공간)', cl.invites.get(code).spaceName === '우리 가족');
}
{
  // space 문서가 아직 안 왔을 때는 fallback 이름을 써요
  const cl = fakeCloud();
  const sp = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  sp.attach('s9'); // space 문서는 아직 안 온 상태로 바로 붙임
  const url = await sp.makeInvite('기본 이름');
  const code = url.split('#join-')[1];
  check('7b. space 없으면 fallback 이름 사용', cl.invites.get(code).spaceName === '기본 이름');
}
// 8) 대기 중인 초대 확인: 코드 없음/로그인 전이면 null
{
  const sp = createSpaceModule({ cloud: fakeCloud(), storage: memStorage(), user: () => null, me: () => ({}), applyRemote: () => {}, appUrl: () => 'https://x/' });
  check('8. 코드도 없고 로그인도 안 됨 → null', await sp.checkPending() === null);
}
{
  const st = memStorage({ 'mk.join': 'ABC' });
  const sp = createSpaceModule({ cloud: fakeCloud(), storage: st, user: () => null, me: () => ({}), applyRemote: () => {}, appUrl: () => 'https://x/' });
  check('8b. 코드는 있지만 로그인 전 → null', await sp.checkPending() === null);
}
// 9) 잘못되었거나 만료된 초대 코드
{
  const st = memStorage({ 'mk.join': 'NOPE' });
  const sp = createSpaceModule({ cloud: fakeCloud(), storage: st, user: () => U1, me: () => ({}), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const r = await sp.checkPending();
  check('9. invalid로 나옴', r && r.ok === false && r.reason === 'invalid');
  check('9. 기억한 코드도 지움', st.get('mk.join') === null);
}
// 10) 이미 그 공간에 있음 / 11) 다른 공간에 있음 / 12) 바로 참여 가능
{
  const cl = fakeCloud();
  const inviter = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U2, me: () => ({ name: '아내' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const sid = await inviter.create('우리 가족');
  const code = (await inviter.makeInvite('우리 가족')).split('#join-')[1];

  // 10) 이미 그 공간 회원인 사람이 같은 초대 코드를 또 염
  const st10 = memStorage({ 'mk.join': code });
  const sp10 = createSpaceModule({ cloud: cl, storage: st10, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  sp10.attach(sid);
  const r10 = await sp10.checkPending();
  check('10. already로 나옴', r10 && r10.reason === 'already');

  // 11) 다른(엉뚱한) 공간에 이미 들어가 있는 사람
  const st11 = memStorage({ 'mk.join': code });
  const sp11 = createSpaceModule({ cloud: cl, storage: st11, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  sp11.attach('s-other');
  const r11 = await sp11.checkPending();
  check('11. elsewhere로 나옴', r11 && r11.reason === 'elsewhere');

  // 12) 공간이 없는 사람 → 바로 참여 가능
  const st12 = memStorage({ 'mk.join': code });
  const sp12 = createSpaceModule({ cloud: cl, storage: st12, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const r12 = await sp12.checkPending();
  check('12. 참여 가능으로 나옴', r12 && r12.ok === true && r12.invite.spaceId === sid);
}
// 13) 참여하기: 서버에 멤버로 들어가고, 코드 지우고, 그 공간에 붙음
{
  const cl = fakeCloud();
  const inviter = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U2, me: () => ({ name: '아내' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const sid = await inviter.create('우리 가족');
  const code = (await inviter.makeInvite('우리 가족')).split('#join-')[1];

  const st = memStorage({ 'mk.join': code });
  let attached = null;
  const sp = createSpaceModule({ cloud: cl, storage: st, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/', onAttach: id => attached = id });
  await sp.checkPending();
  const name = await sp.join();
  check('13. 공간 이름을 돌려줌', name === '우리 가족');
  check('13. 서버에 멤버로 들어감', cl.spaces.get(sid).members.includes('u1'));
  check('13. 기억한 코드 지움', st.get('mk.join') === null);
  check('13. 그 공간에 자동으로 붙음', sp.spaceId === sid && attached === sid);
}
// 14) 참여 실패(꽉 찼거나 만료) → 에러가 올라가고 붙지 않음
{
  const cl = fakeCloud(); cl.fail('joinSpace');
  const inviter = createSpaceModule({ cloud: cl, storage: memStorage(), user: () => U2, me: () => ({ name: '아내' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  const sid = await inviter.create('우리 가족');
  const code = (await inviter.makeInvite('우리 가족')).split('#join-')[1];
  const st = memStorage({ 'mk.join': code });
  const sp = createSpaceModule({ cloud: cl, storage: st, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  await sp.checkPending();
  let threw = false; try { await sp.join(); } catch (e) { threw = true; }
  check('14. 실패하면 에러를 던짐', threw);
  check('14. 붙지 않음', sp.spaceId === null);
  check('14. 기억한 코드도 그대로(재시도 가능)', st.get('mk.join') === code);
}
// 15) 초대를 무시하면(다음에) 기억한 코드도 지움
{
  const st = memStorage({ 'mk.join': 'SOMECODE' });
  const cl = fakeCloud(); cl.invites.set('SOMECODE', { spaceId: 's1', spaceName: '우리 가족', inviter: '아내', by: 'u2' });
  const sp = createSpaceModule({ cloud: cl, storage: st, user: () => U1, me: () => ({ name: '종호' }), applyRemote: () => {}, appUrl: () => 'https://x/' });
  await sp.checkPending();
  check('15. invite 값이 채워짐', sp.invite && sp.invite.code === 'SOMECODE');
  sp.cancelJoin();
  check('15. cancelJoin 후 invite 비워짐', sp.invite === null);
  check('15. 기억한 코드도 지움', st.get('mk.join') === null);
}

console.log(fail ? `${fail}/${n} 실패` : `${n}개 모두 통과`);
process.exit(fail ? 1 : 0);
