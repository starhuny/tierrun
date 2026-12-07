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
process.exit(bad ? 1 : 0);
