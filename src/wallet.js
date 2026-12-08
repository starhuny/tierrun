// 티어 지갑: 사용자가 추가한 항공사 등급 프로그램 목록
// profile.wallet = [{ program: 'KE' }, { program: 'AS', tier, sp, spDate, method, rewards }, { program: 'SQ', tier, since, em, emDate, ground }]
// - 대한항공(스카이패스) 설정은 예전처럼 profile 본문(tier, periodStart, base…)에 그대로 둠
// - 항공편은 f.program 으로 어느 프로그램에 적립하는지 구분 (없으면 스카이패스)
import { AIRLINE } from './skypass.js';
import { t, tProps } from './i18n.js';

export const PROGRAMS = {
  KE: { id: 'KE', name: '대한항공 스카이패스', short: '스카이패스', airline: 'KE', alliance: 'ST' },
  AS: { id: 'AS', name: '알래스카 Atmos 리워드', short: '알래스카', airline: 'AS', alliance: 'OW' },
  ALL: { id: 'ALL', name: '아코르 ALL', short: '아코르', airline: 'ALL', alliance: 'HOTEL', hotel: true },
  JL: { id: 'JL', name: '일본항공 JAL 마일리지뱅크', short: 'JAL', airline: 'JL', alliance: 'OW', soon: true },
  CX: { id: 'CX', name: '캐세이퍼시픽 Cathay 멤버십', short: '캐세이', airline: 'CX', alliance: 'OW', soon: true },
  SQ: { id: 'SQ', name: '싱가포르항공 크리스플라이어', short: '싱가포르항공', airline: 'SQ', alliance: 'SA' },
  TK: { id: 'TK', name: '터키항공 Miles&Smiles', short: '터키항공', airline: 'TK', alliance: 'SA', soon: true },
  WE: { id: 'WE', name: '파라타항공 클럽파라타', short: '클럽파라타', airline: 'WE', alliance: null, lab: 'parata' },
};
tProps(PROGRAMS.KE, { name: 'p.KE.name', short: 'prog.KE' });
tProps(PROGRAMS.AS, { name: 'p.AS.name', short: 'prog.AS' });
tProps(PROGRAMS.ALL, { name: 'p.ALL.name', short: 'prog.ALL' });
tProps(PROGRAMS.JL, { name: 'p.JL.name', short: 'p.JL.short' });
tProps(PROGRAMS.CX, { name: 'p.CX.name', short: 'p.CX.short' });
tProps(PROGRAMS.SQ, { name: 'p.SQ.name', short: 'p.SQ.short' });
tProps(PROGRAMS.TK, { name: 'p.TK.name', short: 'p.TK.short' });
tProps(PROGRAMS.WE, { name: 'p.WE.name', short: 'p.WE.short' });
export const PROGRAM_LIST = Object.values(PROGRAMS);
export const allianceLabel = (a) => (a === 'OW' || a === 'SA' || a === 'ST' ? t(`alliance.${a}`) : a === 'HOTEL' ? t('alliance.hotel') : t('alliance.domestic'));

// 예전 사용자(지갑 없음)는 스카이패스 하나. 처음 설정에서 알래스카만 고르면 스카이패스 없이 시작
function rawWallet(profile) {
  if (!profile) return [];
  const w = profile.wallet;
  if (!Array.isArray(w)) return [{ program: 'KE' }];
  return w.filter((x) => PROGRAMS[x?.program] && !PROGRAMS[x.program].soon);
}
// 실험실: 호텔(아코르) 기능. 꺼져 있으면 지갑·목록·지도에서 숨김 (기록은 그대로 둠)
// 예전 사용자는 불러올 때 아코르를 쓰고 있었으면 켜 둠 (App.jsx loadFrom)
export const hotelsOn = (profile) => profile?.labs?.hotels ?? rawWallet(profile).some((w) => PROGRAMS[w.program].hotel);
// 실험실: 파라타 등 (profile.labs.<key>)
export const labOn = (profile, key) => !!profile?.labs?.[key];
// { all: true } 면 숨긴 것까지 (지갑을 저장할 때)
export function walletOf(profile, { all } = {}) {
  const w = rawWallet(profile);
  if (all) return w;
  return w.filter((x) => (!PROGRAMS[x.program].hotel || hotelsOn(profile)) && (!PROGRAMS[x.program].lab || labOn(profile, PROGRAMS[x.program].lab)));
}
// 추가할 수 있는 프로그램 목록 (호텔이 꺼져 있으면 아코르 빼고)
// 실험실이 꺼진 프로그램은 '지원 예정'으로 보여 줌
export const programList = (profile) => PROGRAM_LIST.filter((p) => !p.hotel || hotelsOn(profile)).map((p) => (p.lab && !labOn(profile, p.lab) ? Object.create(p, { soon: { value: true } }) : p));
export const progEntry = (profile, id) => walletOf(profile).find((p) => p.program === id) || null;
export const hasProgram = (profile, id) => !!progEntry(profile, id);

export const programOf = (f) => f.program || 'KE';
export function allianceOf(f) {
  if (f.program === 'AS') return 'OW';
  if (f.program === 'SQ') return 'SA';
  return AIRLINE[String(f.airline || '').toUpperCase()]?.alliance || null;
}
// 새 항공편의 기본 적립 프로그램
export function defaultProgram(airline, profile) {
  const al = AIRLINE[String(airline || '').toUpperCase()]?.alliance;
  if (al === 'OW' && hasProgram(profile, 'AS')) return 'AS';
  // 스타얼라이언스(아시아나 제외)·스쿠트 + 지갑에 크리스플라이어가 있으면 크리스플라이어로
  const a = String(airline || '').toUpperCase();
  if ((a === 'TR' || (al === 'SA' && a !== 'OZ')) && hasProgram(profile, 'SQ')) return 'SQ';
  if (a === 'WE' && hasProgram(profile, 'WE')) return 'WE';
  return 'KE';
}
export const allianceOfProgram = (id) => PROGRAMS[id]?.alliance || null;
