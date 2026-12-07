// 한 번 닫으면 다시 안 보이는 안내 (계정 profile.hints 와 이 기기 저장값 둘 다 씀)
const KEY = 'tierrun:hints';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export const localHint = (k) => !!read()[k];
export function setLocalHint(k) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [k]: true })); } catch { /* 무시 */ }
}

// 홈 화면에 추가할 수 있는 아이폰·아이패드 브라우저이고, 아직 홈 화면 앱으로 연 게 아닐 때
export function canAddToHome() {
  try {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) return false;
    if (/KAKAOTALK|FBAN|FBAV|Instagram|Line\/|NAVER|DaumApps|; wv\)/i.test(ua)) return false; // 앱 안 브라우저는 추가 메뉴가 없음
    if (navigator.standalone === true) return false;
    if (window.matchMedia?.('(display-mode: standalone)').matches) return false;
    return true;
  } catch { return false; }
}
