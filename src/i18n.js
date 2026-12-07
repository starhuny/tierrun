// 다국어: t('키', { 변수 }) 로 문구를 꺼내 씀
//  - 사전: src/locales/{ko,en,ja}.js  (키 → 문자열 또는 (vars) => 문자열)
//  - 없는 키는 영어 → 한국어 → 키 순서로 대체
//  - 언어는 ?lang=en 주소 → 저장값 → 기기 언어 → 한국어 순서로 정함
import { useSyncExternalStore } from 'react';
import ko from './locales/ko.js';
import en from './locales/en.js';
import ja from './locales/ja.js';

export const LANGS = [
  { id: 'ko', label: '한국어', locale: 'ko-KR' },
  { id: 'en', label: 'English', locale: 'en-US' },
  { id: 'ja', label: '日本語', locale: 'ja-JP' },
];
const DICT = { ko, en, ja };
const KEY = 'tierrun:lang';
// 번역이 다 준비되기 전에는 설정에 언어 선택을 숨김 (?lang= 로는 미리 볼 수 있음)
export const LANG_PICKER = false;

const pick = (x) => (LANGS.some((l) => l.id === x) ? x : null);
function detect() {
  try {
    const q = pick(new URLSearchParams(location.search).get('lang'));
    if (q) {
      localStorage.setItem(KEY, q);
      return q;
    }
    const saved = pick(localStorage.getItem(KEY));
    if (saved) return saved;
  } catch { /* 무시 */ }
  // 기기 언어: 번역 준비 전에는 한국어로 (LANG_PICKER가 켜지면 기기 언어를 따름)
  if (LANG_PICKER) {
    for (const l of navigator.languages || [navigator.language]) {
      const id = pick(String(l || '').slice(0, 2).toLowerCase());
      if (id) return id;
    }
    return 'en';
  }
  return 'ko';
}

let lang = typeof window === 'undefined' ? 'ko' : detect();
const subs = new Set();
const applyDoc = () => { if (typeof document !== 'undefined') document.documentElement.lang = lang; };
applyDoc();

export const getLang = () => lang;
export const locale = () => LANGS.find((l) => l.id === lang)?.locale || 'ko-KR';
export function setLang(id) {
  if (!pick(id) || id === lang) return;
  lang = id;
  try { localStorage.setItem(KEY, id); } catch { /* 무시 */ }
  applyDoc();
  subs.forEach((f) => f());
}
export function useLang() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getLang, getLang);
}

const warned = new Set();
function lookup(key) {
  for (const id of [lang, 'en', 'ko']) {
    const v = DICT[id]?.[key];
    if (v != null) {
      if (id !== lang && import.meta.env?.DEV && !warned.has(`${lang}:${key}`)) {
        warned.add(`${lang}:${key}`);
        console.warn(`[i18n] ${lang}에 없는 키: ${key}`);
      }
      return v;
    }
  }
  if (import.meta.env?.DEV && !warned.has(key)) { warned.add(key); console.warn(`[i18n] 없는 키: ${key}`); }
  return null;
}

// t('flight.count', { n: 3 })  → 문자열의 {n}을 채움. 사전 값이 함수면 vars로 호출
export function t(key, vars) {
  const v = lookup(key);
  if (v == null) return key;
  if (typeof v === 'function') return v(vars || {});
  return vars ? String(v).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : v;
}
// 영어 단·복수: plural(n, 'flight', 'flights')
export const plural = (n, one, many) => (Math.abs(n) === 1 ? one : many);

/* ───────── 숫자·날짜 (언어별 표기) ───────── */
export const nf = (n, opts) => Math.round(n).toLocaleString(locale(), opts);
export function dateLabel(d, { year = false, weekday = true } = {}) {
  return new Intl.DateTimeFormat(locale(), { ...(year ? { year: 'numeric' } : {}), month: lang === 'ko' || lang === 'ja' ? 'long' : 'short', day: 'numeric', ...(weekday ? { weekday: 'short' } : {}) }).format(d);
}

// 데이터 객체의 글자 칸을 언어별로: tProps(obj, { name: 'key.name' })  (읽을 때마다 현재 언어로)
export function tProps(obj, map) {
  for (const [field, key] of Object.entries(map)) {
    Object.defineProperty(obj, field, { get: () => (typeof key === 'function' ? key() : t(key)), enumerable: true, configurable: true });
  }
  return obj;
}
