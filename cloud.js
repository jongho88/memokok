// MemoKok cloud layer: Firebase Auth (Google/Apple) + Firestore sync, one document per note.
// Loads the Firebase SDK only when firebase-config.js is filled in.
import { firebaseConfig, appleSignIn, appUrl, kakaoJsKey } from './firebase-config.js';
export { appUrl, kakaoJsKey };

const V = '11.0.2';
const enabled = !!(firebaseConfig && firebaseConfig.apiKey);
let A = null, F = null, auth = null, db = null, unsub = null, timer = null;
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

  async signOut() { if (unsub) unsub(); lastSent.clear(); await A.signOut(auth); },

  subscribe(uid, onDocs) {
    if (unsub) unsub();
    let seenServer = false;
    unsub = F.onSnapshot(F.collection(db, 'users', uid, 'notes'), { includeMetadataChanges: true }, snap => {
      const list = snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data() }));
      for (const c of list) {
        if (c.type === 'removed') lastSent.delete(c.id);
        else lastSent.set(c.id, sig(c.data.note, c.data.ev || []));
      }
      const initialServer = !snap.metadata.fromCache && !seenServer;
      if (initialServer) seenServer = true;
      if (list.length || initialServer) onDocs(list, { initialServer, empty: snap.empty });
    }, e => console.error('sync', e));
  },

  // Push every note whose content changed since the last sync; delete documents of purged notes.
  push(S, uid, after) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!db) return;
      const byNote = {};
      for (const e of Object.values(S.ev)) (byNote[e.noteId] = byNote[e.noteId] || []).push(e);
      const batch = F.writeBatch(db);
      let n = 0;
      const ids = new Set();
      for (const note of S.notes) {
        ids.add(note.id);
        const ev = byNote[note.id] || [];
        const s = sig(note, ev);
        if (lastSent.get(note.id) === s) continue;
        note.rev = Date.now();
        batch.set(F.doc(db, 'users', uid, 'notes', note.id), clean({ note, ev, rev: note.rev }));
        lastSent.set(note.id, s);
        n++;
      }
      for (const id of [...lastSent.keys()]) if (!ids.has(id)) { batch.delete(F.doc(db, 'users', uid, 'notes', id)); lastSent.delete(id); n++; }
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
