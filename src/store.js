import { t } from './i18n.js';
import { FIREBASE_CONFIG } from './firebaseConfig.js';

// 저장소 어댑터
//  - artifact : Claude 아티팩트로 열렸을 때 (계정별 비공개 저장 + Claude AI)
//  - firebase : 배포 버전 (구글 로그인 + Firestore)
//  - local    : 위 둘이 없을 때 이 브라우저에만 저장
export const EMPTY_STATE = { profile: null, flights: [], trips: {}, stays: [] };
const LS_KEY = 'tierrun:v1';
const clean = (s) => JSON.parse(JSON.stringify({ profile: s.profile ?? null, flights: s.flights ?? [], trips: s.trips ?? {}, stays: s.stays ?? [] }));

function localAdapter(noteKey) {
  return {
    mode: 'local',
    get note() { return t(noteKey); },
    user: null,
    async load() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        return raw ? { ...EMPTY_STATE, ...JSON.parse(raw) } : { ...EMPTY_STATE };
      } catch {
        return { ...EMPTY_STATE };
      }
    },
    async save(state) {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(clean(state)));
      } catch {
        /* 저장 불가 환경 */
      }
    },
  };
}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
}

async function artifactAdapter() {
  const db = await withTimeout(window.claude.use('db'), 10000);
  const user = await withTimeout(window.claude.use('user'), 10000);
  if (!db || !user) return null;
  const id = await user.id();
  if (!id) return null;
  let me = null;
  try {
    me = await user.me();
  } catch {
    me = null;
  }
  const ref = db.doc(`data/users/${id}/state`);
  let chain = Promise.resolve();
  let last = '';
  return {
    mode: 'artifact',
    user: { id, name: me?.name || '', photo: '' },
    async load() {
      const snap = await withTimeout(ref.get(), 10000);
      if (!snap) throw new Error(t('store.connectFail'));
      const d = snap.exists ? snap.data() : null;
      const st = d?.json ? JSON.parse(d.json) : d;
      last = st ? JSON.stringify(clean(st)) : '';
      return st ? { ...EMPTY_STATE, ...st } : { ...EMPTY_STATE };
    },
    save(state) {
      const json = JSON.stringify(clean(state));
      if (json === last) return chain;
      last = json;
      chain = chain.then(() => ref.set({ json, updatedAt: new Date().toISOString() })).catch((e) => {
        console.warn('save failed', e);
        throw e;
      });
      return chain;
    },
  };
}

async function firebaseAdapter(cfg) {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = initializeApp(cfg);
  const a = auth.getAuth(app);
  const store = fs.getFirestore(app);
  const current = await new Promise((res) => {
    const off = auth.onAuthStateChanged(a, (u) => {
      off();
      res(u);
    });
  });
  const adapter = {
    mode: 'firebase',
    user: current ? { id: current.uid, name: current.displayName || '', photo: current.photoURL || '', email: current.email || '' } : null,
    async signIn() {
      const provider = new auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const r = await auth.signInWithPopup(a, provider);
      adapter.user = { id: r.user.uid, name: r.user.displayName || '', photo: r.user.photoURL || '', email: r.user.email || '' };
      return adapter.user;
    },
    async signOut() {
      await auth.signOut(a);
      adapter.user = null;
    },
    async load() {
      if (!adapter.user) return { ...EMPTY_STATE };
      const snap = await fs.getDoc(fs.doc(store, 'users', adapter.user.id));
      const d = snap.exists() ? snap.data() : null;
      return d?.json ? { ...EMPTY_STATE, ...JSON.parse(d.json) } : { ...EMPTY_STATE };
    },
    async save(state) {
      if (!adapter.user) return;
      await fs.setDoc(fs.doc(store, 'users', adapter.user.id), { json: JSON.stringify(clean(state)), updatedAt: fs.serverTimestamp() });
    },
  };

  // 친구 기능
  //  invites/{token}  : 초대 링크 → 누구의 링크인지 {uid}
  //  friends/{a_b}    : 친구 관계 {members:[a,b], token} (a<b, 둘 중 누구나 삭제 가능)
  //  public/{uid}     : 친구에게 보여줄 요약 (등급·진행률·다가오는 항공편만). 친구만 읽기 가능
  const pairOf = (x, y) => (x < y ? [x, y] : [y, x]);
  const readPublic = async (uid) => {
    try {
      const snap = await fs.getDoc(fs.doc(store, 'public', uid));
      if (!snap.exists()) return { uid, missing: true };
      const d = snap.data();
      return { uid, ...d, updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || null };
    } catch {
      return { uid, missing: true };
    }
  };
  // 편명 → 구간 공용 기록 (누가 탔는지·날짜 없이 편명과 출발·도착 공항만, 구간별로 몇 번 저장됐는지)
  adapter.flightdb = {
    async get(code) {
      if (!adapter.user) return null;
      const snap = await fs.getDoc(fs.doc(store, 'flightdb', code));
      return snap.exists() ? snap.data() : null;
    },
    async add(code, routes) {
      if (!adapter.user || !routes.length) return;
      await fs.setDoc(fs.doc(store, 'flightdb', code), { r: Object.fromEntries(routes.map((x) => [x, fs.increment(1)])), t: fs.serverTimestamp() }, { merge: true });
    },
    // 구간별 시각 { 'LAX-ICN': '1150|1735|1|20261224' } (출발|도착|도착일|그 항공편 날짜)
    async addTimes(code, times) {
      if (!adapter.user || !Object.keys(times).length) return;
      await fs.setDoc(fs.doc(store, 'flightdb', code), { tm: times, t: fs.serverTimestamp() }, { merge: true });
    },
  };
  // 올해의 마일런 순위표: 부문별 숫자만 (이름·노선 없음)
  adapter.yir = {
    async list(year) {
      if (!adapter.user) return [];
      const snap = await fs.getDocs(fs.query(fs.collection(store, 'yir'), fs.where('y', '==', year)));
      return snap.docs.map((d) => ({ uid: d.id.split('_').slice(1).join('_'), m: d.data().m || {} }));
    },
    async put(year, m) {
      if (!adapter.user) return;
      await fs.setDoc(fs.doc(store, 'yir', `${year}_${adapter.user.id}`), { y: year, m, t: fs.serverTimestamp() });
    },
    async remove(year) {
      if (!adapter.user) return;
      await fs.deleteDoc(fs.doc(store, 'yir', `${year}_${adapter.user.id}`));
    },
  };
  // 홈 화면 위젯용 숫자: widgets/{키} (키를 아는 사람은 로그인 없이 한 건 읽기 가능)
  // 기내식 사진: photos/{id} = { uid, f(항공편 id), img(JPEG data URL), w, h, t } — 본인만 읽기·쓰기
  adapter.photos = {
    async list(flightId) {
      if (!adapter.user || !flightId) return [];
      const q = fs.query(fs.collection(store, 'photos'), fs.where('uid', '==', adapter.user.id), fs.where('f', '==', String(flightId)));
      const snap = await fs.getDocs(q);
      return snap.docs
        .map((d) => { const x = d.data(); return { id: d.id, img: x.img, w: x.w, h: x.h, t: x.t?.toMillis?.() || 0 }; })
        .sort((a, b) => a.t - b.t);
    },
    async add(flightId, p) {
      if (!adapter.user) throw new Error(t('store.needLogin'));
      const id = `${adapter.user.id.slice(0, 8)}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await fs.setDoc(fs.doc(store, 'photos', id), { uid: adapter.user.id, f: String(flightId), img: p.img, w: p.w, h: p.h, t: fs.serverTimestamp() });
      return { id, ...p, t: Date.now() };
    },
    async remove(id) {
      if (!adapter.user) return;
      await fs.deleteDoc(fs.doc(store, 'photos', id));
    },
    async removeFlight(flightId) {
      const list = await adapter.photos.list(flightId);
      await Promise.all(list.map((p) => fs.deleteDoc(fs.doc(store, 'photos', p.id))));
    },
  };
  adapter.widget = {
    async put(key, d) {
      if (!adapter.user || !key) return;
      await fs.setDoc(fs.doc(store, 'widgets', key), { uid: adapter.user.id, d, t: fs.serverTimestamp() });
    },
    async drop(key) {
      if (!adapter.user || !key) return;
      await fs.deleteDoc(fs.doc(store, 'widgets', key));
    },
  };
  adapter.social = {
    async ensureInvite(token) {
      if (!adapter.user || !token) return;
      await fs.setDoc(fs.doc(store, 'invites', token), { uid: adapter.user.id, createdAt: fs.serverTimestamp() });
    },
    async dropInvite(token) {
      if (!adapter.user || !token) return;
      try { await fs.deleteDoc(fs.doc(store, 'invites', token)); } catch { /* 이미 없음 */ }
    },
    async publish(summary) {
      if (!adapter.user) return;
      await fs.setDoc(fs.doc(store, 'public', adapter.user.id), { ...summary, updatedAt: fs.serverTimestamp() });
    },
    async list() {
      if (!adapter.user) return [];
      const me = adapter.user.id;
      const q = fs.query(fs.collection(store, 'friends'), fs.where('members', 'array-contains', me));
      const snap = await fs.getDocs(q);
      const ids = [...new Set(snap.docs.map((d) => (d.data().members || []).find((m) => m !== me)).filter(Boolean))];
      return Promise.all(ids.map(readPublic));
    },
    async join(token) {
      if (!adapter.user) throw new Error(t('store.needLogin'));
      const inv = await fs.getDoc(fs.doc(store, 'invites', token));
      if (!inv.exists()) throw new Error(t('store.inviteBad'));
      const other = inv.data().uid;
      if (other === adapter.user.id) return { self: true };
      const members = pairOf(adapter.user.id, other);
      await fs.setDoc(fs.doc(store, 'friends', members.join('_')), { members, token, createdAt: fs.serverTimestamp() });
      return readPublic(other);
    },
    async remove(uid) {
      if (!adapter.user) return;
      await fs.deleteDoc(fs.doc(store, 'friends', pairOf(adapter.user.id, uid).join('_')));
    },
  };
  return adapter;
}

export async function waitForClaude(ms = 3000) {
  const t0 = Date.now();
  while (!window.claude?.use && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 50));
  return !!window.claude?.use;
}

export async function initStore() {
  // 1) Claude 아티팩트 런타임
  if (import.meta.env.VITE_TARGET === 'artifact' || (typeof window !== 'undefined' && window.claude?.use)) {
    if (await waitForClaude()) {
      try {
        const ad = await artifactAdapter();
        if (ad) return ad;
      } catch (e) {
        console.warn(e);
      }
    }
    return localAdapter('store.noAuth');
  }
  // 2) 배포 버전: Firebase 설정이 있으면 구글 로그인
  if (import.meta.env.VITE_TARGET !== 'artifact') {
    const env = import.meta.env;
    const cfg = env.VITE_FIREBASE_API_KEY
      ? {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        }
      : FIREBASE_CONFIG;
    if (cfg?.apiKey) {
      try {
        return await firebaseAdapter(cfg);
      } catch (e) {
        console.warn('Firebase init failed', e);
      }
    }
  }
  return localAdapter('store.guest');
}

export const GUEST_KEY = 'tierrun:guest';
export function useLocalGuest() {
  return localAdapter('store.guest');
}
