// Gemini 호출 공통: 모델이 내려가면(“no longer available”, 404) 다음 모델로 자동 전환
// GEMINI_MODEL 환경 변수가 있으면 그걸 먼저 씀. 오류 문구에 새 모델 이름이 있으면 그것도 시도
// 새 모델이 몰려 느리면 7초 만에 다음(가벼운) 모델로
const FALLBACK = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
let good = null; // 이 인스턴스에서 마지막으로 성공한 모델
export const trace = [];

// 잠깐 몰린 것(과부하·한도)도 다른 모델로 넘어감
const busy = (status, msg) => [429, 500, 503].includes(status) || /high demand|overloaded|unavailable|try again|exhausted/i.test(msg || '');
const gone = (status, msg) => status === 404 || /no longer available|not found|is not supported|deprecated/i.test(msg || '');

export async function geminiCall(body, { budget = 24000, each = 7000 } = {}) {
  const t0 = Date.now();
  trace.length = 0;
  const tried = new Set();
  const queue = [good, process.env.GEMINI_MODEL, ...FALLBACK].filter(Boolean);
  let last = null;
  while (queue.length) {
    const model = queue.shift();
    if (tried.has(model)) continue;
    tried.add(model);
    const left = budget - (Date.now() - t0);
    if (left < 1500) break;
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), Math.min(each, left));
    const t1 = Date.now();
    let r, d;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify(body),
      });
      d = await r.json().catch(() => ({}));
    } catch (e) {
      trace.push({ model, err: e.name === 'AbortError' ? 'timeout' : String(e.message || e), ms: Date.now() - t1 });
      last = new Error('AI 응답이 늦어요. 잠시 후 다시 시도해 주세요.');
      continue;
    } finally {
      clearTimeout(tm);
    }
    trace.push({ model, status: r.status, ms: Date.now() - t1, msg: r.ok ? '' : String(d?.error?.message || '').slice(0, 80) });
    if (r.ok) { good = model; return d; }
    const msg = d?.error?.message || `gemini ${r.status}`;
    last = new Error(msg);
    if (!gone(r.status, msg) && !busy(r.status, msg)) throw last;
    // 오류 문구가 알려 주는 새 모델 (예: "use models/gemini-3.8-flash")
    for (const m of [...msg.matchAll(/models\/(gemini-[a-z0-9.-]*[a-z0-9])/gi)].map((x) => x[1])) if (m !== model) queue.unshift(m);
  }
  throw last || new Error('gemini error');
}

export const geminiModel = () => good;
export const geminiText = (d) => d?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
