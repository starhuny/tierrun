export const config = { maxDuration: 30 };
import { geminiCall, geminiText } from './_gemini.js';
// Vercel 서버 함수: POST /api/ai  { prompt } → { json }
// 환경 변수: GEMINI_API_KEY (권장, Google AI Studio에서 발급) 또는 ANTHROPIC_API_KEY
// 선택: GEMINI_MODEL (없으면 _gemini.js의 순서대로, 내려간 모델은 자동으로 건너뜀), ANTHROPIC_MODEL (기본 claude-haiku-5-5)
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { prompt } = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (!prompt || prompt.length > 20000) return res.status(400).json({ error: 'bad prompt' });
  try {
    if (process.env.GEMINI_API_KEY) {
      let d;
      try {
        d = await geminiCall({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        });
      } catch (e) {
        return res.status(502).json({ error: String(e?.message || e) });
      }
      const text = geminiText(d);
      return res.status(200).json({ json: text });
    }
    if (process.env.ANTHROPIC_API_KEY) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }),
      });
      const d = await r.json();
      if (!r.ok) return res.status(502).json({ error: d?.error?.message || 'anthropic error' });
      return res.status(200).json({ json: d?.content?.map((c) => c.text || '').join('') || '' });
    }
    return res.status(501).json({ error: 'AI 키가 설정되지 않았어요 (GEMINI_API_KEY 또는 ANTHROPIC_API_KEY)' });
  } catch (e) {
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
