// 번역 누락 검사: node scripts/i18n-check.mjs
//  - 한국어(기준)에만 있고 en/ja에 없는 키, 반대로 ko에 없는 남는 키를 보여 줌
import ko from '../src/locales/ko.js';
import en from '../src/locales/en.js';
import ja from '../src/locales/ja.js';
let bad = 0;
for (const [id, d] of Object.entries({ en, ja })) {
  const miss = Object.keys(ko).filter((k) => !(k in d));
  const extra = Object.keys(d).filter((k) => !(k in ko));
  if (miss.length) { bad += miss.length; console.log(`${id}: 없는 키 ${miss.length}개\n  ${miss.join('\n  ')}`); }
  if (extra.length) console.log(`${id}: ko에 없는 키 ${extra.length}개\n  ${extra.join('\n  ')}`);
}
console.log(bad ? `누락 ${bad}개` : `모두 채워짐 (키 ${Object.keys(ko).length}개)`);


// t()를 쓰는 파일에서 t라는 지역 변수를 만들면 번역 함수가 가려져서 오류가 남 → 찾아서 알려 줌
import { readFileSync, readdirSync } from 'node:fs';
const shadow = /(?:\b(?:const|let|var)\s+t\b|for\s*\(\s*const\s+t\s+of|\(\s*t\s*\)\s*=>|\(\s*t\s*,|,\s*t\s*\)\s*=>|\[\s*[\w$]+\s*,\s*t\s*\]\s*\)\s*=>)/;
for (const f of readdirSync(new URL('../src/', import.meta.url))) {
  if (!/\.(js|jsx)$/.test(f)) continue;
  const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  if (!/import \{[^}]*\bt\b(?!\s+as)[^}]*\} from '\.\/i18n\.js'/.test(src)) continue;
  src.split('\n').forEach((l, i) => { if (shadow.test(l) && !/^\s*\/\//.test(l)) console.log(`가림 주의 ${f}:${i + 1}: ${l.trim().slice(0, 100)}`); });
}
process.exitCode = bad ? 1 : 0;
