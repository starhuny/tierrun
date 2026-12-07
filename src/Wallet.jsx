import { t } from './i18n.js';
import { useMemo, useRef, useState } from 'react';
import { TIER, AIRLINE } from './skypass.js';
import { findAirport, cityName } from './airports.js';
import { fmtNum, fmtDot, fmtDate, daysBetween, todayISO } from './core.js';
import {
  AS_TIERS, AS_TIER, METHODS, METHOD, MILESTONES, CAT, METHOD_FROM_YEAR, EXAMPLES,
  asSummary, asYear, compareMethods, tierBySP, spFor, isOneworld, asCategory, msLabel,
} from './alaska.js';
import { PROGRAMS, PROGRAM_LIST, walletOf, allianceLabel, programList } from './wallet.js';
import { Icon, AirlineMark, Bar, Seg, NumInput, Ring, CardFace } from './ui.jsx';
import { acFace } from './Accor.jsx';
export { CardFace };

const city = (c) => cityName(findAirport(c)) || c || '?';
const thisYear = (today) => +today.slice(0, 4);
const man = (n) => t('tier.capMan', { n: n % 10000 === 0 ? n / 10000 : +(n / 10000).toFixed(1) });

function keFace(profile, goals) {
  const tier = TIER[profile?.tier || 'SKYPASS'];
  const g = goals?.headline;
  const o = g ? g.options[g.best] : null;
  const rem = !g ? t('strip.top') : g.done ? t('w.reached', { tier: TIER[g.target].name }) : t('w.toTier', { tier: TIER[g.target].name, x: o.parts.some((p) => p.unit === 'mi') ? t('rem.mi', { n: fmtNum(o.remMi) }) : `${fmtNum(o.remPt)}P` });
  return {
    bg: tier.bg, ink: tier.ink, en: 'KOREAN AIR SKYPASS', title: tier.name, airline: 'KE',
    sub: profile?.periodEnd && (tier.id === 'MC' || tier.id === 'MCS') ? t('tier.until', { d: fmtDot(profile.periodEnd) }) : tier.id === 'MCP' || tier.id === 'MM' ? t('tier.lifetime') : '',
    foot: <div className="wline"><b>{rem}</b>{o && <span>{Math.floor(o.conf * 100)}%</span>}</div>,
    conf: o ? o.conf : null, plan: o ? o.all - o.conf : 0,
  };
}
function asFace(prog, flights, today) {
  const s = asSummary(prog, flights, today);
  const tt = s.held;
  const target = s.next ? s.next.sp : s.earned.sp || 1;
  return {
    bg: tt.bg, ink: tt.ink, en: 'ALASKA ATMOS REWARDS', title: tt.en, gem: tt.gem, airline: 'AS',
    sub: tt.ow ? t('w.ow', { x: tt.ow }) : t('w.owOnly'),
    foot: <div className="wline"><b>{s.next ? t('w.toGoalSp', { g: s.goal, n: fmtNum(s.rem) }) : t('w.topReached', { y: s.year })}</b><span>{s.year} · {fmtNum(s.conf)} SP</span></div>,
    conf: Math.min(1, s.conf / target), plan: Math.min(1, s.all / target) - Math.min(1, s.conf / target),
  };
}
export function faceFor(entry, ctx, goals) {
  if (entry.program === 'KE') return keFace(ctx.profile, goals);
  if (entry.program === 'AS') return asFace(entry, ctx.flights, ctx.today);
  if (entry.program === 'ALL') return acFace(ctx.acProg || entry, ctx.stays || [], ctx.today);
  return null;
}

/* ───────── 처음 시작: 어떤 등급을 관리할지 고르기 ───────── */
const PICK_DESC = {
  get KE() { return t('w.pick.KE'); },
  get AS() { return t('w.pick.AS'); },
  get ALL() { return t('w.pick.ALL'); },
  get TK() { return t('w.pick.TK'); },
};
export function SetupStart({ user, onNext, onSample }) {
  const [name, setName] = useState(user?.name || '');
  const [pick, setPick] = useState([]);
  const toggle = (id) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const ordered = PROGRAM_LIST.filter((p) => pick.includes(p.id)).map((p) => p.id);
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="wallet" size={16} /></span>
        <div><div className="k">{t('w.setupKicker')}</div><h2>{t('w.setupTitle')}</h2></div>
        <span />
      </div>
      <div className="form">
        <label className="field"><span>{t('w.name')}</span><input className="input" value={name} placeholder={t('w.namePh')} onChange={(e) => setName(e.target.value)} /></label>
        <div className="field">
          <span>{t('w.pickLabel')} <span className="faint">{t('w.pickMany')}</span></span>
          <div className="spick">
            {programList(null).map((p) => {
              const on = pick.includes(p.id);
              return (
                <button key={p.id} type="button" className={`${on ? 'on' : ''} ${p.soon ? 'soon' : ''}`} disabled={p.soon} onClick={() => toggle(p.id)} aria-pressed={on}>
                  <AirlineMark code={p.airline} />
                  <span>
                    <b>{p.name}</b>
                    <small>{allianceLabel(p.alliance)} · {p.soon ? t('w.soon') : PICK_DESC[p.id]}</small>
                  </span>
                  <span className="ck">{on && <Icon name="check" size={14} stroke={3} />}</span>
                </button>
              );
            })}
          </div>
        </div>
        <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('w.pickHelp') }} />
      </div>
      <div className="sumbar">
        {onSample && <button className="btn ghost block" onClick={onSample}>{t('w.sampleFirst')}</button>}
        <button className="btn primary block" disabled={!pick.length} onClick={() => onNext({ name: name.trim(), programs: ordered })}>
          {pick.length ? t('w.next', { list: ordered.map((id) => PROGRAMS[id].short).join(', ') }) : t('w.pick1')}
        </button>
      </div>
    </div>
  );
}

/* ───────── 지갑 ───────── */
export function WalletView({ ctx, goals, user, onOpen, onAdd, onSettings, onAppSettings, onEditProgram, onFriends, onReorder, onRename, onClose }) {
  const wallet = walletOf(ctx.profile);
  const [edit, setEdit] = useState(false);
  const shown = ctx.profile?.name || user?.name || '';
  const [nm, setNm] = useState(null); // 이름 고치는 중이면 입력값
  const saveName = () => {
    const v = (nm || '').trim().slice(0, 20);
    if (v && v !== ctx.profile?.name) onRename?.(v);
    setNm(null);
  };
  const missing = programList(ctx.profile).filter((p) => !wallet.some((w) => w.program === p.id));
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="wallet" size={16} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          {nm != null ? (
            <form className="name-edit" onSubmit={(e) => { e.preventDefault(); saveName(); }}>
              <input className="input" autoFocus value={nm} maxLength={20} placeholder={t('w.namePh')} onChange={(e) => setNm(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Escape' && setNm(null)} aria-label={t('w.namePh')} />
            </form>
          ) : (
            <button type="button" className="k name-btn" onClick={() => onRename && setNm(shown)} aria-label={t('w.rename')}>
              {shown || t('w.myWallet')}{onRename && <Icon name="edit" size={13} />}
            </button>
          )}
          <h2>{t('strip.wallet')}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      {edit ? (
        <Reorder wallet={wallet} onDone={(w) => { onReorder(w); setEdit(false); }} />
      ) : (
        <div className="wstack">
          {/* 1순위가 맨 앞(맨 아래, 다 보이는 카드)에 오도록 거꾸로 쌓음 */}
          {[...wallet].reverse().map((w) => {
            const f = faceFor(w, ctx, goals);
            return f && (
              <button key={w.program} className="wcard" onClick={() => onOpen(w.program)} aria-label={t('w.openCard', { name: PROGRAMS[w.program].name })}>
                <CardFace {...f} />
              </button>
            );
          })}
        </div>
      )}
      <div className="wbtns">
        {!edit && wallet.length > 1 && <button className="btn sm ghost" onClick={() => setEdit(true)}><Icon name="list" size={15} />{t('w.reorder')}</button>}
        {!edit && <p className="help" style={{ margin: 0, textAlign: 'center' }}>{t('w.orderHelp')}</p>}
      </div>
      <div className="section-h"><span>{t('w.addTier')}</span></div>
      <div className="pad" style={{ display: 'grid', gap: 8 }}>
        {missing.map((p) => (
          <button key={p.id} className={`wadd ${p.soon ? 'soon' : ''}`} onClick={() => !p.soon && onAdd(p.id)} disabled={p.soon}>
            <AirlineMark code={p.airline} size="sm" />
            <span><b>{p.name}</b><small>{allianceLabel(p.alliance)}{p.soon ? ` · ${t('w.soon')}` : ''}</small></span>
            {!p.soon && <Icon name="plus" size={18} />}
          </button>
        ))}
        {!missing.filter((p) => !p.soon).length && <p className="help" style={{ margin: 0 }}>{t('w.allAdded')}</p>}
      </div>
      <div className="section-h"><span>{t('w.menu')}</span></div>
      <div className="pad" style={{ display: 'grid', gap: 8, paddingBottom: 24 }}>
        {/* 지갑에 있는 프로그램마다 설정 (지갑 순서대로) */}
        {wallet.map((w) => (
          <button key={w.program} className="wmenu" onClick={() => (w.program === 'KE' ? onSettings() : onEditProgram(w.program))}>
            <AirlineMark code={PROGRAMS[w.program].airline} size="xs" />
            <span>{t('w.settingsOf', { name: PROGRAMS[w.program].short })}<small>{w.program === 'KE' ? t('w.setKE') : w.program === 'ALL' ? t('w.setALL') : t('w.setAS')}</small></span>
            <Icon name="chev" size={16} />
          </button>
        ))}
        {!wallet.some((w) => w.program === 'KE') && <button className="wmenu" onClick={onSettings}><Icon name="user" size={18} /><span>{t('w.dataAccount')}<small>{t('w.dataAccountSub')}</small></span><Icon name="chev" size={16} /></button>}
        {onFriends && <button className="wmenu" onClick={onFriends}><Icon name="user" size={18} />{t('w.friends')}<Icon name="chev" size={16} /></button>}
        {onAppSettings && <button className="wmenu" onClick={onAppSettings}><Icon name="gear" size={18} /><span>{t('as2.title')}<small>{t('as2.menuSub')}</small></span><Icon name="chev" size={16} /></button>}
      </div>
    </div>
  );
}

// 끌어서 순서 바꾸기 (손잡이를 잡고 위아래로)
const ROW_H = 64;
function Reorder({ wallet, onDone }) {
  const [list, setList] = useState(wallet);
  const [drag, setDrag] = useState(null); // { i, dy }
  const start = useRef(0);
  const target = drag ? Math.max(0, Math.min(list.length - 1, drag.i + Math.round(drag.dy / ROW_H))) : -1;
  const down = (i) => (e) => {
    start.current = e.clientY;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    setDrag({ i, dy: 0 });
  };
  const move = (e) => drag && setDrag({ ...drag, dy: e.clientY - start.current });
  const up = () => {
    if (!drag) return;
    const n = [...list];
    const [x] = n.splice(drag.i, 1);
    n.splice(target, 0, x);
    setList(n);
    setDrag(null);
  };
  const shift = (i) => {
    if (!drag || i === drag.i) return 0;
    if (drag.i < i && i <= target) return -ROW_H;
    if (target <= i && i < drag.i) return ROW_H;
    return 0;
  };
  return (
    <div className="pad">
      <p className="help" style={{ margin: '0 2px 8px' }}>{t('w.reorderHelp')}</p>
      <div className="wreorder" style={{ height: list.length * ROW_H }}>
        {list.map((w, i) => {
          const p = PROGRAMS[w.program];
          const y = i * ROW_H + (drag?.i === i ? drag.dy : shift(i));
          return (
            <div key={w.program} className={`wrow ${drag?.i === i ? 'drag' : ''}`} style={{ transform: `translateY(${y}px)`, transition: drag?.i === i ? 'none' : 'transform .18s ease' }}>
              <span className="num faint">{i + 1}</span>
              <AirlineMark code={p.airline} size="sm" />
              <b>{p.name}</b>
              <span className="handle" onPointerDown={down(i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={t('w.drag')}><Icon name="grip" size={20} /></span>
            </div>
          );
        })}
      </div>
      <button className="btn primary block" style={{ marginTop: 12 }} onClick={() => onDone(list)}>{t('w.saveOrder')}</button>
    </div>
  );
}

/* ───────── 티어 추가·수정 (알래스카) ───────── */
export function TierAddView({ program, entry, ctx, onSave, onDelete, onClose }) {
  const yr = thisYear(ctx.today);
  const editing = !!entry;
  const [tier, setTier] = useState(entry?.tier || 'MEMBER');
  const [sp, setSp] = useState(entry?.sp ?? null);
  const [method, setMethod] = useState(entry?.method || 'distance');
  const ow = ctx.flights.filter((f) => f.program !== 'AS' && isOneworld(f.airline));
  const [convert, setConvert] = useState(true);
  const [ask, setAsk] = useState(false);
  const asCount = ctx.flights.filter((f) => f.program === 'AS').length;
  if (program !== 'AS') return null;
  const save = () => {
    const changed = (+sp || 0) !== (+entry?.sp || 0);
    const spDate = !(+sp > 0) ? '' : changed || !entry?.spDate ? todayISO() : entry.spDate;
    onSave({ ...(entry || {}), program: 'AS', tier, sp: +sp || 0, spDate, method, rewards: entry?.rewards || {} }, { convert: convert ? ow.map((f) => f.id) : [] });
  };
  return (
    <div className="fade-in">
      <div className="dhead">
        <AirlineMark code="AS" />
        <div><div className="k">{editing ? t('as.editTier') : t('as.addTier')}</div><h2>{t('as.title')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        <div className="field">
          <span>{t('as.heldTier')}</span>
          <div className="tierpick">
            {AS_TIERS.map((tt) => (
              <button key={tt.id} type="button" className={tier === tt.id ? 'on' : ''} style={{ background: tt.bg, color: tt.ink }} onClick={() => setTier(tt.id)} aria-pressed={tier === tt.id}>
                <span>{tt.name}{tt.ow ? <small style={{ display: 'block', fontWeight: 700, opacity: 0.75, fontSize: 10 }}>{tt.ow}</small> : null}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="segcard">
          <div className="sh">{t('as.yrSP', { y: yr })}</div>
          <label className="field">
            <span>{t('as.spSoFar')}</span>
            <NumInput value={sp} suffix="SP" placeholder="0" onChange={setSp} />
          </label>
          <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('as.spHelp') }} />
        </div>
        <div className="segcard">
          <div className="sh">{t('as.methodYr', { y: METHOD_FROM_YEAR })}</div>
          <div className="mpick">
            {METHODS.map((m) => (
              <button key={m.id} type="button" className={method === m.id ? 'on' : ''} onClick={() => setMethod(m.id)} aria-pressed={method === m.id}>
                <span className="r" aria-hidden="true" />
                <span><b>{m.name}</b><small>{m.desc}</small><small className="good">{t('as.good', { x: m.good })}</small></span>
              </button>
            ))}
          </div>
          <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('as.methodHelp', { y: METHOD_FROM_YEAR, y0: METHOD_FROM_YEAR - 1 }) }} />
        </div>
        {ow.length > 0 && (
          <label className="checkrow">
            <input type="checkbox" checked={convert} onChange={(e) => setConvert(e.target.checked)} />
            <span><span dangerouslySetInnerHTML={{ __html: t('as.convertOw', { n: ow.length }) }} /> <small>({[...new Set(ow.map((f) => f.airline))].map((c) => AIRLINE[c]?.name || c).join(', ')})</small></span>
          </label>
        )}
        {editing && (
          ask ? (
            <div className="row2">
              <button className="btn sm danger" onClick={onDelete}>{t('as.removeWallet')}</button>
              <button className="btn sm ghost" onClick={() => setAsk(false)}>{t('list.cancel')}</button>
            </div>
          ) : (
            <button className="btn sm ghost danger-t" onClick={() => setAsk(true)}><Icon name="trash" size={15} />{t('as.removeWallet')}</button>
          )
        )}
        {ask && <p className="help" style={{ margin: 0 }}>{t('as.removeHelp', { n: asCount })}</p>}
      </div>
      <div className="sumbar">
        <button className="btn primary block" onClick={save}>{editing ? t('ff.save') : t('as.addWallet')}</button>
      </div>
    </div>
  );
}

/* ───────── 알래스카 상세 ───────── */
function Track({ conf, plan }) {
  const max = conf + plan >= 76000 ? 135000 : 80000;
  const marks = [...MILESTONES.map((m) => ({ sp: m.sp, ms: true })), ...AS_TIERS.slice(1).filter((x) => x.sp <= max).map((x) => ({ sp: x.sp, t: x }))].sort((a, b) => a.sp - b.sp);
  return (
    <div className="track">
      <Bar conf={Math.min(1, conf / max)} plan={Math.min(1, (conf + plan) / max) - Math.min(1, conf / max)} />
      <div className="ticks">
        {marks.map((m) => (
          <i key={m.sp} className={`${m.ms ? 'ms' : 'tr'} ${conf >= m.sp ? 'got' : conf + plan >= m.sp ? 'plan' : ''}`} style={{ left: `${(m.sp / max) * 100}%`, ...(m.t ? { '--c': m.t.gem } : {}) }} />
        ))}
      </div>
      <div className="tlabels num">
        {marks.map((m) => (
          <span key={m.sp} className={m.sp === max ? 'end' : ''} style={{ left: `${(m.sp / max) * 100}%` }}>
            {man(m.sp)}{m.t && <small>{m.t.name}</small>}
          </span>
        ))}
      </div>
    </div>
  );
}

function SpRow({ r, onOpen, today }) {
  const f = r.f;
  return (
    <button className="sprow num" onClick={() => onOpen(f.id)}>
      <AirlineMark code={f.airline} size="sm" />
      <span className="m">
        <b>{city(f.from)} → {city(f.to)}</b>
        <small>{f.airline} {f.flightNo} · {fmtDate(f.date, { weekday: false })}{f.date >= today ? t('as.planned') : ''}{f.award ? t('as.award') : ''}</small>
      </span>
      <span className="v"><b>+{fmtNum(r.sp)}</b><small>{r.est ? t('ff.est') : 'SP'}</small></span>
    </button>
  );
}

export function AlaskaView({ prog, ctx, head, footer, onEdit, onBack, onSetMethod, onRewards, onOpen }) {
  const { flights, today } = ctx;
  const yr0 = thisYear(today);
  const years = [yr0, yr0 + 1];
  const [yr, setYr] = useState(yr0);
  const [tab, setTab] = useState('prog');
  const s = useMemo(() => asSummary(prog, flights, today, yr), [prog, flights, today, yr]);
  const held = s.held;
  const dleft = daysBetween(today, s.deadline);
  return (
    <div className="fade-in">
      {head || (
        <div className="dhead">
          <button className="icon-btn" onClick={onBack} aria-label={t('as.toWallet')}><Icon name="back" size={18} /></button>
          <div><div className="k">{t('as.owWallet')}</div><h2>{t('as.short')}</h2></div>
          <button className="icon-btn" onClick={onEdit} aria-label={t('as.editTier')}><Icon name="edit" size={17} /></button>
        </div>
      )}
      <div className="pad" style={{ paddingTop: 6 }}>
        <CardFace {...asFace(prog, flights, today)} />
      </div>
      <div className="pad" style={{ marginTop: 12, display: 'grid', gap: 8 }}>
        <Seg small light options={years.map((y) => [y, t('as.yr', { y })])} value={yr} onChange={setYr} />
        <Seg small options={[['prog', t('as.tabProg')], ['ms', t('as.tabMs')], ['cmp', t('as.tabCmp')]]} value={tab} onChange={setTab} />
      </div>

      {tab === 'prog' && (
        <>
          <div className="goal">
            <h3>{s.next ? t('as.toGoal', { g: s.goal }) : t('as.topDone')}</h3>
            <div className="scope">{yr}.01.01 ~ {yr}.12.31{dleft >= 0 && yr === yr0 ? ` · D-${dleft}` : ''} · {yr < METHOD_FROM_YEAR ? t('as.legacyRule') : METHOD[s.method].name}</div>
            <div className="ringwrap">
              <Ring conf={s.next ? Math.min(1, s.conf / s.next.sp) : 1} all={s.next ? Math.min(1, s.all / s.next.sp) : 1}>
                <b className="num">{s.next ? pct1(s.conf / s.next.sp) : '100%'}</b>
                <small>{s.next ? t('as.withPlanP', { p: pct1(s.all / s.next.sp) }) : t('goal.done')}</small>
              </Ring>
              <div className="kv num">
                {s.base > 0 && <div><span className="k">{t('as.enteredSP')}</span><span className="v">{fmtNum(s.base)}</span></div>}
                <div><span className="k">{t('as.flights')}</span><span className="v">{fmtNum(s.conf - s.base)}</span></div>
                <div><span className="k">{t('as.confTotal')}</span><span className="v">{fmtNum(s.conf)}</span></div>
                <div><span className="k">{t('common.planned')}</span><span className="v" style={{ color: 'var(--sky-ink)' }}>+{fmtNum(s.plan)}</span></div>
                {s.next && <div><span className="k">{t('tier.target')}</span><span className="v">{fmtNum(s.next.sp)}</span></div>}
                <div className="legend" style={{ marginTop: 4 }}><span>{t('common.confirmed')}</span><span className="p">{t('common.planned')}</span></div>
              </div>
            </div>
          </div>
          <div className="pad"><Track conf={s.conf} plan={s.plan} /></div>
          <div className="tiles num" style={{ marginTop: 6 }}>
            <div className="tile"><div className="k">{s.next ? t('as.toGoal', { g: s.goal }) : t('as.nextTier')}</div><div className="v">{s.next ? `${fmtNum(s.rem)} SP` : '–'}</div><div className="s">{s.next ? (s.remPlan === 0 ? t('as.planEnough') : t('as.planMore', { n: fmtNum(s.remPlan) })) : t('as.titanium')}</div></div>
            <div className="tile"><div className="k">{t('as.nextYrTier', { y: yr + 1 })}</div><div className="v">{s.earnedPlan.name}</div><div className="s">{s.earnedPlan.ow ? `${t('w.ow', { x: s.earnedPlan.ow })} · ` : ''}{t('as.inclPlan')}</div></div>
            <div className="tile"><div className="k">{t('as.nextMs')}</div><div className="v">{s.nextMs ? `${man(s.nextMs.sp)} SP` : t('as.allDone')}</div><div className="s">{s.nextMs ? `${t('as.spLeft', { n: fmtNum(s.nextMs.sp - s.conf) })}${s.all >= s.nextMs.sp ? t('as.onTrack') : s.plan > 0 ? t('as.withPlanN', { n: fmtNum(s.nextMs.sp - s.all) }) : ''}` : t('as.pickRewards')}</div></div>
            <div className="tile"><div className="k">{t('as.heldNow')}</div><div className="v">{held.name}</div><div className="s">{held.bonus ? t('as.bonusPct', { n: held.bonus }) : t('as.noBonus')}</div></div>
          </div>
          {s.est > 0 && <div className="notice" style={{ margin: '8px 16px 0' }}>{t('as.estNote', { n: s.est })}</div>}
          <div className="section-h"><span>{t('as.yrFlights', { y: yr })}</span><span className="faint num">{t('list.cntFlights', { n: s.rows.length })}</span></div>
          {s.rows.length ? s.rows.map((r) => <SpRow key={r.f.id} r={r} onOpen={onOpen} today={today} />) : <p className="muted pad" style={{ margin: '0 20px', fontSize: 14 }}>{t('as.noFlights')}</p>}
          <p className="basis">{t('as.basis')}</p>
        </>
      )}

      {tab === 'ms' && <MilestonesTab prog={prog} s={s} yr={yr} onRewards={onRewards} />}
      {tab === 'cmp' && <CompareTab prog={prog} ctx={ctx} yr={yr} onSetMethod={onSetMethod} onOpen={onOpen} />}
      {footer}
    </div>
  );
}

function MilestonesTab({ prog, s, yr, onRewards }) {
  const picked = prog.rewards?.[yr] || {};
  const items = [...MILESTONES.map((m) => ({ ...m, kind: 'ms' })), ...AS_TIERS.slice(1).map((x) => ({ sp: x.sp, kind: 'tier', t: x }))].sort((a, b) => a.sp - b.sp);
  return (
    <div className="pad" style={{ marginTop: 14 }}>
      <Track conf={s.conf} plan={s.plan} />
      <div className="mslist">
        {items.map((m) => {
          const got = s.conf >= m.sp, plan = !got && s.all >= m.sp;
          const mine = picked[m.sp] || [];
          return (
            <div key={`${m.kind}${m.sp}`} className={`msrow ${got ? 'got' : plan ? 'plan' : ''} ${m.kind}`}>
              <span className="dot" style={m.t ? { '--c': m.t.gem } : null}>{got && <Icon name="check" size={13} stroke={3} />}</span>
              <div>
                <div className="mh num">
                  <b>{m.kind === 'tier' ? t('as.msTier', { name: m.t.name, ow: m.t.ow }) : t('as.msPick', { x: man(m.sp), n: m.pick })}</b>
                  <span className={got ? 'ok' : ''}>{got ? t('goal.done') : plan ? t('goal.doneWithPlan') : t('as.msLeft', { n: fmtNum(m.sp - s.conf), p: s.plan > 0 ? t('as.withPlanN', { n: fmtNum(m.sp - s.all) }) : '' })}</span>
                </div>
                <div className="faint num" style={{ fontSize: 12 }}>{fmtNum(m.sp)} SP{m.kind === 'tier' ? t('as.msTierLine', { y: yr + 1, b: m.t.bonus }) : ''}</div>
                {m.kind === 'ms' && (
                  <div className="ropts">
                    {m.options.map(([id, label]) => {
                      const on = mine.includes(id);
                      return (
                        <button
                          key={id}
                          className={`ropt ${on ? 'on' : ''}`}
                          disabled={!got}
                          onClick={() => {
                            const next = on ? mine.filter((x) => x !== id) : [...mine, id].slice(-m.pick);
                            onRewards(yr, m.sp, next);
                          }}
                          aria-pressed={on}
                        >
                          {on && <Icon name="check" size={12} stroke={3} />}{msLabel(id) || label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {m.kind === 'ms' && got && mine.length < m.pick && <div className="help">{t('as.msRecord', { n: m.pick })}</div>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="basis" style={{ padding: '12px 4px' }}>{t('as.msNote')}</p>
    </div>
  );
}

function CompareTab({ prog, ctx, yr, onSetMethod, onOpen }) {
  const { flights, today } = ctx;
  const c = useMemo(() => compareMethods(prog, flights, yr, today), [prog, flights, yr, today]);
  const [open, setOpen] = useState(false);
  const [ex, setEx] = useState(false);
  const max = Math.max(1, ...c.list.map((m) => m.total));
  const mine = prog.method || 'distance';
  const base = yr === thisYear(today) && prog.spDate && +prog.spDate.slice(0, 4) === yr ? +prog.sp || 0 : 0;
  const rows = c.list[0].rows.map((r, i) => ({ f: r.f, v: c.list.map((m) => m.rows[i]) }));
  const cur = c.list.find((m) => m.id === mine);
  const diff = c.best.total - cur.total;
  return (
    <div className="pad" style={{ marginTop: 14 }}>
      {yr < METHOD_FROM_YEAR && <div className="notice info" style={{ marginBottom: 10 }}>{t('as.cmpLegacy', { y: yr, y2: METHOD_FROM_YEAR })}</div>}
      {!c.list[0].rows.length ? (
        <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('as.cmpNone', { y: yr })}</p></div>
      ) : (
        <>
          <div className="card">
            <div className="card-h"><span>{t('as.cmpBasis', { y: yr, n: rows.length })}</span>{base > 0 && <span className="faint">{t('as.cmpExcl', { n: fmtNum(base) })}</span>}</div>
            <div className="cmp">
              {c.list.map((m) => {
                const tt = tierBySP(m.total + base);
                return (
                  <div key={m.id} className={`cmpbar ${m.id === c.best.id ? 'best' : ''}`}>
                    <div className="h num">
                      <b>{m.name}</b>
                      {m.id === c.best.id && <span className="badge good">{t('as.best')}</span>}
                      {m.id === mine && yr >= METHOD_FROM_YEAR && <span className="badge">{t('as.mine')}</span>}
                      <span className="v">{fmtNum(m.total)} SP</span>
                    </div>
                    <Bar conf={m.conf / max} plan={m.plan / max} thin done={m.id === c.best.id} />
                    <div className="help num">{tt.id !== 'MEMBER' ? t('as.tierNextYr', { y: yr + 1, name: tt.name }) : t('as.noTierNextYr', { y: yr + 1 })}{base ? t('as.inclEntered') : ''}{m.est ? t('as.inclEst', { n: m.est }) : ''}</div>
                  </div>
                );
              })}
            </div>
            {yr >= METHOD_FROM_YEAR && (diff > 0 ? (
              <div className="cmp-say">
                <span dangerouslySetInnerHTML={{ __html: t('as.better', { best: c.best.name, cur: cur.name, n: fmtNum(diff) }) }} />
                <button className="btn sm sky" onClick={() => onSetMethod(c.best.id)}>{t('as.switchTo', { name: c.best.name })}</button>
              </div>
            ) : <div className="cmp-say ok" dangerouslySetInnerHTML={{ __html: t('as.alreadyBest', { cur: cur.name }) }} />)}
          </div>
          <button className="more-btn" style={{ width: '100%', margin: '10px 0 4px' }} onClick={() => setOpen((v) => !v)}>{open ? t('as.perFlightClose') : t('as.perFlightOpen')} <Icon name="chev" size={14} /></button>
          {open && (
            <div className="cmptable num">
              <div className="th"><span>{t('as.flights')}</span>{c.list.map((m) => <span key={m.id}>{m.short}</span>)}</div>
              {rows.map(({ f, v }) => {
                const hi = Math.max(...v.map((x) => x.sp));
                const cat = asCategory(f);
                return (
                  <button key={f.id} className="tr" onClick={() => onOpen(f.id)}>
                    <span className="fl"><b>{f.from}→{f.to}</b><small>{f.airline}{f.flightNo} · {f.award ? t('as.awardShort') : CAT[cat.cat]?.name}</small></span>
                    {v.map((x, i) => <span key={i} className={x.sp === hi && hi > 0 ? 'hi' : ''}>{fmtNum(x.sp)}{x.est ? <sup>*</sup> : null}</span>)}
                  </button>
                );
              })}
              <p className="help" style={{ margin: '6px 2px 0' }}>{t('as.estMark')}</p>
            </div>
          )}
        </>
      )}
      <div className="card" style={{ marginTop: 12 }}>
        <div className="card-h"><span>{t('as.howCalc')}</span></div>
        <div className="mlist">
          {METHODS.map((m) => <div key={m.id}><b>{m.name}</b><span>{m.desc}</span></div>)}
          <div><b>{t('as.dollarPartner')}</b><span>{t('as.dollarPartnerDesc')}</span></div>
        </div>
        <button className="link" style={{ fontSize: 13, marginTop: 8 }} onClick={() => setEx((v) => !v)}>{ex ? t('as.exClose') : t('as.exOpen')}</button>
        {ex && (
          <div className="cmptable num" style={{ marginTop: 8 }}>
            <div className="th"><span>{t('as.ex')}</span><span>{t('as.m.distance.short')}</span><span>{t('as.m.dollar.short')}</span><span>{t('as.m.segment.short')}</span></div>
            {EXAMPLES.map((e, i) => (
              <div key={e.label} className="tr">
                <span className="fl"><b>{t(`as.ex${i + 1}`)}</b><small>{e.f.usd ? `$${e.f.usd} · ` : ''}{t('unit.miles', { n: fmtNum(e.f.baseMiles) })}</small></span>
                {['distance', 'dollar', 'segment'].map((m) => <span key={m}>{fmtNum(spFor(e.f, m).sp)}</span>)}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="basis" style={{ padding: '12px 4px' }}>{t('as.methodNote', { y: METHOD_FROM_YEAR })}</p>
    </div>
  );
}

/* ───────── 등급 현황 탭 맨 위: 지갑 순서대로 프로그램 고르기 ───────── */
export function ProgSwitch({ list, value, onChange, onEdit }) {
  return (
    <div className="pswitch">
      <div className="pchips" role="tablist" aria-label={t('w.progChips')}>
        {list.map((w) => {
          const p = PROGRAMS[w.program];
          return (
            <button key={w.program} role="tab" aria-selected={value === w.program} className={value === w.program ? 'on' : ''} onClick={() => onChange(w.program)}>
              <AirlineMark code={p.airline} size="xs" />{p.short}
            </button>
          );
        })}
      </div>
      {onEdit && <button className="link" onClick={onEdit}>{t('w.edit')}</button>}
    </div>
  );
}

const pct1 = (x) => `${Math.floor(Math.min(1, x) * 1000) / 10}%`;

/* ───────── 내 항공편 맨 위 띠 (알래스카) ───────── */
export function AsStrip({ prog, ctx, onClick }) {
  const s = asSummary(prog, ctx.flights, ctx.today);
  const target = s.next ? s.next.sp : 1;
  return (
    <button className="strip as" onClick={onClick} aria-label={t('as.viewTier')}>
      <div>
        <div className="t"><AirlineMark code="AS" size="xs" />{t('as.stripTitle', { name: s.held.name })}{s.next ? (s.next.sp <= s.held.sp ? t('as.keep') : ` → ${s.next.name}`) : ''}</div>
        <div className="v num">{s.next ? t('as.spLeft', { n: fmtNum(s.rem) }) : t('strip.done')}{s.next && s.all > s.conf ? <small className="strip-plan">{t('strip.withPlan', { p: pct1(s.all / target) })}</small> : null}</div>
      </div>
      <div className="num" style={{ fontWeight: 800, fontSize: 18 }}>{s.next ? Math.floor((s.conf / target) * 100) : 100}%</div>
      <Bar conf={Math.min(1, s.conf / target)} plan={Math.min(1, s.all / target) - Math.min(1, s.conf / target)} thin />
    </button>
  );
}
