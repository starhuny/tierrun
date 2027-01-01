// 좌석·적립률 독립 규칙 확인: node scripts/cabin-test.mjs
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.location ??= { search: '' };
globalThis.document ??= { documentElement: {} };
import assert from 'node:assert/strict';
const { suggestFor, cabinNeedsCheck, pinRate } = await import('../src/cabin.js');
const { earnedMiles } = await import('../src/core.js');
const { emFor } = await import('../src/krisflyer.js');
const { paMilesFor } = await import('../src/parata.js');
const { readFlighty } = await import('../src/flighty.js');

// 추천
assert.deepEqual(suggestFor({ airline: 'KE', cls: 'J', from: 'ICN', to: 'LAX' }), { cabin: 'C', rate: 135 });
assert.deepEqual(suggestFor({ airline: 'KE', cls: 'W', from: 'GMP', to: 'CJU' }), { cabin: 'Y', rate: 0 });
assert.deepEqual(suggestFor({ airline: 'MU', cls: 'J', from: 'PVG', to: 'ICN' }), { cabin: 'C', rate: null });
assert.equal(suggestFor({ airline: 'DL', cls: 'J' }), null);
assert.deepEqual(suggestFor({ airline: 'SQ', cls: 'Z', program: 'SQ' }), { cabin: 'C', rate: 150 });
assert.deepEqual(suggestFor({ airline: 'WE', cls: 'C', program: 'WE', from: 'ICN', to: 'HAN' }), { cabin: 'C', rate: 150 });
// 확인 필요
const mu = { airline: 'MU', flightNo: '2004', cls: '', credit: 'ST', cabin: 'F', rate: 130, baseMiles: 1000 };
assert.equal(cabinNeedsCheck(mu), true);
assert.equal(cabinNeedsCheck({ ...mu, cabin: 'Y' }), true);
assert.equal(cabinNeedsCheck({ ...mu, cabin: 'Y', rate: 100 }), false);
assert.equal(cabinNeedsCheck({ ...mu, cabin: 'C', cabinSrc: 'user' }), false);
assert.equal(cabinNeedsCheck({ ...mu, importedFrom: 'flighty' }), false);
assert.equal(cabinNeedsCheck({ airline: 'KE', cls: 'J', cabin: 'C', rate: 135, from: 'ICN', to: 'LAX' }), false);
assert.equal(cabinNeedsCheck({ airline: 'KE', cls: 'J', cabin: 'F', rate: 135, from: 'ICN', to: 'LAX' }), true);
// 좌석만 바꿔도 실적 그대로 (모든 좌석·프로그램)
const cases = [
  [mu, earnedMiles],
  [{ airline: 'UA', program: 'SQ', cls: 'J', cabin: 'F', rate: 100, baseMiles: 5640 }, (f) => emFor(f).em],
  [{ airline: 'UA', program: 'SQ', cls: '', cabin: 'F', rate: null, baseMiles: 5640 }, (f) => emFor(f).em],
  ...['', 'B', 'N', 'I', 'J', 'ZZ'].flatMap((cls) => [['GMP', 'CJU', 276], ['ICN', 'KIX', 525], ['ICN', 'BKK', 2286]].map(([from, to, baseMiles]) => [{ airline: 'WE', program: 'WE', cls, cabin: 'Y', rate: 100, from, to, baseMiles }, (f) => paMilesFor(f).mi])),
];
for (const [f, miles] of cases) for (const cabin of ['Y', 'W', 'C', 'F']) assert.equal(miles({ ...pinRate(f), cabin, cabinSrc: 'user' }), miles(f), JSON.stringify(f) + cabin);
// Flighty 좌석은 근거 있음
const r = readFlighty('Date,Airline,Flight,From,To,Cabin Class\n2026-10-01,CES,2004,PVG,ICN,FIRST\n', []);
if (r.rows[0]) assert.equal(r.rows[0].flight.cabinSrc, 'import');
console.log('좌석·적립률 테스트 통과');
