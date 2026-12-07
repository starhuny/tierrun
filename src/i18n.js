// 다국어: t('키', { 변수 }) 로 문구를 꺼내 씀
//  - 사전: src/locales/{ko,en,ja}.js  (키 → 문자열 또는 (vars) => 문자열)
//  - 없는 키는 영어 → 한국어 → 키 순서로 대체
//  - 언어는 ?lang=en 주소 → 저장값 → 기기 언어(ko/en/ja 밖이면 영어) 순서로 정함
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

const pick = (x) => (LANGS.some((l) => l.id === x) ? x : null);
// 기기 언어: 첫 번째 언어가 한국어·영어·일본어면 그 언어, 아니면 영어
export function deviceLang() {
  try {
    const l = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    return pick(String(l).slice(0, 2).toLowerCase()) || 'en';
  } catch { return 'en'; }
}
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
  return deviceLang();
}

let lang = typeof window === 'undefined' ? 'ko' : detect();
const subs = new Set();
const applyDoc = () => { if (typeof document !== 'undefined') document.documentElement.lang = lang; };
applyDoc();

export const getLang = () => lang;
export const locale = () => LANGS.find((l) => l.id === lang)?.locale || 'ko-KR';
// 사용자가 고른 값: 'auto'(기기 언어 따름) 또는 언어 id
export function getLangPref() {
  try { return pick(localStorage.getItem(KEY)) || 'auto'; } catch { return 'auto'; }
}
export function setLang(id) {
  const auto = id === 'auto';
  const next = auto ? deviceLang() : pick(id);
  if (!next) return;
  try { if (auto) localStorage.removeItem(KEY); else localStorage.setItem(KEY, next); } catch { /* 무시 */ }
  if (next !== lang) {
    lang = next;
    applyDoc();
  }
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
