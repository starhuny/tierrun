// 티어 지갑: 사용자가 추가한 항공사 등급 프로그램 목록
// profile.wallet = [{ program: 'KE' }, { program: 'AS', tier, sp, spDate, method, rewards }]
// - 대한항공(스카이패스) 설정은 예전처럼 profile 본문(tier, periodStart, base…)에 그대로 둠
// - 항공편은 f.program 으로 어느 프로그램에 적립하는지 구분 (없으면 스카이패스)
import { AIRLINE } from './skypass.js';
import { t, tProps } from './i18n.js';

export const PROGRAMS = {
  KE: { id: 'KE', name: '대한항공 스카이패스', short: '스카이패스', airline: 'KE', alliance: 'ST' },
  AS: { id: 'AS', name: '알래스카 Atmos 리워드', short: '알래스카', airline: 'AS', alliance: 'OW' },
  ALL: { id: 'ALL', name: '아코르 ALL', short: '아코르', airline: 'ALL', alliance: 'HOTEL', hotel: true },
  TK: { id: 'TK', name: '터키항공 Miles&Smiles', short: '터키항공', airline: 'TK', alliance: 'SA', soon: true },
  WE: { id: 'WE', name: '파라타항공 클럽 파라타', short: '파라타', airline: 'WE', alliance: null, soon: true },
};
tProps(PROGRAMS.KE, { name: 'p.KE.name', short: 'prog.KE' });
tProps(PROGRAMS.AS, { name: 'p.AS.name', short: 'prog.AS' });
tProps(PROGRAMS.ALL, { name: 'p.ALL.name', short: 'prog.ALL' });
tProps(PROGRAMS.TK, { name: 'p.TK.name', short: 'p.TK.short' });
tProps(PROGRAMS.WE, { name: 'p.WE.name', short: 'p.WE.short' });
export const PROGRAM_LIST = Object.values(PROGRAMS);
export const allianceLabel = (a) => (a === 'OW' || a === 'SA' || a === 'ST' ? t(`alliance.${a}`) : a === 'HOTEL' ? t('alliance.hotel') : t('alliance.domestic'));

// 예전 사용자(지갑 없음)는 스카이패스 하나. 처음 설정에서 알래스카만 고르면 스카이패스 없이 시작
export function walletOf(profile) {
  if (!profile) return [];
  const w = profile.wallet;
  if (!Array.isArray(w)) return [{ program: 'KE' }];
  return w.filter((x) => PROGRAMS[x?.program] && !PROGRAMS[x.program].soon);
}
export const progEntry = (profile, id) => walletOf(profile).find((p) => p.program === id) || null;
export const hasProgram = (profile, id) => !!progEntry(profile, id);

export const programOf = (f) => f.program || 'KE';
export function allianceOf(f) {
  if (f.program === 'AS') return 'OW';
  return AIRLINE[String(f.airline || '').toUpperCase()]?.alliance || null;
}
// 새 항공편의 기본 적립 프로그램
export function defaultProgram(airline, profile) {
  const al = AIRLINE[String(airline || '').toUpperCase()]?.alliance;
  if (al === 'OW' && hasProgram(profile, 'AS')) return 'AS';
  return 'KE';
}
export const allianceOfProgram = (id) => PROGRAMS[id]?.alliance || null;
