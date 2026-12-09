// MemoKok note store: 기기 저장 + 로그인 기다리기 + 동기화를 한 곳에서 맡아요.
//
// 바꿔 끼울 수 있는 두 가지를 밖에서 받아요.
//   storage: { get(key), set(key, text), remove(key) }   — 브라우저에서는 localStorage, 테스트에서는 메모리
//   cloud:   { enabled, init(cb), subscribe(uid, cb), push(data, uid, after, spaceId), signOut(), deleteAccount() }
//            — 브라우저에서는 Firebase(cloud.js), 테스트에서는 가짜 서버
// 그 밖에 받는 것:
//   normalize(data) → 바뀐 게 있으면 true  (저장된 일정 제목을 지금 규칙으로 맞추기 등)
//   spaceId()       → 지금 들어가 있는 일정 공유 공간 id (없으면 null)
//
// 쓰는 쪽(app.js)이 알아야 할 것:
//   store.start({ onChange, onSync })  앱을 열 때 한 번. 데이터가 바뀌면 onChange(), 로그인이 확인되면 onSync(user)
//   store.data / store.user / store.ready / store.authErr
//   store.save()        기기에 저장하고, 로그인이 확인됐으면 서버에도 올려요
//   store.saveLocal()   기기에만 저장
//   store.reset(data)   데이터를 통째로 바꾸고 저장 (예시 지우기, 모두 지우기)
//   store.applyRemote(list, meta)  서버에서 온 변경을 합쳐요 (일정 공유 공간에서도 같은 걸 써요)
//   store.signOut() / store.deleteAccount()
//
// 시작 순서:
//   1) 지난번에 로그인했던 계정을 기억하고 있으면, 로그인 확인을 기다리지 않고 기기에 저장된 메모를 바로 열어요.
//      확인이 끝나기 전에는 서버로 올리지 않아요.
//   2) 같은 계정으로 확인되면 동기화를 시작해요. 다른 계정이면 그 계정 메모로 다시 열어요.
//   3) 로그아웃 상태로 확인되면 기억을 지우고 로그인 화면으로 가요.
//   4) 인터넷이 안 돼서 확인을 못 하면, 기기에 저장된 메모를 그대로 써요.

const LAST_USER = 'memokok.lastUser';
const keyOf = u => 'memokok.v1.' + (u ? u.uid : 'local');
const empty = () => ({ notes: [], ev: {}, skin: 'auto', sample: false, seeded: true });
const KEEP_TRASH_MS = 30 * 864e5;

export function browserStorage(ls = globalThis.localStorage) {
  return {
    get: k => { try { return ls.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { ls.setItem(k, v); } catch (e) {} },
    remove: k => { try { ls.removeItem(k); } catch (e) {} }
  };
}

export function createStore({ storage, cloud, normalize = () => false, spaceId = () => null, now = () => Date.now() }) {
  let data = null, user = null, ready = false, authErr = '', pending = false, key = keyOf(null);
  let onChange = () => {}, onSync = () => {};

  const readJSON = k => { try { const r = storage.get(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } };
  const saveLocal = () => storage.set(key, JSON.stringify(data));

  function open(u) {
    user = u; ready = true; key = keyOf(u);
    data = readJSON(key);
    if (!data || !data.notes) data = empty();
    const cut = now() - KEEP_TRASH_MS;
    data.notes = data.notes.filter(n => !n.del || n.del > cut);
    if (normalize(data)) saveLocal();
    onChange();
  }
  function startSync(u) {
    cloud.subscribe(u.uid, (list, meta) => store.applyRemote(list, meta));
    onSync(u);
  }

  const store = {
    get data() { return data; },
    get user() { return user; },
    get ready() { return ready; },
    get authErr() { return authErr; },

    start(cb = {}) {
      onChange = cb.onChange || onChange; onSync = cb.onSync || onSync;
      if (!cloud.enabled) { open(null); return; }
      const last = readJSON(LAST_USER);
      if (last && last.uid) { pending = true; open(last); }
      else { data = { notes: [], ev: {}, skin: 'auto' }; onChange(); }
      cloud.init((u, err) => {
        if (u) {
          storage.set(LAST_USER, JSON.stringify(u));
          const same = pending && user && user.uid === u.uid;
          pending = false;
          if (same) { user = u; onChange(); } else open(u);
          startSync(u);
        } else if (err && pending) {
          // 인터넷이 안 될 때는 기기에 저장된 메모를 그대로 써요
        } else {
          pending = false; user = null; ready = true; authErr = err || authErr;
          storage.remove(LAST_USER);
          onChange();
        }
      });
    },

    saveLocal,
    save() { saveLocal(); if (user && !pending) cloud.push(data, user.uid, saveLocal, spaceId()); },
    reset(next) { data = next; store.save(); return data; },
    setAuthErr(msg) { authErr = msg; },

    applyRemote(list, meta) {
      let changed = false;
      const fromSpace = meta.src === 's';
      const dropEv = id => { for (const e of Object.values(data.ev)) if (e.noteId === id) delete data.ev[e.id]; };
      for (const c of list) {
        const loc = data.notes.find(n => n.id === c.id);
        if (c.type === 'removed') {
          if (loc && !!loc.shared === fromSpace) { data.notes = data.notes.filter(n => n.id !== c.id); dropEv(c.id); changed = true; }
          continue;
        }
        const r = c.data;
        if (!loc || (r.rev || 0) > (loc.rev || 0)) {
          if (loc) data.notes = data.notes.filter(n => n.id !== c.id);
          const note = r.note; if (fromSpace) { note.shared = true; if (!note.by) note.by = r.by; }
          data.notes.push(note); dropEv(c.id); for (const e of r.ev || []) data.ev[e.id] = e; changed = true;
        }
      }
      if (meta.initialServer) store.save();
      if (changed) { normalize(data); saveLocal(); onChange(); }
    },

    signOut() { storage.remove(LAST_USER); return cloud.signOut(); },
    deleteAccount() { return cloud.deleteAccount().then(() => { storage.remove(key); storage.remove(LAST_USER); }); }
  };
  return store;
}
