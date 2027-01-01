import { t } from './i18n.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { initStore, EMPTY_STATE, useLocalGuest } from './store.js';
import { aiAvailable } from './ai.js';
import { computeGoals, costStats, todayISO, sortFlights, earnedMiles, fmtNum, uid, flightCost, defaultCredit, baseMilesFor } from './core.js';
import { sampleState } from './sample.js';
import Globe from './Globe.jsx';
import FlightForm from './FlightForm.jsx';
import ImportFlighty from './ImportFlighty.jsx';
import { FriendsView, FriendView, FriendsSection, FriendFlightRow } from './Friends.jsx';
import { AircraftView } from './Aircraft.jsx';
import { normAircraft } from './aircraft.js';
import { INVITE_PARAM, INVITE_KEY, newToken, buildPublic, togetherMap, flightKey } from './social.js';
import { normNo, fetchTimes, encodeTimes, timesToWrite } from './lookup.js';
import YearView from './YearReview.jsx';
import { eventYear, yearReview, boardMetrics } from './yearReview.js';
import { WalletView, TierAddView, AlaskaView, SetupStart, ProgSwitch } from './Wallet.jsx';
import { AccorAddView, AccorView, StayForm } from './Accor.jsx';
import { dailyFx, cachedFx, effectiveEur } from './fx.js';
import { DEFAULT_EUR, isZhStay, isBonusStay, makeZhStay, makeBonusStay } from './accor.js';
import { walletOf, progEntry, hasProgram, allianceOf, hotelsOn } from './wallet.js';
import { flightSP } from './alaska.js';

// 초대 링크(?f=토큰)로 들어오면 로그인 전까지 기억해 두고 주소에서는 지움
(() => {
  try {
    const sp = new URLSearchParams(location.search);
    const tok = sp.get(INVITE_PARAM);
    if (!tok) return;
    sessionStorage.setItem(INVITE_KEY, tok);
    sp.delete(INVITE_PARAM);
    history.replaceState(null, '', location.pathname + (sp.toString() ? `?${sp}` : '') + location.hash);
  } catch { /* 무시 */ }
})();
import Settings, { emptyProfile } from './Settings.jsx';
import AppSettings from './AppSettings.jsx';
import { pinRate } from './cabin.js';
import { newWidgetKey, widgetLink, buildWidget } from './widget.js';
import { KfTierAdd, KrisFlyerView } from './KrisFlyer.jsx';
import { PaTierAdd, ParataView } from './Parata.jsx';
import { canAddToHome, localHint, setLocalHint } from './hints.js';
import { FlightsView, DetailView, TierView, CostView, Head, MapStrip } from './views.jsx';
import { Icon, Avatar } from './ui.jsx';

function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const h = () => setM(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [q]);
  return m;
}
function useWidth() {
  const [w, setW] = useState(window.innerWidth);
  useEffect(() => {
    const h = () => setW(window.innerWidth);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return w;
}

const GoogleG = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export default function App({ lang }) {
  const [ad, setAd] = useState(null);
  const [phase, setPhase] = useState('boot');
  const [bootErr, setBootErr] = useState('');
  const [state, setState] = useState(EMPTY_STATE);
  const [tab, setTab] = useState('flights');
  const [stack, setStack] = useState(null);
  const [sel, setSel] = useState(null);
  const [frMap, setFrMap] = useState(false);
  // 지도 보기: 전체 / 다녀온 곳 / 갈 곳
  const [mapWhen, setMapWhen0] = useState(() => { try { return localStorage.getItem('tierrun:mapWhen') || 'all'; } catch { return 'all'; } });
  const setMapWhen = (v) => { setMapWhen0(v); setSel(null); try { localStorage.setItem('tierrun:mapWhen', v); } catch { /* 무시 */ } };
  const [frSel, setFrSel] = useState(null);
  const [today, setToday] = useState(todayISO());
  const [aiOk, setAiOk] = useState(false);
  const [toast, setToast] = useState(null);
  const mobile = useMedia('(max-width: 719px)');
  const vw = useWidth();
  const loaded = useRef(false);
  const scrollRef = useRef(null);

  const say = useCallback((msg, undo, ms) => {
    setToast(undo ? { text: msg, undo } : msg);
    clearTimeout(say.t);
    say.t = setTimeout(() => setToast(null), ms || (undo ? 5000 : 2600));
  }, []);

  const loadFrom = async (a) => {
    try {
      const s0 = await a.load();
      // 아시아나 편은 대한항공 실적으로 (예전에 '제휴'로 저장된 것 고침)
      // 기종 이름도 목록 표기로 맞춤 (A321 → A321ceo 등)
      const s = { ...s0, flights: (s0.flights || []).map((f) => {
        let g = f.airline === 'OZ' && f.credit === 'OT' ? { ...f, credit: 'KE' } : f;
        if (g.aircraft && normAircraft(g.aircraft) !== g.aircraft) g = { ...g, aircraft: normAircraft(g.aircraft) };
        // 예전에 공항 목록에 없어 거리가 0으로 저장된 항공편: 지금 목록으로 다시 계산
        if (!(+g.baseMiles > 0) && g.from && g.to) {
          const b = baseMilesFor(g.airline, g.from, g.to);
          if (b.miles > 0) g = { ...g, baseMiles: b.miles, baseSource: b.source };
        }
        return g;
      }) };
      // 중올플: 설정 체크박스 → 숙박 목록의 '중올플 활성화' 기록으로 옮김
      const w0 = Array.isArray(s.profile?.wallet) ? s.profile.wallet : null;
      // 설정의 추가 보너스 박(패스트트랙 등)도 숙박 목록의 보너스 박 기록으로
      const ac0 = w0 && w0.find((w) => w.program === 'ALL' && (w.zh || (w.fast || []).length));
      if (ac0) {
        const add = [];
        if (ac0.zh && !(s.stays || []).some(isZhStay)) add.push(makeZhStay(ac0.zhDate || ac0.baseDate || todayISO(), uid()));
        for (const f of ac0.fast || []) if (f?.date && +f.nights > 0) add.push(makeBonusStay(f.date, uid(), f.label || t('stay.bonusNights'), +f.nights));
        s.stays = [...(s.stays || []), ...add];
        s.profile = { ...s.profile, wallet: w0.map((w) => (w === ac0 ? { ...w, zh: false, zhDate: '', fast: [] } : w)) };
      }
      // 호텔이 실험실 기능이 되기 전부터 아코르를 쓰던 사람은 켜 둠
      if (s.profile && s.profile.labs?.hotels === undefined && ((w0 || []).some((w) => w.program === 'ALL') || (s.stays || []).length)) {
        s.profile = { ...s.profile, labs: { ...(s.profile.labs || {}), hotels: true } };
      }
      setState(s);
      loaded.current = true;
      setPhase('ready');
      aiAvailable().then(setAiOk).catch(() => setAiOk(false));
    } catch (e) {
      setBootErr(e.message || t('app.loadFail'));
      setPhase('error');
    }
  };

  useEffect(() => {
    (async () => {
      const a = await initStore();
      setAd(a);
      if (a.mode === 'firebase' && !a.user) return setPhase('login');
      loadFrom(a);
    })();
    const iv = setInterval(() => setToday(todayISO()), 60000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 저장 (변경 후 잠시 뒤 한 번)
  useEffect(() => {
    if (!loaded.current || !ad) return;
    const timer = setTimeout(() => {
      Promise.resolve(ad.save(state)).catch(() => say(t('app.saveFail')));
    }, 450);
    return () => clearTimeout(timer);
  }, [state, ad, say]);

  const profile = state.profile;
  const flights = state.flights;
  const trips = state.trips;
  // 유로 환율: 하루 한 번 받아 옴 (아코르 등급 포인트 추정용)
  const [fx, setFx] = useState(() => cachedFx());
  useEffect(() => {
    if (phase !== 'ready') return;
    const run = () => dailyFx().then((v) => v && setFx(v));
    run();
    const onVis = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase]);
  const goals = useMemo(() => computeGoals(profile || emptyProfile(), flights, today), [profile, flights, today, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const asProg0 = progEntry(profile, 'AS');
  const stats = useMemo(() => costStats(flights, trips, { asProg: asProg0 }), [flights, trips, asProg0]);
  const asStats = useMemo(() => costStats(flights, trips, { mode: 'AS', asProg: asProg0 }), [flights, trips, asProg0]);
  // ── 친구 ──
  const social = phase === 'ready' && ad?.mode === 'firebase' && ad?.user ? ad.social : null;
  const [friends, setFriends] = useState([]);
  const [friendsErr, setFriendsErr] = useState('');
  const lastLoad = useRef(0);
  const lastPub = useRef('');
  const invited = useRef(new Set());
  const ruleMsg = (e) => (String(e?.code || e?.message || '').includes('permission') ? t('fr.rulesPending') : e?.message || t('fr.loadFail'));
  const loadFriends = useCallback(async (force) => {
    if (!social || (!force && Date.now() - lastLoad.current < 30000)) return;
    lastLoad.current = Date.now();
    try {
      setFriends(await social.list());
      setFriendsErr('');
    } catch (e) {
      setFriendsErr(ruleMsg(e));
    }
  }, [social]);
  // 처음 한 번: 초대 링크 처리 + 친구 목록
  useEffect(() => {
    if (phase !== 'ready' || !ad) return;
    const token = sessionStorage.getItem(INVITE_KEY);
    if (token) {
      sessionStorage.removeItem(INVITE_KEY);
      if (!social) say(t('fr.needLogin'));
      else social.join(token).then((r) => { say(r.self ? t('fr.ownInvite') : t('fr.joined', { name: r.name || t('common.friend') })); loadFriends(true); }).catch((e) => say(ruleMsg(e)));
    }
    loadFriends(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ad]);
  useEffect(() => {
    const f = () => document.visibilityState === 'visible' && loadFriends();
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [loadFriends]);
  // 내 초대 토큰 (설정에 보관, 서버에 등록)
  useEffect(() => {
    if (!social || !profile || profile.sample) return;
    if (!profile.invite) {
      setState((s) => (s.profile && !s.profile.invite ? { ...s, profile: { ...s.profile, invite: newToken() } } : s));
      return;
    }
    if (invited.current.has(profile.invite)) return;
    invited.current.add(profile.invite);
    social.ensureInvite(profile.invite).catch((e) => { invited.current.delete(profile.invite); setFriendsErr(ruleMsg(e)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [social, profile?.invite, profile?.sample, !!profile]);
  // 친구에게 보여줄 요약 올리기 (바뀌었을 때만)
  useEffect(() => {
    if (!social || !profile || profile.sample) return;
    const sum = buildPublic({ profile: { ...profile, wallet: walletOf(profile).map((w) => (w.program === 'ALL' && acProg ? acProg : w)) }, user: ad.user, flights, goals, today, stays: state.stays || [] });
    const json = JSON.stringify(sum);
    if (json === lastPub.current) return;
    const timer = setTimeout(() => {
      social.publish(sum).then(() => { lastPub.current = json; }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [social, profile, flights, goals, today, ad, state.stays, fx]);
  // ── 홈 화면 위젯용 주소 (설정에서 켠 경우에만) ──
  const widgetStore = phase === 'ready' && ad?.mode === 'firebase' && ad?.user ? ad.widget : null;
  const widgetKey = profile?.widgetKey || '';
  const widgetBusy = useRef(false);
  const lastWidget = useRef('');
  const [widgetErr, setWidgetErr] = useState('');
  const widgetMsg = (e) => t(String(e?.code || e?.message || '').includes('permission') ? 'as2.widgetRules' : 'as2.widgetFail');
  useEffect(() => {
    if (!widgetStore || !widgetKey || !profile || profile.sample) return;
    const d = buildWidget(profile, goals);
    const json = widgetKey + JSON.stringify(d);
    if (json === lastWidget.current) return;
    const timer = setTimeout(() => {
      if (widgetBusy.current) return;
      widgetStore.put(widgetKey, d).then(() => { lastWidget.current = json; setWidgetErr(''); }).catch((e) => setWidgetErr(widgetMsg(e)));
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widgetStore, widgetKey, profile, goals]);
  // 예전 주소를 먼저 지우고(실패하면 그대로 둠) 새 키로 바꾸거나 끔
  const changeWidget = async (next) => {
    if (!widgetStore || widgetBusy.current) return;
    widgetBusy.current = true;
    try {
      if (widgetKey) await widgetStore.drop(widgetKey);
      lastWidget.current = '';
      setWidgetErr('');
      setState((s) => (s.profile ? { ...s, profile: { ...s.profile, widgetKey: next } } : s));
      say(t(!next ? 'as2.widgetOff' : widgetKey ? 'as2.widgetRenewed' : 'as2.widgetOn'));
    } catch (e) {
      setWidgetErr(widgetMsg(e));
    } finally {
      widgetBusy.current = false;
    }
  };
  const together = useMemo(() => togetherMap(flights, friends, today), [flights, friends, today]);
  // 새 버전 배포 알림 (열어 둔 화면이 예전 버전이면 새로고침 안내)
  const [newVer, setNewVer] = useState(false);
  useEffect(() => {
    if (import.meta.env.VITE_TARGET === 'artifact' || import.meta.env.DEV) return;
    const check = () =>
      fetch('/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => v?.id && v.id !== __BUILD_ID__ && setNewVer(true))
        .catch(() => {});
    const onVis = () => document.visibilityState === 'visible' && check();
    check();
    const iv = setInterval(check, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  const removeFriend = async (uid) => {
    const fr = friends.find((x) => x.uid === uid);
    try {
      await social.remove(uid);
      setFriends((l) => l.filter((x) => x.uid !== uid));
      setStack((v) => (v?.name === 'friend' ? { name: 'friends' } : v));
      say(t('fr.removed', { name: fr?.name || t('common.friend') }));
    } catch (e) {
      say(ruleMsg(e));
    }
  };
  const resetInvite = () => {
    const old = profile?.invite;
    if (old) social?.dropInvite(old);
    setState((s) => ({ ...s, profile: { ...s.profile, invite: newToken() } }));
    say(t('fr.newInvite'));
  };

  const asProg = progEntry(profile, 'AS');
  const kfProg = progEntry(profile, 'SQ');
  const acRaw = progEntry(profile, 'ALL');
  const acProg = acRaw ? { ...acRaw, eur: effectiveEur(acRaw, fx, DEFAULT_EUR) } : null;
  const hotels = hotelsOn(profile);
  const stays = hotels ? state.stays || [] : [];
  const ctx = { flights, trips, profile, today, user: ad?.user, together, friends, asProg, kfProg, acProg, stays, photos: ad?.mode === 'firebase' && ad?.user ? ad.photos : null };
  const [alliance, setAlliance] = useState('ALL');
  const [, setHintTick] = useState(0);
  const [setupPick, setSetupPick] = useState(null); // 처음 설정: { name, programs }
  const [tierProg, setTierProg] = useState(null); // 등급 현황 탭에서 보는 프로그램 (없으면 지갑 첫 카드)
  // ── 티어 지갑 ──
  // 숨긴 프로그램(실험실에서 끈 호텔)은 뒤에 그대로 붙여 둠
  const setWallet = (fn) => setState((s) => {
    const shown = walletOf(s.profile);
    const hidden = walletOf(s.profile, { all: true }).filter((x) => !shown.includes(x));
    return { ...s, profile: { ...s.profile, wallet: [...fn(shown), ...hidden] } };
  });
  // 지갑 카드·맨 위 띠를 누르면 등급 현황 탭에서 그 프로그램을 보여줌
  const openProgram = (id) => {
    setTierProg(id);
    setStack(null);
    setTab('tier');
    scrollRef.current?.scrollTo?.(0, 0);
  };
  const saveTier = (entry, { convert = [] } = {}, queue = []) => {
    const conv = new Set(convert);
    const isNew = !progEntry(profile, entry.program);
    setState((s) => {
      // 처음 설정에서 알래스카만 고른 경우: 스카이패스 없이 프로필을 만듦
      const base = s.profile || { ...emptyProfile(setupPick?.name || ad?.user?.name || ''), tier: 'SKYPASS', wallet: [] };
      const w = walletOf(base, { all: true });
      const next = w.some((x) => x.program === entry.program) ? w.map((x) => (x.program === entry.program ? entry : x)) : [...w, entry];
      return { ...s, profile: { ...base, wallet: next }, flights: s.flights.map((f) => (conv.has(f.id) ? { ...f, program: entry.program, credit: 'NONE' } : f)) };
    });
    setSetupPick(null);
    const nm = ['AS', 'ALL'].includes(entry.program) ? t(`prog.${entry.program}`) : entry.program === 'SQ' ? t('p.SQ.short') : entry.program === 'WE' ? t('p.WE.short') : '';
    // 처음 설정에서 여러 개 골랐으면 다음 것으로
    if (queue.length) {
      setStack({ name: 'tieradd', program: queue[0], queue: queue.slice(1) });
      say(t('wallet.setupDoneNext', { a: nm, b: t(`prog.${queue[0]}`) }));
      return;
    }
    setTierProg(entry.program);
    setStack(null);
    setTab('tier');
    say(isNew ? t('wallet.addedTier', { name: nm }) + (conv.size ? t(entry.program === 'SQ' ? 'wallet.convertedSA' : entry.program === 'WE' ? 'wallet.convertedWE' : 'wallet.convertedOw', { n: conv.size }) : '') : t('common.saved'));
  };
  const removeTier = (program) => {
    setState((s) => ({
      ...s,
      profile: { ...s.profile, wallet: walletOf(s.profile, { all: true }).filter((x) => x.program !== program) },
      flights: program === 'KE' || program === 'ALL' ? s.flights : s.flights.map((f) => (f.program === program ? { ...f, program: 'KE', credit: defaultCredit(f.airline) } : f)),
    }));
    setTierProg(null);
    setStack({ name: 'wallet' });
    say(program === 'KE' ? t('wallet.removedKE') : program === 'ALL' ? t('wallet.removedALL') : t('wallet.removedOther'));
  };
  // 지갑에 스카이패스 추가 (알래스카만으로 시작한 경우)
  const addProgram = (id) => {
    if (id === 'KE') {
      if (!hasProgram(profile, 'KE')) setWallet((w) => [{ program: 'KE' }, ...w]);
      setStack({ name: 'settings' });
      say(t('wallet.addedKE'));
    } else setStack({ name: 'tieradd', program: id });
  };
  const patchProg = (program, patch) => setWallet((w) => w.map((x) => (x.program === program ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)));

  const open = (id) => {
    setSel(id);
    setStack({ name: 'detail', id });
    scrollRef.current?.scrollTo?.(0, 0);
  };
  const close = () => {
    setStack(null);
    if (!mobile) setSel(null);
  };
  const addNew = () => setStack({ name: 'form' });
  // + 버튼: 아코르가 지갑에 있으면 항공편·숙박 중 고르기
  const [addMenu, setAddMenu] = useState(false);
  const onFab = () => (acProg || stays.length ? setAddMenu((v) => !v) : addNew());
  const saveStay = (st) => {
    setState((s) => {
      const list = s.stays || [];
      return { ...s, stays: list.some((x) => x.id === st.id) ? list.map((x) => (x.id === st.id ? st : x)) : [...list, st] };
    });
    setStack(null);
    say(t('stay.saved', { hotel: st.hotel }));
  };
  const deleteStay = (id) => {
    const old = (state.stays || []).find((x) => x.id === id);
    setState((s) => ({ ...s, stays: (s.stays || []).filter((x) => x.id !== id) }));
    setStack(null);
    say(t('stay.deleted'), () => { setState((s) => ({ ...s, stays: [...(s.stays || []), old] })); setToast(null); });
  };
  // 예약번호: 이 항공편에 저장하고, 같은 여정에서 아직 비어 있는 편에도 채움
  const savePnr = (id, pnr) => setState((s) => {
    const me = s.flights.find((x) => x.id === id);
    if (!me) return s;
    return { ...s, flights: s.flights.map((x) => (x.id === id || (pnr && x.tripId && x.tripId === me.tripId && !x.pnr) ? { ...x, pnr } : x)) };
  });
  // 좌석 등급만 고침: 적립률은 지금 값으로 굳혀 두어 실적이 바뀌지 않음
  const saveCabin = (id, cabin) => {
    setState((s) => ({ ...s, flights: s.flights.map((x) => (x.id === id ? { ...pinRate(x), cabin, cabinSrc: 'user' } : x)) }));
    say(t('cab.saved', { x: t(`cabin.${cabin}`) }));
  };
  const editTrip = (f) => setStack({ name: 'form', tripId: f.tripId, flightId: f.id });

  // 여정 정리: 항공편이 하나도 없는 여정은 지우고, 한 편만 남은 여정은 편도로
  const tidyTrips = (flightsArr, tripsObj) => {
    const cnt = new Map();
    for (const f of flightsArr) cnt.set(f.tripId, (cnt.get(f.tripId) || 0) + 1);
    const out = {};
    for (const [k, tr] of Object.entries(tripsObj)) {
      if (!cnt.has(k)) continue;
      out[k] = cnt.get(k) === 1 && tr.kind !== 'oneway' ? { ...tr, kind: 'oneway', priceMode: 'each', price: null } : tr;
    }
    return out;
  };
  const saveTrip = ({ trip, flights: fl, removedIds }) => {
    const ids = new Set(fl.map((f) => f.id));
    setState((s) => {
      // 다른 여정에 있던 항공편을 묶었으면 예전 자리에서 빼고 새 여정으로
      const rest = s.flights.filter((f) => f.tripId !== trip.id && !removedIds.includes(f.id) && !ids.has(f.id));
      const flights2 = [...rest, ...fl];
      return { ...s, flights: flights2, trips: tidyTrips(flights2, { ...s.trips, [trip.id]: trip }) };
    });
    const first = sortFlights(fl)[0];
    const mi = fl.reduce((a, f) => a + earnedMiles(f), 0);
    const sp = fl.reduce((a, f) => a + (f.program === 'AS' ? flightSP(f, progEntry(profile, 'AS')).sp : 0), 0);
    say(t('fl.savedSegs', { n: fl.length, earn: [mi || !sp ? t('unit.miles', { n: fmtNum(mi) }) : '', sp ? t('unit.sp', { n: fmtNum(sp) }) : ''].filter(Boolean).join(' · ') }));
    setPicking(null);
    if (first) open(first.id);
    else close();
  };
  const deleteFlight = (id) => {
    setState((s) => {
      const f = s.flights.find((x) => x.id === id);
      const rest = s.flights.filter((x) => x.id !== id);
      const trips2 = { ...s.trips };
      if (f?.tripId && !rest.some((x) => x.tripId === f.tripId)) delete trips2[f.tripId];
      return { ...s, flights: rest, trips: trips2 };
    });
    if (ad?.mode === 'firebase' && ad?.photos) ad.photos.removeFlight(id).catch(() => {});
    setSel(null);
    setStack(null);
    say(t('common.deleted'));
  };
  // 목록에서 밀어서 삭제 (되돌리기 가능)
  const swipeDelete = (id) => {
    const f = state.flights.find((x) => x.id === id);
    if (!f) return;
    const trip = f.tripId ? state.trips[f.tripId] : null;
    setState((s) => {
      const rest = s.flights.filter((x) => x.id !== id);
      const trips2 = { ...s.trips };
      if (f.tripId && trips2[f.tripId]) {
        const left = rest.filter((x) => x.tripId === f.tripId);
        if (!left.length) delete trips2[f.tripId];
        else if (left.length === 1) trips2[f.tripId] = { ...trips2[f.tripId], kind: 'oneway' };
      }
      return { ...s, flights: rest, trips: trips2 };
    });
    if (sel === id) setSel(null);
    say(t('fl.deletedOne', { code: `${f.airline} ${f.flightNo}` }), () => {
      setState((s) => ({ ...s, flights: s.flights.some((x) => x.id === f.id) ? s.flights : [...s.flights, f], trips: trip ? { ...s.trips, [trip.id]: trip } : s.trips }));
      setToast(null);
    });
  };
  const importFlights = (fl, patches = [], dupCount = 0) => {
    const pm = new Map(patches.map((p) => [p.id, p]));
    setState((s) => {
      const trips2 = { ...s.trips };
      for (const f of fl) trips2[f.tripId] = { id: f.tripId, kind: 'oneway', priceMode: 'each', price: null };
      const olds = s.flights.map((f) => (pm.has(f.id) ? { ...f, aircraft: pm.get(f.id).aircraft || f.aircraft || '', reg: pm.get(f.id).reg || f.reg || '' } : f));
      return { ...s, flights: [...olds, ...fl], trips: trips2 };
    });
    setStack(null);
    setTab('flights');
    say(
      [
        fl.length ? t('fl.importedNew', { n: fl.length, earn: (() => {
          const mi = fl.reduce((a, f) => a + earnedMiles(f), 0);
          const sp = fl.reduce((a, f) => a + (f.program === 'AS' ? flightSP(f, progEntry(profile, 'AS')).sp : 0), 0);
          return [mi || !sp ? t('unit.miles', { n: fmtNum(mi) }) : '', sp ? t('unit.sp', { n: fmtNum(sp) }) : ''].filter(Boolean).join(' · ');
        })() }) : '',
        dupCount ? t('fl.importedDup', { n: dupCount }) : '',
      ].filter(Boolean).join(' · ') || t('fl.noChange'),
      null,
      6000,
    );
  };
  // 여정 풀기: 구간마다 따로 (총액은 마일 비율로 나눈 금액을 각 구간 운임으로)
  const splitTrip = (tripId) => {
    setState((s) => {
      const fl = s.flights.filter((f) => f.tripId === tripId);
      const trips2 = { ...s.trips };
      delete trips2[tripId];
      const moved = fl.map((f) => {
        const id = uid();
        trips2[id] = { id, kind: 'oneway', priceMode: 'each', price: null };
        const c = flightCost(f, s.flights, s.trips, progEntry(s.profile, 'AS'));
        return { ...f, tripId: id, price: c != null ? Math.round(c) : f.price ?? null };
      });
      return { ...s, flights: [...s.flights.filter((f) => f.tripId !== tripId), ...moved], trips: trips2 };
    });
    setStack(null);
    say(t('fl.tripSplit'));
  };
  // 목록에서 골라 여정으로 묶기
  const [picking, setPicking] = useState(null); // null | Set(id)
  const groupPicked = () => {
    const fl = sortFlights(flights.filter((f) => picking?.has(f.id)));
    if (fl.length < 2) return;
    const round = fl.length === 2 && fl[0].from === fl[1].to && fl[0].to === fl[1].from;
    const prices = fl.map((f) => flightCost(f, flights, trips, asProg)).filter((x) => x != null);
    const price = prices.length ? Math.round(prices.reduce((a, b) => a + b, 0)) : null;
    setStack({ name: 'form', group: { trip: { id: uid(), kind: round ? 'round' : 'multi', priceMode: 'total', price }, flights: fl } });
  };
  const deleteTrip = (tripId) => {
    setState((s) => {
      const trips2 = { ...s.trips };
      delete trips2[tripId];
      return { ...s, flights: s.flights.filter((f) => f.tripId !== tripId), trips: trips2 };
    });
    setSel(null);
    setStack(null);
    say(t('fl.tripDeleted'));
  };
  const loadSample = () => {
    const s = sampleState(today);
    setState((cur) => ({ profile: cur.profile && !cur.profile.sample ? cur.profile : s.profile, flights: s.flights, trips: s.trips, stays: cur.stays || [] }));
    setStack(null);
    setTab('flights');
    say(t('sample.loaded'));
  };
  const clearSample = () => {
    setState({ profile: null, flights: [], trips: {}, stays: [] });
    setStack(null);
  };

  // 친구·지갑 화면은 맨 위부터
  useEffect(() => {
    if (['friend', 'friends', 'wallet', 'tieradd', 'yir'].includes(stack?.name)) scrollRef.current?.scrollTo?.(0, 0);
  }, [stack?.name, stack?.uid]);

  // 저장한 항공편의 편명·구간을 공용 기록에 보탬 (다른 사용자가 같은 편명을 넣으면 바로 채워짐)
  //  누가·언제 탔는지는 보내지 않고 편명과 출발·도착 공항만. 한 번 보낸 건 이 기기에 표시해 다시 안 보냄
  useEffect(() => {
    if (phase !== 'ready' || !ad?.flightdb || !ad?.user || profile?.sample) return;
    const timer = setTimeout(async () => {
      const key = `tierrun:fdb:${ad.user.id}`;
      let sent;
      try { sent = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { sent = new Set(); }
      const by = new Map();
      for (const f of flights) {
        const code = `${String(f.airline || '').toUpperCase()}${normNo(f.flightNo)}`;
        if (!/^[A-Z0-9]{2}\d{1,4}$/.test(code) || !/^[A-Z]{3}$/.test(f.from || '') || !/^[A-Z]{3}$/.test(f.to || '') || f.from === f.to) continue;
        const r = `${f.from}-${f.to}`;
        if (sent.has(`${code}|${r}`)) continue;
        if (!by.has(code)) by.set(code, new Set());
        by.get(code).add(r);
      }
      for (const [code, rs] of [...by].slice(0, 40)) {
        try {
          await ad.flightdb.add(code, [...rs]);
          for (const r of rs) sent.add(`${code}|${r}`);
        } catch { break; } // 권한 규칙이 아직이면 조용히 멈춤
      }
      // 시각도 보탬: 편명·구간마다 가장 최근 날짜 항공편의 출발·도착 시각 (해외 공항 쪽 시각을 함께 채우려고)
      //  이미 더 최근 날짜로 저장된 시각이 있으면 덮어쓰지 않음
      const latest = new Map(); // code → Map(route → { v, date })
      for (const f of flights) {
        const code = `${String(f.airline || '').toUpperCase()}${normNo(f.flightNo)}`;
        if (!/^[A-Z0-9]{2}\d{1,4}$/.test(code) || !/^[A-Z]{3}$/.test(f.from || '') || !/^[A-Z]{3}$/.test(f.to || '') || f.from === f.to) continue;
        const v = encodeTimes(f);
        if (!v) continue;
        const r = `${f.from}-${f.to}`;
        if (!latest.has(code)) latest.set(code, new Map());
        const m = latest.get(code);
        if (!m.has(r) || String(f.date) > m.get(r).date) m.set(r, { v, date: String(f.date || '') });
      }
      const todoT = [...latest].map(([code, m]) => [code, [...m].filter(([r, x]) => !sent.has(`t:${code}|${r}|${x.v}`))]).filter(([, l]) => l.length).slice(0, 40);
      for (const [code, list] of todoT) {
        try {
          const doc = await ad.flightdb.get(code);
          const out = timesToWrite(doc, list);
          if (Object.keys(out).length) await ad.flightdb.addTimes(code, out);
          for (const [r, x] of list) sent.add(`t:${code}|${r}|${x.v}`);
        } catch { break; }
      }
      try { localStorage.setItem(key, JSON.stringify([...sent].slice(-3000))); } catch { /* 무시 */ }
    }, 4000);
    return () => clearTimeout(timer);
  }, [phase, ad, flights, profile?.sample]);

  // 대한항공·아시아나 앞으로 탈 항공편: 하루 한 번 공항 운항 스케줄과 비교해 바뀐 시각 반영
  //  지난 항공편은 건드리지 않음. 직접 고친 시각(스케줄로 채운 값과 다름)도 그대로 둠
  useEffect(() => {
    if (phase !== 'ready' || profile?.sample) return;
    const key = `tierrun:schedSync:${ad?.user?.id || 'local'}`;
    let last = '';
    try { last = localStorage.getItem(key) || ''; } catch { /* 무시 */ }
    if (last === today) return;
    const todo = flights.filter((f) => ['KE', 'OZ'].includes(String(f.airline).toUpperCase()) && f.date > today && f.from && f.to && f.flightNo).slice(0, 40);
    if (!todo.length) return;
    const timer = setTimeout(async () => {
      const res = new Map();
      for (let i = 0; i < todo.length; i += 4) {
        const part = await Promise.all(todo.slice(i, i + 4).map((f) => fetchTimes(f).then((r) => [f.id, r])));
        for (const [id, r] of part) if (r) res.set(id, r);
      }
      try { localStorage.setItem(key, today); } catch { /* 무시 */ }
      if (!res.size) return;
      let changed = 0;
      setState((st) => {
        changed = 0;
        return {
        ...st,
        flights: st.flights.map((f) => {
          const r = res.get(f.id);
          if (!r || f.date <= today) return f;
          const prev = f.sched || {};
          const n = { ...f, sched: { dep: r.dep, arr: r.arr, arrOffset: r.arrOffset ?? null } };
          let diff = false;
          const take = (k) => {
            if (!r[k] || r[k] === f[k]) return;
            if (f[k] && f[k] !== prev[k]) return; // 직접 넣은 시각
            n[k] = r[k];
            if (f[k]) diff = true;
          };
          take('dep');
          take('arr');
          if (r.arrOffset != null && r.arrOffset !== (+f.arrOffset || 0) && (prev.arrOffset == null ? !f.arr : (+f.arrOffset || 0) === prev.arrOffset)) { n.arrOffset = r.arrOffset; diff = true; }
          if (diff) changed++;
          return n;
        }),
        };
      });
      setTimeout(() => changed && say(t('fl.schedFixed', { n: changed }), null, 4000), 150);
    }, 5000);
    return () => clearTimeout(timer);
  }, [phase, today, flights.length, ad?.user?.id, profile?.sample]); // eslint-disable-line react-hooks/exhaustive-deps

  // 올해의 마일런 (12월 한정): 부문별 숫자만 순위표에 올림
  const evYear = eventYear(today);
  useEffect(() => {
    if (!evYear || phase !== 'ready' || !ad?.yir || !ad?.user || profile?.sample) return;
    const key = `tierrun:yir:${ad.user.id}:${evYear}`;
    const timer = setTimeout(async () => {
      try {
        const m = boardMetrics(yearReview({ flights, trips, stays, today, year: evYear }));
        const sig = JSON.stringify(m);
        if (localStorage.getItem(key) === sig) return;
        await ad.yir.put(evYear, m);
        localStorage.setItem(key, sig);
      } catch { /* 규칙이 아직이면 조용히 */ }
    }, 3000);
    return () => clearTimeout(timer);
  }, [evYear, phase, ad, flights, trips, stays, today, profile?.sample]); // eslint-disable-line react-hooks/exhaustive-deps

  // 다른 화면으로 가면 친구 전체 지도는 닫음
  useEffect(() => { setFrMap(false); }, [stack?.name, stack?.uid]);

  if (phase === 'boot') return <div className="loading"><span className="spin" />{t('common.loading')}</div>;
  if (phase === 'error') return <div className="loading"><p>{bootErr}</p></div>;
  if (phase === 'login') {
    return (
      <div className="login">
        <div className="box">
          <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style={{ justifySelf: 'center' }}>
            <circle cx="32" cy="32" r="28" fill="var(--sky-soft)" />
            <path d="M10 40 Q32 6 54 40" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="10" cy="40" r="4" fill="var(--panel)" stroke="var(--ink)" strokeWidth="3" />
            <circle cx="54" cy="40" r="4" fill="var(--panel)" stroke="var(--ink)" strokeWidth="3" />
          </svg>
          <h1>{t('app.name')}</h1>
          <p>{t('login.tagline').split('\n').map((x, i) => <span key={i}>{i ? <br /> : null}{x}</span>)}</p>
          {sessionStorage.getItem(INVITE_KEY) && <div className="notice info" style={{ textAlign: 'left' }}>{t('login.invited', { b: '\u0000' }).split('\u0000').map((x, i) => <span key={i}>{i ? <b>{t('login.invitedB')}</b> : null}{x}</span>)}</div>}
          <button
            className="gbtn"
            onClick={async () => {
              try {
                await ad.signIn();
                setPhase('boot');
                loadFrom(ad);
              } catch (e) {
                say(e?.code === 'auth/popup-closed-by-user' ? t('login.cancelled') : t('login.failed'));
              }
            }}
          >
            <GoogleG />{t('login.google')}
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              const g = useLocalGuest();
              setAd(g);
              loadFrom(g);
            }}
          >
            {t('login.guest')}
          </button>
          <p className="help">{t('login.note')}</p>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  const setupNeeded = !profile;
  // 처음 설정: 등급 고르기 → (스카이패스 설정) → (알래스카 설정)
  const view = !setupNeeded ? stack
    : !setupPick ? { name: 'setupStart' }
    : setupPick.programs.includes('KE') ? { name: 'settings', setup: true }
    : { name: 'tieradd', program: setupPick.programs[0], setup: true, queue: setupPick.programs.slice(1) };
  const panelW = Math.min(420, Math.max(340, vw * 0.31));
  const onMap = mobile && tab === 'map' && !view;
  const avatar = <Avatar user={ad?.user} name={profile?.name} onClick={() => setStack({ name: 'wallet' })} />;
  const yirBanner = evYear && !profile?.sample ? (
    <button className="banner yir-banner" onClick={() => setStack({ name: 'yir' })}><Icon name="trophy" size={16} /><span><b>{t('yir.bannerB', { y: evYear })}</b>{t('yir.bannerRest')}</span><Icon name="chev" size={16} style={{ marginLeft: 'auto' }} /></button>
  ) : null;
  const banner0 =
    profile?.sample ? (
      <div className="banner"><Icon name="info" size={16} />{t('sample.banner')}<button className="link" style={{ marginLeft: 'auto' }} onClick={clearSample}>{t('sample.clear')}</button></div>
    ) : ad?.mode === 'local' ? (
      <div className="banner"><Icon name="cloud" size={16} />{ad.note}</div>
    ) : null;
  // 아이폰 사파리: 홈 화면에 추가 안내 (X로 닫으면 이 계정에서는 다시 안 보임)
  const a2hsOn = mobile && canAddToHome() && !profile?.hints?.a2hs && !localHint('a2hs');
  const closeA2hs = () => {
    setLocalHint('a2hs');
    if (profile) setState((s) => ({ ...s, profile: { ...s.profile, hints: { ...(s.profile?.hints || {}), a2hs: true } } }));
    else setHintTick((n) => n + 1);
  };
  const a2hsBanner = a2hsOn ? (
    <div className="banner a2hs">
      <Icon name="share" size={16} />
      <span dangerouslySetInnerHTML={{ __html: t('a2hs.text') }} />
      <button className="icon-btn xs" onClick={closeA2hs} aria-label={t('common.close')}><Icon name="close" size={14} /></button>
    </div>
  ) : null;
  const banner = yirBanner || banner0 || a2hsBanner ? <>{yirBanner}{a2hsBanner}{banner0}</> : null;

  let content;
  if (view?.name === 'setupStart') {
    content = <SetupStart user={ad?.user} onNext={setSetupPick} onSample={loadSample} />;
  } else if (view?.name === 'settings') {
    content = (
      <Settings
        key={view.setup ? 'setup' : 'settings'}
        profile={profile || (setupPick ? { ...emptyProfile(setupPick.name), name: setupPick.name } : null)}
        setupTitle={view.setup ? t('ke.setupTitle') : ''}
        user={ad?.user}
        isSetup={!!view.setup}
        onSave={(p) => {
          const rest = view.setup ? (setupPick?.programs || []).filter((x) => x !== 'KE') : [];
          setState((s) => ({ ...s, profile: { ...p, invite: p.invite || s.profile?.invite, widgetKey: s.profile?.widgetKey || '', ...(view.setup ? { wallet: [{ program: 'KE' }] } : {}) } }));
          setSetupPick(null);
          if (rest.length) {
            setStack({ name: 'tieradd', program: rest[0], queue: rest.slice(1) });
            say(t('wallet.setupDoneNext', { a: t('prog.KE'), b: t(`prog.${rest[0]}`) }));
            return;
          }
          setStack(null);
          say(view.setup ? t('ke.setupDone') : t('common.saved'));
        }}
        onClose={() => (view.setup ? setSetupPick(null) : setStack(null))}
        onSample={loadSample}
        onRemoveKE={!view.setup && hasProgram(profile, 'KE') && walletOf(profile).length > 1 ? () => removeTier('KE') : null}
      />
    );
  } else if (view?.name === 'appSettings') {
    content = (
      <AppSettings
        profile={profile}
        user={ad?.user}
        onRename={(name) => { setState((s) => ({ ...s, profile: { ...s.profile, name } })); say(t('wallet.renamed')); }}
        mode={ad?.mode}
        note={ad?.note}
        flightCount={flights.length}
        onSample={loadSample}
        onFlighty={() => setStack({ name: 'import' })}
        onFeedback={() => say(t('as2.fb.toast'))}
        onExport={() => JSON.stringify({ app: 'tierrun', v: 1, ...state, profile: profile ? { ...profile, widgetKey: undefined } : null })}
        widget={widgetStore && profile && !profile.sample && hasProgram(profile, 'KE') ? { link: widgetKey ? widgetLink(widgetKey) : '', err: widgetErr, onToggle: (on) => changeWidget(on ? newWidgetKey() : ''), onRenew: () => changeWidget(newWidgetKey()) } : null}
        onImport={(txt) => {
          try {
            const d = JSON.parse(txt);
            if (!Array.isArray(d.flights)) return false;
            setState({ profile: d.profile ? { ...d.profile, widgetKey } : profile, flights: d.flights, trips: d.trips || {}, stays: d.stays || [] });
            return true;
          } catch {
            return false;
          }
        }}
        onReset={() => {
          if (widgetKey) widgetStore?.drop(widgetKey).catch(() => {});
          setState({ profile: null, flights: [], trips: {}, stays: [] });
          setStack(null);
        }}
        onSignOut={async () => {
          await ad.signOut();
          loaded.current = false;
          setState(EMPTY_STATE);
          setStack(null);
          setPhase('login');
        }}
        onLab={(key, on) => {
          setState((s) => ({ ...s, profile: { ...s.profile, labs: { ...(s.profile?.labs || {}), [key]: on } } }));
          if (!on && tierProg === 'WE') setTierProg(null);
          say(t(on ? 'as2.labOn' : 'as2.labOff', { name: t(`as2.lab.${key}`) }));
        }}
        onHotels={(on) => {
          setState((s) => ({ ...s, profile: { ...s.profile, labs: { ...(s.profile?.labs || {}), hotels: on } } }));
          if (!on) {
            if (alliance === 'HOTEL') setAlliance('ALL');
            if (tierProg === 'ALL') setTierProg(null);
          }
          say(on ? t('as2.hotelsOn') : t('as2.hotelsOff'));
        }}
        onClose={() => setStack({ name: 'wallet' })}
      />
    );
  } else if (view?.name === 'wallet') {
    content = (
      <WalletView
        ctx={ctx}
        goals={goals}
        user={ad?.user}
        onOpen={openProgram}
        onAdd={addProgram}
        onSettings={() => setStack({ name: 'settings' })}
        onAppSettings={() => setStack({ name: 'appSettings' })}
        onEditProgram={(id) => setStack({ name: 'tieradd', program: id, from: 'wallet' })}
        onFriends={social ? () => { loadFriends(true); setStack({ name: 'friends' }); } : null}
        onReorder={(w) => { setWallet(() => w); say(t('wallet.reordered')); }}
        onClose={() => setStack(null)}
      />
    );
  } else if (view?.name === 'tieradd' && view.program === 'ALL') {
    content = (
      <AccorAddView
        key="ALL"
        entry={progEntry(profile, 'ALL')}
        fx={fx}
        ctx={ctx}
        onSave={(e) => saveTier(e, {}, view.queue || [])}
        onDelete={() => removeTier('ALL')}
        onClose={() => (!profile ? setSetupPick(null) : setStack(progEntry(profile, 'ALL') && view.from !== 'wallet' ? null : { name: 'wallet' }))}
      />
    );
  } else if (view?.name === 'stay') {
    content = (
      <StayForm
        key={view.id || 'new'}
        initial={view.id ? stays.find((x) => x.id === view.id) : null}
        ctx={ctx}
        onSave={saveStay}
        onDelete={deleteStay}
        onCancel={() => setStack(view.back ? { name: view.back } : null)}
      />
    );
  } else if (view?.name === 'tieradd' && view.program === 'WE') {
    content = (
      <PaTierAdd
        key="WE"
        entry={progEntry(profile, 'WE')}
        ctx={ctx}
        onSave={(e, o) => saveTier(e, o, view.queue || [])}
        onDelete={() => removeTier('WE')}
        onClose={() => setStack(progEntry(profile, 'WE') && view.from !== 'wallet' ? null : { name: 'wallet' })}
      />
    );
  } else if (view?.name === 'tieradd' && view.program === 'SQ') {
    content = (
      <KfTierAdd
        key="SQ"
        entry={progEntry(profile, 'SQ')}
        ctx={ctx}
        onSave={(e, o) => saveTier(e, o, view.queue || [])}
        onDelete={() => removeTier('SQ')}
        onClose={() => (!profile ? setSetupPick(null) : setStack(progEntry(profile, 'SQ') && view.from !== 'wallet' ? null : { name: 'wallet' }))}
      />
    );
  } else if (view?.name === 'tieradd') {
    content = (
      <TierAddView
        key={view.program}
        program={view.program}
        entry={progEntry(profile, view.program)}
        ctx={ctx}
        onSave={(e, o) => saveTier(e, o, view.queue || [])}
        onDelete={() => removeTier(view.program)}
        onClose={() => (!profile ? setSetupPick(null) : setStack(progEntry(profile, view.program) && view.from !== 'wallet' ? null : { name: 'wallet' }))}
      />
    );
  } else if (view?.name === 'friends') {
    content = <FriendsView ctx={ctx} social={!!social} err={friendsErr} invite={profile?.invite} onOpen={(uid) => setStack({ name: 'friend', uid })} onRemove={removeFriend} onReset={resetInvite} onRefresh={() => loadFriends(true)} onClose={() => setStack(null)} say={say} />;
  } else if (view?.name === 'friend') {
    const fr = friends.find((x) => x.uid === view.uid);
    content = fr ? <FriendView fr={fr} ctx={ctx} mobile={mobile} onMap={() => { setFrSel(null); setFrMap(true); }} onRemove={() => removeFriend(fr.uid)} onBack={() => setStack({ name: 'friends' })} /> : <div className="empty"><p>{t('fr.notFound')}</p><button className="btn" onClick={() => setStack({ name: 'friends' })}>{t('common.back')}</button></div>;
  } else if (view?.name === 'aircraft') {
    content = <AircraftView ctx={ctx} onOpen={(id) => { setSel(id); setStack({ name: 'detail', id, back: 'aircraft' }); }} onClose={() => setStack(null)} onFriend={(uid) => setStack({ name: 'friend', uid })} />;
  } else if (view?.name === 'import') {
    content = <ImportFlighty ctx={ctx} onImport={importFlights} onClose={() => setStack(null)} onSettings={() => setStack({ name: 'settings' })} />;
  } else if (view?.name === 'form') {
    const tripFl = view.tripId ? sortFlights(flights.filter((f) => f.tripId === view.tripId)) : view.flightId ? flights.filter((f) => f.id === view.flightId) : null;
    content = (
      <FlightForm
        key={view.group ? view.group.trip.id : view.tripId || 'new'}
        initial={view.group ? { ...view.group, grouping: true } : tripFl?.length ? { trip: trips[view.tripId] || null, flights: tripFl } : null}
        onSplit={view.tripId && tripFl?.length > 1 ? () => splitTrip(view.tripId) : null}
        today={today}
        aiOk={aiOk}
        myFlights={flights}
        shared={ad?.flightdb && ad?.user ? ad.flightdb : null}
        profile={profile}
        onSave={saveTrip}
        onCancel={() => (view.group ? setStack(null) : view.flightId ? open(view.flightId) : setStack(null))}
        onDeleteTrip={() => deleteTrip(view.tripId)}
      />
    );
  } else if (view?.name === 'detail') {
    const f = flights.find((x) => x.id === view.id);
    content = f ? (
      <DetailView key={f.id} f={f} ctx={ctx} mobile={mobile} onClose={view.back ? () => setStack({ name: view.back, id: view.backId }) : close} onEdit={() => editTrip(f)} onDelete={deleteFlight} onOpen={open} onPnr={savePnr} onCabin={saveCabin} />
    ) : (
      <div className="empty"><p>{t('fl.notFound')}</p><button className="btn" onClick={close}>{t('common.back')}</button></div>
    );
  } else if (tab === 'tier') {
    const wl = walletOf(profile);
    // 친구 목록은 어떤 프로그램을 보든 등급 현황 아래에 같이 보여줌
    const friendsBox = { on: !!social, err: friendsErr, onFriends: () => { loadFriends(true); setStack({ name: 'friends' }); }, onOpen: (uid) => setStack({ name: 'friend', uid }), onMount: () => loadFriends() };
    const cur = wl.find((w) => w.program === tierProg)?.program || wl[0]?.program;
    const head = (
      <>
        <Head title={t('tab.tierLong')} right={avatar} />
        {wl.length > 0 && <ProgSwitch list={wl} value={cur} onChange={(id) => { setTierProg(id); scrollRef.current?.scrollTo?.(0, 0); }} onEdit={() => (cur === 'KE' ? setStack({ name: 'settings' }) : setStack({ name: 'tieradd', program: cur }))} />}
      </>
    );
    if (cur === 'ALL' && acProg) {
      content = (
        <AccorView
          key="ALL"
          prog={acProg}
          ctx={ctx}
          head={head}
          footer={<FriendsSection ctx={ctx} box={friendsBox} />}
          onOpenStay={(id) => setStack({ name: 'stay', id })}
          onAddStay={() => setStack({ name: 'stay' })}
        />
      );
    } else if (cur === 'WE' && hasProgram(profile, 'WE')) {
      content = <ParataView key="WE" ctx={ctx} head={head} footer={<FriendsSection ctx={ctx} box={friendsBox} />} onOpen={open} />;
    } else if (cur === 'SQ' && kfProg) {
      content = <KrisFlyerView key="SQ" prog={kfProg} ctx={ctx} head={head} footer={<FriendsSection ctx={ctx} box={friendsBox} />} onOpen={open} />;
    } else if (cur === 'AS' && asProg) {
      content = (
        <AlaskaView
          key="AS"
          prog={asProg}
          ctx={ctx}
          head={head}
          footer={<FriendsSection ctx={ctx} box={friendsBox} />}
          onSetMethod={(m) => { patchProg('AS', { method: m }); say(t('as.methodChanged')); }}
          onRewards={(yr, sp, ids) => patchProg('AS', (x) => ({ rewards: { ...(x.rewards || {}), [yr]: { ...(x.rewards?.[yr] || {}), [sp]: ids } } }))}
          onOpen={open}
        />
      );
    } else if (cur === 'KE') {
    content = <TierView ctx={ctx} goals={goals} stats={stats} head={head} onSettings={() => setStack({ name: 'settings' })} friendsBox={friendsBox} />;
    } else {
      content = <>{head}<div className="empty"><p>{t('wallet.empty')}</p><button className="btn primary" onClick={() => setStack({ name: 'wallet' })}>{t('wallet.open')}</button></div><FriendsSection ctx={ctx} box={friendsBox} /></>;
    }
  } else if (view?.name === 'yir' && evYear) {
    content = (
      <YearView
        ctx={ctx}
        year={evYear}
        head={
          <div className="dhead">
            <span className="mark" style={{ background: 'linear-gradient(135deg,#f5c34b,#e0962b)', color: '#3b2a00' }}><Icon name="trophy" size={17} /></span>
            <div><div className="k">{t('common.limited12')}</div><h2>{t('yir.bannerB', { y: evYear })}</h2></div>
            <button className="icon-btn" onClick={() => setStack(null)} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
          </div>
        }
        board={ad?.yir && ad?.user ? ad.yir : null}
        onAdd={addNew}
      />
    );
  } else if (tab === 'cost') {
    content = <CostView ctx={ctx} goals={goals} stats={stats} asStats={asStats} avatar={avatar} onOpen={open} onOpenStay={(id) => setStack({ name: 'stay', id })} />;
  } else {
    content = (
      <FlightsView
        ctx={ctx}
        goals={goals}
        selectedId={sel}
        onOpen={open}
        onAdd={addNew}
        onSample={loadSample}
        onFlighty={() => setStack({ name: 'import' })}
        onAircraft={() => setStack({ name: 'aircraft' })}
        onDelete={swipeDelete}
        onProgram={openProgram}
        onAddProgram={(id) => (id ? addProgram(id) : setStack({ name: 'wallet' }))}
        onOpenStay={(id) => setStack({ name: 'stay', id })}
        onAddStay={() => setStack({ name: 'stay' })}
        alliance={alliance}
        setAlliance={setAlliance}
        picking={picking}
        setPicking={setPicking}
        onGroup={groupPicked}
        banner={banner}
        head={<Head title={t('tab.flightsLong')} right={avatar} />}
      />
    );
  }

  const tabsDef = [
    ...(mobile
      ? [['flights', t('tab.flights'), 'list'], ['map', t('tab.map'), 'globe'], ['tier', t('tab.tier'), 'medal'], ['cost', t('tab.cost'), 'won']]
      : [['flights', t('tab.flightsLong'), 'list'], ['tier', t('tab.tierLong'), 'medal'], ['cost', t('tab.cost'), 'won']]),
  ];
  const tabbar = !view && (
    <nav className="tabbar" aria-label={t('nav.main')}>
      <div className="tabs">
        {tabsDef.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); scrollRef.current?.scrollTo?.(0, 0); }} aria-current={tab === id ? 'page' : undefined}>
            <Icon name={icon} size={21} />
            {label}
          </button>
        ))}
      </div>
      <button className="fab" onClick={onFab} aria-label={t('nav.add')} aria-expanded={addMenu}><Icon name="plus" size={26} stroke={2.4} /></button>
      {addMenu && (
        <div className="add-menu" role="menu">
          <button role="menuitem" onClick={() => { setAddMenu(false); addNew(); }}><Icon name="plane" size={18} />{t('nav.addFlight')}</button>
          <button role="menuitem" onClick={() => { setAddMenu(false); setStack({ name: 'stay' }); }}><Icon name="bed" size={18} />{t('nav.addStay')}</button>
        </div>
      )}
    </nav>
  );

  const showGlobe = !mobile || onMap || (mobile && frMap && view?.name === 'friend');
  // 지도도 고른 얼라이언스 칩대로 (호텔 칩이면 숙박 핀만)
  const whenOk = (day) => mapWhen === 'all' || (mapWhen === 'past' ? day < today : day >= today);
  const mapFlights = (alliance === 'ALL' ? flights : alliance === 'HOTEL' ? [] : flights.filter((f) => allianceOf(f) === alliance)).filter((f) => whenOk(f.date));
  // 모바일 지도 아래 카드: 지도에 그려진 항공편 + 숙박(호텔 핀)을 날짜순으로
  const mapStays = alliance === 'ALL' || alliance === 'HOTEL' ? stays.filter((x) => !isBonusStay(x) && (x.lat != null || x.city) && whenOk(x.checkOut || x.checkIn)) : [];
  const mapItems = [
    ...mapFlights.map((f) => ({ id: f.id, key: f.date + (f.dep || '12:00'), day: f.date, f })),
    ...mapStays.map((x) => ({ id: `st-${x.id}`, key: `${x.checkIn}15:00`, day: x.checkOut || x.checkIn, s: x })),
  ].sort((a, b) => a.key.localeCompare(b.key));
  const selItem = (sel && mapItems.find((x) => x.id === sel)) || mapItems.find((x) => x.day >= today) || mapItems.at(-1) || null;
  // 친구 화면을 보고 있으면 지도에 친구의 다가오는 항공편을 그림
  const frOnMap = view?.name === 'friend' ? friends.find((x) => x.uid === view.uid) : null;
  const frFlights = frOnMap ? (frOnMap.upcoming || []).filter((u) => u.date >= today).map((u, i) => ({ ...u, id: `fr-${i}` })) : null;
  // 모바일: 친구 화면의 작은 지도를 누르면 전체 화면 지도로
  const frFull = mobile && frMap && !!frOnMap;
  const myKeys = frFull ? new Set(flights.filter((f) => f.date >= today).map(flightKey)) : null;
  return (
    <div className={`app ${mobile ? 'mob' : 'desk'} ${onMap || frFull ? 'on-map' : ''}`}>
      {showGlobe && (
        <div className="map-layer" id="map">
          <Globe
            flights={frFlights || mapFlights}
            pins={frFlights ? [] : mapStays.map((x) => (x.lat != null ? { id: `st-${x.id}`, lat: x.lat, lon: x.lon, label: x.cityName, title: x.hotel } : { id: `st-${x.id}`, code: x.city }))}
            selectedId={frFull ? frSel : frFlights ? null : sel}
            onSelect={(id) => (frFull ? setFrSel(id) : frFlights ? null : mobile ? setSel(id) : String(id).startsWith('st-') ? setStack({ name: 'stay', id: id.slice(3) }) : open(id))}
            insetLeft={mobile ? 0 : panelW + 32}
            insetBottom={mobile ? 170 : 0}
            today={today}
            fitKey={frOnMap ? `fr:${frOnMap.uid}:${frFull ? 1 : 0}` : `${alliance}:${mapWhen}:${mapFlights.length}:${mapStays.length}`}
          />
          {!frOnMap && (flights.length > 0 || stays.length > 0) && (
            <div className="map-when" role="group" aria-label={t('map.when')}>
              {[['all', t('map.all')], ['past', t('map.past')], ['next', t('map.next')]].map(([k, lb]) => (
                <button key={k} type="button" className={mapWhen === k ? 'on' : ''} aria-pressed={mapWhen === k} onClick={() => setMapWhen(k)}>{lb}</button>
              ))}
            </div>
          )}
          {frOnMap && (!mobile || frFull) && (
            <div className="map-who">
              {frFull && <button className="map-back" onClick={() => setFrMap(false)} aria-label={t('map.toFriend')}><Icon name="back" size={16} /></button>}
              <span>{t('map.friendUpcoming', { name: frOnMap.name || t('common.friend'), n: frFlights.length })}</span>
            </div>
          )}
          <div className="map-ctrls" style={mobile ? { top: 'calc(14px + env(safe-area-inset-top))' } : null}>
            <button onClick={() => document.querySelector('#map .globe').__globe?.zoom(1.6)} aria-label={t('common.zoomIn')}><Icon name="plus" size={18} /></button>
            <button onClick={() => document.querySelector('#map .globe').__globe?.zoom(1 / 1.6)} aria-label={t('common.zoomOut')}><Icon name="minus" size={18} /></button>
            <button onClick={() => { setSel(null); document.querySelector('#map .globe').__globe?.fit(); }} aria-label={t('map.fit')}><Icon name="fit" size={18} /></button>
          </div>
        </div>
      )}
      <aside className="panel" aria-label={t('map.panel')}>
        <div className={`scroll ${view ? 'no-tabs' : ''}`} ref={scrollRef}>{content}</div>
        {!mobile && tabbar}
      </aside>
      {mobile && tabbar}
      {frFull && frFlights.length > 0 && (
        <MapStrip
          items={frFlights.map((u) => ({ id: u.id, render: () => <FriendFlightRow u={u} today={today} same={myKeys.has(flightKey(u))} /> }))}
          ctx={ctx}
          selId={frSel || frFlights[0].id}
          onSel={setFrSel}
          onOpen={() => {}}
        />
      )}
      {onMap && selItem && <MapStrip items={mapItems} ctx={ctx} selId={selItem.id} onSel={setSel} onOpen={(x) => (x.f ? open(x.f.id) : setStack({ name: 'stay', id: x.s.id }))} />}
      {onMap && (flights.length > 0 || stays.length > 0) && !mapItems.length && (
        <div className="map-card" style={{ padding: 16 }}>
          <p style={{ margin: 0 }} className="muted">{mapWhen === 'past' ? t('map.noPast') : mapWhen === 'next' ? t('map.noNext') : t('map.noChip')}</p>
        </div>
      )}
      {onMap && !flights.length && !stays.length && (
        <div className="map-card" style={{ padding: 16 }}>
          <p style={{ margin: 0 }} className="muted">{t('map.emptyHint')}</p>
        </div>
      )}
      {newVer && (
        <div className="update-bar" role="status">
          {t('update.ready')}
          <button onClick={() => location.reload()}>{t('update.reload')}</button>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {typeof toast === 'string' ? toast : <>{toast.text}<button className="toast-undo" onClick={toast.undo}>{t('common.undo')}</button></>}
        </div>
      )}
    </div>
  );
}
