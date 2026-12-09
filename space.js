// MemoKok 일정 공유(가족 공간) 모듈: 공간 붙이기/떼기, 초대 만들기/받기/참여하기를 한 곳에서 맡아요.
//
// 바꿔 끼울 수 있는 것:
//   cloud: { subscribeSpace(id, onSpace, onDocs), createSpace(uid, name, me), createInvite(sid, name, uid, inviter),
//            readInvite(code), joinSpace(sid, uid, me), leaveSpace(sid, uid), getSpaceId(uid) }
//            — 브라우저에서는 Firebase(cloud.js), 테스트에서는 가짜 서버
//   storage: { get(key), set(key, text), remove(key) }   — 대기 중인 초대 코드(mk.join)를 기억해요
//   user()      → 지금 로그인한 사용자({uid, ...}) 또는 null
//   me()        → 내 표시 이름 정보({name})
//   applyRemote(list, meta)  → 공간에서 온 메모 변경을 데이터에 합치기 (store.applyRemote를 그대로 넘기면 돼요)
//   appUrl()    → 초대 링크 앞에 붙일 주소
// 그 밖에 받는 것(안 주면 아무 일도 안 함):
//   onAttach(id)   공간에 막 들어갔을 때 — 메모에 공유 표시 입히고 저장하는 건 부르는 쪽이 해요
//   onDetach()     공간에서 나갔을 때(직접 나가거나, 쫓겨나거나) — 공유 메모 지우는 건 부르는 쪽이 해요
//   onKicked()     공간 문서가 사라졌거나 명단에서 빠져서 저절로 나가졌을 때만 (onDetach에 더해서)
//   onChange()     space나 invite 정보가 새로 와서 다시 그려야 할 때
//
// 쓰는 쪽(app.js)이 알아야 할 것:
//   sp.spaceId / sp.space / sp.invite / sp.invUrl
//   sp.attach(id)               이미 아는 공간 id로 붙어요 (로그인 뒤 서버에서 받은 id 등)
//   sp.create(name)             새 공간을 만들고 붙어요
//   sp.leave()                  공간을 나가요 (서버에 알리고 로컬 상태도 정리)
//   sp.makeInvite(fallbackName) 초대 링크를 만들어요 (space 이름이 아직 없으면 fallbackName을 써요)
//   sp.checkPending()           기억해 둔 초대 코드가 있으면 확인해요
//                               → null(없음/로그인 전) | {ok:false, reason:'invalid'|'already'|'elsewhere', invite} | {ok:true, invite}
//   sp.cancelJoin()             확인된 초대를 무시해요 (기억한 코드도 지워요)
//   sp.join()                   확인된 초대에 참여해요 → 공간 이름을 돌려줘요

export function createSpaceModule({ cloud, storage, user, me, applyRemote, appUrl, onAttach = () => {}, onDetach = () => {}, onKicked = () => {}, onChange = () => {} }) {
  let spaceId = null, space = null, invite = null, invUrl = '';

  function onSpaceDoc(sp) {
    const u = user();
    if (!sp || !u || !sp.members.includes(u.uid)) { detach(); onKicked(); return; }
    space = sp; onChange();
  }
  function attach(id) {
    spaceId = id;
    cloud.subscribeSpace(id, onSpaceDoc, applyRemote);
    onAttach(id);
  }
  function detach() {
    spaceId = null; space = null;
    onDetach();
  }
  async function create(name) {
    const u = user();
    const id = await cloud.createSpace(u.uid, name, me());
    attach(id);
    return id;
  }
  async function leave() {
    const id = spaceId; if (!id) return;
    await cloud.leaveSpace(id, user().uid);
    detach();
  }
  async function makeInvite(fallbackName) {
    const u = user();
    const code = await cloud.createInvite(spaceId, space ? space.name : fallbackName, u.uid, me().name);
    invUrl = appUrl() + '#join-' + code;
    return invUrl;
  }
  const pendingCode = () => { try { return storage.get('mk.join'); } catch (e) { return null; } };
  const clearPending = () => { try { storage.remove('mk.join'); } catch (e) {} };
  async function checkPending() {
    const code = pendingCode();
    const u = user();
    if (!code || !u) return null;
    let inv = null; try { inv = await cloud.readInvite(code); } catch (e) {}
    if (!inv) { clearPending(); invite = null; return { ok: false, reason: 'invalid' }; }
    invite = { code, ...inv };
    if (spaceId && spaceId === inv.spaceId) return { ok: false, reason: 'already', invite };
    if (spaceId) return { ok: false, reason: 'elsewhere', invite };
    return { ok: true, invite };
  }
  function cancelJoin() { invite = null; clearPending(); }
  async function join() {
    if (!invite) return null;
    const u = user();
    await cloud.joinSpace(invite.spaceId, u.uid, me());
    clearPending();
    const name = invite.spaceName; invite = null;
    try { attach(await cloud.getSpaceId(u.uid)); } catch (e) { console.error(e); }
    return name;
  }

  return {
    get spaceId() { return spaceId; },
    get space() { return space; },
    get invite() { return invite; },
    get invUrl() { return invUrl; },
    attach, detach, create, leave, makeInvite, checkPending, cancelJoin, join
  };
}
