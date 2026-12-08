// MemoKok cloud layer: Firebase Auth (Google/Apple) + Firestore sync, one document per note.
// Loads the Firebase SDK only when firebase-config.js is filled in.
import { firebaseConfig, appleSignIn, appUrl, kakaoJsKey } from './firebase-config.js';
export { appUrl, kakaoJsKey };

const V = '11.0.2';
const enabled = !!(firebaseConfig && firebaseConfig.apiKey);
let A = null, F = null, auth = null, db = null, unsub = null, unsubSpace = null, unsubSpaceNotes = null, timer = null;
const lastSent = new Map();

const clean = x => JSON.parse(JSON.stringify(x));
const sig = (note, ev) => JSON.stringify([{ ...note, rev: 0 }, [...ev].sort((a, b) => a.id.localeCompare(b.id))]);

async function load() {
  if (A) return;
  const [app, a, f] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  A = a; F = f;
  const fb = app.initializeApp(firebaseConfig);
  auth = a.getAuth(fb);
  auth.languageCode = 'ko';
  try {
    db = f.initializeFirestore(fb, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }) });
  } catch (e) {
    db = f.getFirestore(fb);
  }
}

function provider(kind) {
  if (kind === 'apple') { const p = new A.OAuthProvider('apple.com'); p.addScope('email'); p.addScope('name'); p.setCustomParameters({ locale: 'ko' }); return p; }
  const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p;
}

export const Cloud = {
  enabled,
  apple: appleSignIn,

  async init(onUser) {
    try {
      await load();
      A.getRedirectResult(auth).catch(() => {});
      A.onAuthStateChanged(auth, u => onUser(u ? { uid: u.uid, email: u.email, name: u.displayName, provider: (u.providerData[0] || {}).providerId } : null));
    } catch (e) {
      console.error(e);
      onUser(null, '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
  },

  async signIn(kind) {
    await load();
    const p = provider(kind);
    try {
      await A.signInWithPopup(auth, p);
    } catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return A.signInWithRedirect(auth, p);
      if (e.code === 'auth/popup-closed-by-user') return;
      throw e;
    }
  },

  async signOut() { if (unsub) unsub(); this.unsubscribeSpace(); lastSent.clear(); await A.signOut(auth); },

  subscribe(uid, onDocs) {
    if (unsub) unsub();
    let seenServer = false;
    unsub = F.onSnapshot(F.collection(db, 'users', uid, 'notes'), { includeMetadataChanges: true }, snap => {
      const list = snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data() }));
      for (const c of list) {
        if (c.type === 'removed') lastSent.delete('u:' + c.id);
        else lastSent.set('u:' + c.id, sig(c.data.note, c.data.ev || []));
      }
      const initialServer = !snap.metadata.fromCache && !seenServer;
      if (initialServer) seenServer = true;
      if (list.length || initialServer) onDocs(list, { initialServer, empty: snap.empty, src: 'u' });
    }, e => console.error('sync', e));
  },

  /* ---------- shared family space ---------- */
  async getSpaceId(uid) {
    try { const d = await F.getDoc(F.doc(db, 'users', uid, 'meta', 'space')); return d.exists() ? d.data().spaceId : null; } catch (e) { console.error(e); return null; }
  },
  async createSpace(uid, name, me) {
    const ref = F.doc(F.collection(db, 'spaces'));
    await F.setDoc(ref, { name, owner: uid, members: [uid], memberInfo: { [uid]: me }, created: Date.now() });
    await F.setDoc(F.doc(db, 'users', uid, 'meta', 'space'), { spaceId: ref.id });
    return ref.id;
  },
  async createInvite(sid, spaceName, uid, inviter) {
    const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rnd = crypto.getRandomValues(new Uint8Array(10));
    const code = [...rnd].map(x => AB[x % AB.length]).join('');
    await F.setDoc(F.doc(db, 'invites', code), { spaceId: sid, spaceName, inviter, by: uid, created: Date.now() });
    return code;
  },
  async readInvite(code) {
    const d = await F.getDoc(F.doc(db, 'invites', code));
    return d.exists() ? d.data() : null;
  },
  async joinSpace(sid, uid, me) {
    await F.updateDoc(F.doc(db, 'spaces', sid), { members: F.arrayUnion(uid), ['memberInfo.' + uid]: me });
    await F.setDoc(F.doc(db, 'users', uid, 'meta', 'space'), { spaceId: sid });
  },
  async leaveSpace(sid, uid) {
    this.unsubscribeSpace();
    for (const k of [...lastSent.keys()]) if (k.startsWith('s:')) lastSent.delete(k);
    try { await F.updateDoc(F.doc(db, 'spaces', sid), { members: F.arrayRemove(uid), ['memberInfo.' + uid]: F.deleteField() }); } catch (e) { console.error(e); }
    await F.deleteDoc(F.doc(db, 'users', uid, 'meta', 'space'));
  },
  async renameSpace(sid, name) { await F.updateDoc(F.doc(db, 'spaces', sid), { name }); },
  unsubscribeSpace() { if (unsubSpace) unsubSpace(); if (unsubSpaceNotes) unsubSpaceNotes(); unsubSpace = unsubSpaceNotes = null; },
  subscribeSpace(sid, onSpace, onDocs) {
    this.unsubscribeSpace();
    unsubSpace = F.onSnapshot(F.doc(db, 'spaces', sid), d => onSpace(d.exists() ? { id: d.id, ...d.data() } : null), e => { console.error('space', e); onSpace(null); });
    let seenServer = false;
    unsubSpaceNotes = F.onSnapshot(F.collection(db, 'spaces', sid, 'notes'), { includeMetadataChanges: true }, snap => {
      const list = snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data() }));
      for (const c of list) {
        if (c.type === 'removed') lastSent.delete('s:' + c.id);
        else lastSent.set('s:' + c.id, sig(c.data.note, c.data.ev || []));
      }
      const initialServer = !snap.metadata.fromCache && !seenServer;
      if (initialServer) seenServer = true;
      if (list.length || initialServer) onDocs(list, { initialServer, empty: snap.empty, src: 's' });
    }, e => console.error('space notes', e));
  },

  // Push every note whose content changed since the last sync; delete documents of purged notes.
  push(S, uid, after, sid) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!db) return;
      const byNote = {};
      for (const e of Object.values(S.ev)) (byNote[e.noteId] = byNote[e.noteId] || []).push(e);
      const batch = F.writeBatch(db);
      let n = 0;
      const ids = new Set();
      const pathOf = k => k.startsWith('s:') ? ['spaces', sid, 'notes', k.slice(2)] : ['users', uid, 'notes', k.slice(2)];
      for (const note of S.notes) {
        if (note.shared && !sid) { ids.add('s:' + note.id); continue; }
        const k = (note.shared ? 's:' : 'u:') + note.id;
        ids.add(k);
        const ev = byNote[note.id] || [];
        const s = sig(note, ev);
        if (lastSent.get(k) === s) continue;
        note.rev = Date.now();
        batch.set(F.doc(db, ...pathOf(k)), clean({ note, ev, rev: note.rev, by: note.by || uid }));
        lastSent.set(k, s);
        n++;
      }
      for (const k of [...lastSent.keys()]) if (!ids.has(k)) { if (k.startsWith('u:') || sid) batch.delete(F.doc(db, ...pathOf(k))); lastSent.delete(k); n++; }
      if (n) { try { await batch.commit(); } catch (e) { console.error('push', e); } if (after) after(); }
    }, 400);
  },

  async deleteAccount() {
    const u = auth.currentUser; if (!u) return;
    if (unsub) unsub();
    const snap = await F.getDocs(F.collection(db, 'users', u.uid, 'notes'));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const b = F.writeBatch(db);
      docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
      await b.commit();
    }
    try {
      await A.deleteUser(u);
    } catch (e) {
      if (e.code !== 'auth/requires-recent-login') throw e;
      const kind = (u.providerData[0] || {}).providerId === 'apple.com' ? 'apple' : 'google';
      await A.reauthenticateWithPopup(u, provider(kind));
      await A.deleteUser(u);
    }
    lastSent.clear();
  }
};
