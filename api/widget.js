// Vercel 서버 함수: GET /api/widget?k=<위젯 키> → 모닝캄 셀렉트 유지 실적 숫자만 (로그인 없이 홈 화면 위젯이 읽음)
// Firestore widgets/{키} 문서를 읽어서 d(숫자) 부분만 돌려줌. 소유자 id 등은 내보내지 않음
import { FIREBASE_CONFIG } from '../src/firebaseConfig.js';

const KEY = /^[a-z0-9]{24}$/;
const NUMS = ['miles', 'plan', 'points', 'planPoints', 'goalMiles', 'goalPoints'];
const DATES = ['periodStart', 'periodEnd'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const k = String(req.query?.k || '');
  if (!KEY.test(k)) return res.status(400).json({ error: 'bad key' });
  const project = process.env.VITE_FIREBASE_PROJECT_ID || FIREBASE_CONFIG.projectId;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/widgets/${k}`);
    if (r.status === 404 || r.status === 403) return res.status(404).json({ error: 'not found' });
    if (!r.ok) throw new Error(`firestore ${r.status}`);
    const doc = await r.json();
    const f = doc.fields?.d?.mapValue?.fields || {};
    const out = { at: doc.updateTime || '' };
    for (const n of NUMS) {
      const v = f[n]?.integerValue ?? f[n]?.doubleValue;
      out[n] = v == null ? null : Number(v);
    }
    for (const n of DATES) out[n] = f[n]?.stringValue || '';
    return res.status(200).json(out);
  } catch (e) {
    console.error('widget', e);
    return res.status(502).json({ error: 'upstream' });
  }
}
