// 테스트용 가짜 cloud.js: 진짜 Firebase 없이, 메모리에서 로그인+공유 공간을 흉내내요.
export const appUrl = 'https://memokok.pages.dev/';
export const kakaoJsKey = '';

const U = { uid: 'test-u1', email: 'u1@test.com', name: '종호', provider: 'google.com' };
let docsCb = null;
const spaces = new Map();
const invites = new Map();
let spaceCb = null, spaceDocsCb = null, nextId = 1;
window.__log = [];
// 테스트에서 서버 변경이 들어온 것처럼 흉내내요 (다른 메모가 바뀌어 화면이 다시 그려짐)
window.__remote = list => docsCb && docsCb(list, { src: 'u' });
// 테스트에서 "다른 사람이 만든 공간에 초대받는" 상황을 흉내내려고 미리 심어 두는 데이터
spaces.set('s-seed', { id: 's-seed', name: '아내 공간', owner: 'wife-uid', members: ['wife-uid'], memberInfo: { 'wife-uid': { name: '아내' } } });
invites.set('SEEDCODE', { spaceId: 's-seed', spaceName: '아내 공간', inviter: '아내', by: 'wife-uid' });

export const Cloud = {
  enabled: true,
  apple: false,
  async init(onUser) { window.__log.push('init'); setTimeout(() => onUser(U), 10); },
  async signIn() {},
  async signOut() { window.__log.push('signOut'); },
  subscribe(uid, cb) { docsCb = cb; window.__log.push('subscribe:' + uid); },
  async getSpaceId(uid) { for (const sp of spaces.values()) if (sp.members.includes(uid)) return sp.id; return null; },
  async createSpace(uid, name, me) {
    const id = 's' + (nextId++);
    spaces.set(id, { id, name, owner: uid, members: [uid], memberInfo: { [uid]: me } });
    window.__log.push('createSpace:' + id);
    return id;
  },
  async createInvite(sid, spaceName, uid, inviter) {
    const code = 'CODE' + (nextId++);
    invites.set(code, { spaceId: sid, spaceName, inviter, by: uid });
    window.__log.push('createInvite:' + code);
    return code;
  },
  async readInvite(code) { return invites.get(code) || null; },
  async joinSpace(sid, uid, me) {
    const sp = spaces.get(sid); sp.members.push(uid); sp.memberInfo[uid] = me;
    window.__log.push('joinSpace:' + sid + ':' + uid);
  },
  async leaveSpace(sid, uid) {
    const sp = spaces.get(sid); if (sp) sp.members = sp.members.filter(m => m !== uid);
    window.__log.push('leaveSpace:' + sid + ':' + uid);
  },
  async renameSpace(sid, name) { const sp = spaces.get(sid); if (sp) sp.name = name; },
  unsubscribeSpace() { spaceCb = null; spaceDocsCb = null; },
  subscribeSpace(sid, onSpace, onDocs) {
    spaceCb = onSpace; spaceDocsCb = onDocs;
    window.__log.push('subscribeSpace:' + sid);
    onSpace(spaces.get(sid) || null);
  },
  push() { window.__log.push('push'); },
  async deleteAccount() {}
};
window.__fakeCloudDebug = { spaces, invites, kick(sid, uid) { const sp = spaces.get(sid); if (sp) sp.members = sp.members.filter(m => m !== uid); spaceCb(sp); } };
