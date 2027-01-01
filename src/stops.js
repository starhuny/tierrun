// 기착지: 한 편명으로 중간 공항에 들렀다 가는 항공편 (갈아타지 않음, 적립·횟수는 한 편)
//  - f.via: 'HFE' 직접 넣음 · '' 기착 없음(직접 지움) · 없음(undefined) = 아래 표에서 찾음
import { findAirport } from './airports.js';

// 확인된 기착편 (편명: 출발-기착-도착)
const KNOWN = {
  MU5489: 'HRB-HFE-KMG', // 2027-01 확인: 하얼빈→허페이, 허페이→쿤밍 구간이 같은 편명
};
const codeOf = (f) => `${String(f.airline || '').toUpperCase()}${String(f.flightNo || '').replace(/\D/g, '').replace(/^0+(?=\d)/, '')}`;
const known = (f) => (KNOWN[codeOf(f)] || '').split('-');

export function viaOf(f) {
  if (f.via != null) return f.via !== f.from && f.via !== f.to ? f.via : '';
  const [a, v, b] = known(f);
  return v && a === f.from && b === f.to ? v : '';
}
// 지도에 그릴 공항 순서
export const pathOf = (f) => [f.from, viaOf(f), f.to].filter(Boolean).map(findAirport);

// 편명 조회용: 표에 있으면 이어지는 구간 둘
export function knownLegs(airline, flightNo) {
  const [a, v, b] = known({ airline, flightNo });
  return v ? [{ from: a, to: v }, { from: v, to: b }] : [];
}
// 이어지는 두 구간(A→B, B→C)이면 전 구간 선택지 하나를 만듦
export function throughLeg(legs) {
  if (legs.length !== 2) return null;
  const [x, y] = legs;
  return x.to === y.from && x.from !== y.to ? { from: x.from, to: y.to, via: x.to } : null;
}
