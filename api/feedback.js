// Vercel 서버 함수: POST /api/feedback → 문의·버그 제보를 메일로 보냄
// 환경 변수: RESEND_API_KEY (필수), FEEDBACK_TO (받는 주소, 기본 bpplefly@gmail.com), FEEDBACK_FROM (선택)
// 키가 없으면 503 → 앱이 메일 앱으로 보내기를 대신 보여 줌
const TO = process.env.FEEDBACK_TO || 'bpplefly@gmail.com';
const FROM = process.env.FEEDBACK_FROM || 'Status Wallet <onboarding@resend.dev>';
const KINDS = { bug: '버그', idea: '제안', other: '기타' };

// 같은 IP에서 10분에 5번까지 (서버 인스턴스별, 대략적인 스팸 막기)
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((x) => now - x < 600000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 5;
}
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n);
const isEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (b.website) return res.status(200).json({ ok: true }); // 봇이 채우는 숨은 칸
  const text = clip(b.text, 4000).trim();
  if (text.length < 5) return res.status(400).json({ error: 'too_short' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip)) return res.status(429).json({ error: 'too_many' });

  const kind = KINDS[b.kind] ? b.kind : 'other';
  const email = clip(b.email, 120).trim();
  const m = b.meta || {};
  const meta = [
    ['언어', clip(m.lang, 8)], ['로그인', clip(m.uid, 64) || '없음'], ['항공편 수', clip(m.flights, 8)],
    ['화면 크기', clip(m.screen, 20)], ['브라우저', clip(m.ua, 300)], ['주소', clip(m.url, 200)],
  ].map(([k, v]) => `${k}: ${v}`).join('\n');
  const body = {
    from: FROM,
    to: [TO],
    subject: `[Status Wallet ${KINDS[kind]}] ${text.split('\n')[0].slice(0, 60)}`,
    text: `${text}\n\n— 답장 받을 주소: ${email || '(없음)'}\n\n${meta}\n`,
    ...(isEmail(email) ? { reply_to: email } : {}),
  };
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      console.error('resend', r.status, j?.message || j?.name);
      return res.status(502).json({ error: 'send_failed' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('resend', e.message);
    return res.status(502).json({ error: 'send_failed' });
  }
}
