// 홈 화면 위젯용 주소: 주소를 아는 사람은 로그인 없이 읽을 수 있으므로 숫자와 기간만 담음
// (항공편·노선·운임·이름은 넣지 않음)
const ABC = 'abcdefghijkmnpqrstuvwxyz23456789';
export const newWidgetKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => ABC[b % 32]).join('');
export const widgetLink = (key) => `${location.origin}/api/widget?k=${key}`;

// 셀렉트 유지 목표가 없으면(다른 등급) 숫자는 모두 null
export function buildWidget(profile, goals) {
  const g = goals?.goals?.find((x) => x.id === 'selectRetain');
  const mi = g?.options[0]?.parts[0];
  const pt = g?.options[1]?.parts[0];
  const n = (v) => (v == null ? null : Math.round(v));
  return {
    miles: n(mi?.conf), plan: n(mi?.plan), goalMiles: n(mi?.target),
    points: n(pt?.conf), planPoints: n(pt?.plan), goalPoints: n(pt?.target),
    periodStart: (g && profile?.periodStart) || '', periodEnd: (g && profile?.periodEnd) || '',
  };
}
