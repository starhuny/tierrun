// 싱가포르항공 크리스플라이어 화면: 지갑 카드, 띠, 티어 추가·수정, 등급 화면, 항공편 적립 카드, 입력 칸
import { useMemo, useState } from 'react';
import { t } from './i18n.js';
import { AIRLINE } from './skypass.js';
import { findAirport, cityName } from './airports.js';
import { fmtNum, fmtDot, fmtDate, daysBetween, todayISO } from './core.js';
import { KF_TIERS, KF_TIER, kfSummary, emFor, kfClassRate, kfDefaultRate, isScoot } from './krisflyer.js';
import { Icon, AirlineMark, Bar, Seg, NumInput, Ring, CardFace, RateSlider } from './ui.jsx';

const city = (c) => cityName(findAirport(c)) || c || '?';
const pct1 = (x) => `${Math.floor(Math.min(1, x) * 1000) / 10}%`;
// 스타얼라이언스(아시아나 제외)와 스쿠트 항공편: 크리스플라이어로 적립할 수 있음
export const kfEligible = (airline) => {
  const a = String(airline || '').toUpperCase();
  return a === 'TR' || (a !== 'OZ' && AIRLINE[a]?.alliance === 'SA');
};

/* ───────── 지갑 카드 ───────── */
export function kfFace(prog, flights, today) {
  const s = kfSummary(prog, flights, today);
  const tt = s.held;
  const target = s.next ? s.next.em : tt.em || 1;
  return {
    bg: tt.bg, ink: tt.ink, en: 'SINGAPORE AIRLINES KRISFLYER', title: tt.en, gem: tt.gem, airline: 'SQ',
    sub: tt.sa ? t('kf.until', { x: tt.sa, d: fmtDot(s.end) }) : t('kf.period', { a: fmtDot(s.start), b: fmtDot(s.end) }),
    foot: <div className="wline"><b>{s.next ? t('kf.toGoal', { g: s.goal, n: fmtNum(s.rem) }) : t('kf.topDone')}</b><span>{fmtNum(s.conf)} EM</span></div>,
    conf: Math.min(1, s.conf / target), plan: Math.min(1, s.all / target) - Math.min(1, s.conf / target),
  };
}

/* ───────── 내 항공편 맨 위 띠 ───────── */
export function KfStrip({ prog, ctx, onClick }) {
  const s = kfSummary(prog, ctx.flights, ctx.today);
  const target = s.next ? s.next.em : 1;
  return (
    <button className="strip as" onClick={onClick} aria-label={t('kf.viewTier')}>
      <div>
        <div className="t"><AirlineMark code="SQ" size="xs" />{t('kf.stripTitle', { name: s.held.name })}{s.next ? (s.retain ? t('as.keep') : ` → ${s.next.name}`) : ''}</div>
        <div className="v num">{s.next ? t('kf.emLeft', { n: fmtNum(s.rem) }) : t('strip.done')}{s.next && s.all > s.conf ? <small className="strip-plan">{t('strip.withPlan', { p: pct1(s.all / target) })}</small> : null}</div>
      </div>
      <div className="num" style={{ fontWeight: 800, fontSize: 18 }}>{s.next ? Math.floor((s.conf / target) * 100) : 100}%</div>
      <Bar conf={Math.min(1, s.conf / target)} plan={Math.min(1, s.all / target) - Math.min(1, s.conf / target)} thin />
    </button>
  );
}

/* ───────── 티어 추가·수정 ───────── */
export function KfTierAdd({ entry, ctx, onSave, onDelete, onClose }) {
  const editing = !!entry;
  const [tier, setTier] = useState(entry?.tier || 'MEMBER');
  const [since, setSince] = useState(entry?.since || ctx.today);
  const [em, setEm] = useState(entry?.em ?? null);
  const [ground, setGround] = useState(entry?.ground ?? null);
  const sa = ctx.flights.filter((f) => f.program !== 'SQ' && kfEligible(f.airline));
  const [convert, setConvert] = useState(true);
  const [ask, setAsk] = useState(false);
  const kfCount = ctx.flights.filter((f) => f.program === 'SQ').length;
  const save = () => {
    const changed = (+em || 0) !== (+entry?.em || 0);
    const emDate = !(+em > 0) ? '' : changed || !entry?.emDate ? todayISO() : entry.emDate;
    onSave({ ...(entry || {}), program: 'SQ', tier, since: since || ctx.today, em: +em || 0, emDate, ground: +ground || 0 }, { convert: convert ? sa.map((f) => f.id) : [] });
  };
  return (
    <div className="fade-in">
      <div className="dhead">
        <AirlineMark code="SQ" />
        <div><div className="k">{editing ? t('as.editTier') : t('as.addTier')}</div><h2>{t('p.SQ.name')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        <div className="field">
          <span>{t('as.heldTier')}</span>
          <div className="tierpick kf">
            {KF_TIERS.map((tt) => (
              <button key={tt.id} type="button" className={tier === tt.id ? 'on' : ''} style={{ background: tt.bg, color: tt.ink }} onClick={() => setTier(tt.id)} aria-pressed={tier === tt.id}>
                <span>{tt.name}{tt.sa ? <small style={{ display: 'block', fontWeight: 700, opacity: 0.75, fontSize: 10 }}>{tt.sa}</small> : null}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="segcard">
          <div className="sh">{t('kf.periodH')}</div>
          <label className="field">
            <span>{tier === 'MEMBER' ? t('kf.sinceMember') : t('kf.sinceTier')}</span>
            <input className="input" type="date" value={since} onChange={(e) => setSince(e.target.value)} />
          </label>
          <p className="help" style={{ margin: 0 }}>{tier === 'MEMBER' ? t('kf.sinceMemberHelp') : t('kf.sinceTierHelp')}</p>
          <label className="field">
            <span>{t('kf.emSoFar')}</span>
            <NumInput value={em} suffix="EM" placeholder="0" onChange={setEm} />
          </label>
          <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('kf.emHelp') }} />
          <label className="field">
            <span>{t('kf.ground')} <span className="faint">{t('ff.optional')}</span></span>
            <NumInput value={ground} suffix="EM" placeholder="0" onChange={setGround} />
          </label>
          <p className="help" style={{ margin: 0 }}>{t('kf.groundHelp')}</p>
        </div>
        {sa.length > 0 && (
          <label className="checkrow">
            <input type="checkbox" checked={convert} onChange={(e) => setConvert(e.target.checked)} />
            <span><span dangerouslySetInnerHTML={{ __html: t('kf.convert', { n: sa.length }) }} /> <small>({[...new Set(sa.map((f) => f.airline))].map((c) => AIRLINE[c]?.name || c).join(', ')})</small></span>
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
        {ask && <p className="help" style={{ margin: 0 }}>{t('kf.removeHelp', { n: kfCount })}</p>}
      </div>
      <div className="sumbar">
        <button className="btn primary block" onClick={save}>{editing ? t('ff.save') : t('as.addWallet')}</button>
      </div>
    </div>
  );
}

/* ───────── 등급 화면 ───────── */
function EmRow({ r, onOpen, today }) {
  const f = r.f;
  return (
    <button className="sprow num" onClick={() => onOpen(f.id)}>
      <AirlineMark code={f.airline} size="sm" />
      <span className="m">
        <b>{city(f.from)} → {city(f.to)}</b>
        <small>{f.airline} {f.flightNo} · {fmtDate(f.date, { weekday: false })}{f.date >= today ? t('as.planned') : ''}{f.award ? t('as.award') : ''}</small>
      </span>
      <span className="v"><b>+{fmtNum(r.em)}</b><small>{r.est ? t('ff.est') : 'EM'}</small></span>
    </button>
  );
}

function Track({ conf, plan }) {
  const max = 50000;
  const marks = KF_TIERS.slice(1);
  return (
    <div className="track">
      <Bar conf={Math.min(1, conf / max)} plan={Math.min(1, (conf + plan) / max) - Math.min(1, conf / max)} />
      <div className="ticks">
        {marks.map((m) => <i key={m.em} className={`tr ${conf >= m.em ? 'got' : conf + plan >= m.em ? 'plan' : ''}`} style={{ left: `${(m.em / max) * 100}%`, '--c': m.gem }} />)}
      </div>
      <div className="tlabels num">
        {marks.map((m) => (
          <span key={m.em} className={m.em === max ? 'end' : ''} style={{ left: `${(m.em / max) * 100}%` }}>
            {t('tier.capMan', { n: m.em / 10000 })}<small>{m.name}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

export function KrisFlyerView({ prog, ctx, head, footer, onOpen }) {
  const { flights, today } = ctx;
  const s = useMemo(() => kfSummary(prog, flights, today), [prog, flights, today]);
  const dleft = daysBetween(today, s.end);
  const target = s.next ? s.next.em : 1;
  return (
    <div className="fade-in">
      {head}
      <div className="pad" style={{ paddingTop: 6 }}>
        <CardFace {...kfFace(prog, flights, today)} />
      </div>
      <div className="goal">
        <h3>{s.next ? t('as.toGoal', { g: s.goal }) : t('kf.topDone')}</h3>
        <div className="scope">{fmtDot(s.start)} ~ {fmtDot(s.end)}{dleft >= 0 ? ` · D-${dleft}` : ` · ${t('kf.ended')}`}</div>
        <div className="ringwrap">
          <Ring conf={s.next ? Math.min(1, s.conf / target) : 1} all={s.next ? Math.min(1, s.all / target) : 1}>
            <b className="num">{s.next ? pct1(s.conf / target) : '100%'}</b>
            <small>{s.next ? t('as.withPlanP', { p: pct1(s.all / target) }) : t('goal.done')}</small>
          </Ring>
          <div className="kv num">
            {s.base > 0 && <div><span className="k">{t('kf.enteredEM')}</span><span className="v">{fmtNum(s.base)}</span></div>}
            <div><span className="k">{t('as.flights')}</span><span className="v">{fmtNum(s.fly)}</span></div>
            {s.ground > 0 && <div><span className="k">{t('kf.groundShort')}</span><span className="v">{fmtNum(s.groundUsed)}{s.groundUsed < s.ground ? <small className="faint"> / {fmtNum(s.ground)}</small> : null}</span></div>}
            <div><span className="k">{t('as.confTotal')}</span><span className="v">{fmtNum(s.conf)}</span></div>
            <div><span className="k">{t('common.planned')}</span><span className="v" style={{ color: 'var(--sky-ink)' }}>+{fmtNum(s.all - s.conf)}</span></div>
            {s.next && <div><span className="k">{t('tier.target')}</span><span className="v">{fmtNum(s.next.em)}</span></div>}
            <div className="legend" style={{ marginTop: 4 }}><span>{t('common.confirmed')}</span><span className="p">{t('common.planned')}</span></div>
          </div>
        </div>
      </div>
      <div className="pad"><Track conf={s.conf} plan={s.all - s.conf} /></div>
      <div className="tiles num" style={{ marginTop: 6 }}>
        <div className="tile"><div className="k">{s.next ? t('as.toGoal', { g: s.goal }) : t('as.nextTier')}</div><div className="v">{s.next ? `${fmtNum(s.rem)} EM` : '–'}</div><div className="s">{s.next ? (s.remPlan === 0 ? t('as.planEnough') : t('kf.planMore', { n: fmtNum(s.remPlan) })) : t('kf.topSub')}</div></div>
        <div className="tile"><div className="k">{t('kf.byEnd')}</div><div className="v">{s.earnedPlan.name}</div><div className="s">{t('as.inclPlan')}</div></div>
        <div className="tile"><div className="k">{t('as.heldNow')}</div><div className="v">{s.held.name}</div><div className="s">{s.held.sa || t('kf.noAlliance')}</div></div>
        <div className="tile"><div className="k">{t('kf.daysLeft')}</div><div className="v">{dleft >= 0 ? `D-${dleft}` : '–'}</div><div className="s">{t('kf.until2', { d: fmtDot(s.end) })}</div></div>
      </div>
      {s.est > 0 && <div className="notice" style={{ margin: '8px 16px 0' }}>{t('kf.estNote', { n: s.est })}</div>}
      <div className="section-h"><span>{t('kf.periodFlights')}</span><span className="faint num">{t('list.cntFlights', { n: s.rows.length })}</span></div>
      {s.rows.length ? s.rows.map((r) => <EmRow key={r.f.id} r={r} onOpen={onOpen} today={today} />) : <p className="muted pad" style={{ margin: '0 20px', fontSize: 14 }}>{t('kf.noFlights')}</p>}
      <p className="basis">{t('kf.basis')}</p>
      {footer}
    </div>
  );
}

/* ───────── 항공편 상세: 적립 카드 ───────── */
export function KfEarnCard({ f, ctx, prog }) {
  const r = emFor(f);
  const past = f.date < ctx.today;
  const s = prog ? kfSummary(prog, ctx.flights, ctx.today) : null;
  const inWin = s && f.date >= s.start && f.date <= s.end;
  return (
    <>
      <div className="card">
        <div className="card-h"><span>{t('kfd.title')}</span><span className="badge cr-SQ">{t('prog.SQ')}</span></div>
        <div className="calc num">
          <span className="muted">{t('asd.calc')}</span><b style={{ fontSize: 14 }}>{r.why}</b>
          {isScoot(f.airline) && <><span className="muted">{t('kfd.scoot')}</span><b style={{ fontSize: 14 }}>× 2.5</b></>}
          <div className="eq">
            <span className="muted">{past ? t('asd.earned') : t('asd.earning')}</span>
            <b>{fmtNum(r.em)}<small style={{ fontSize: 14, marginLeft: 3 }}>EM</small></b>
          </div>
        </div>
        {r.est && <div className="notice" style={{ marginTop: 10 }}>{t('kfd.est')}</div>}
        {!prog && <div className="notice" style={{ marginTop: 10 }}>{t('kfd.noProg')}</div>}
        {s && !inWin && <div className="notice" style={{ marginTop: 10 }}>{t('kfd.outWin', { a: fmtDot(s.start), b: fmtDot(s.end) })}</div>}
      </div>
      {s && s.next && inWin && (
        <div className="card">
          <div className="card-h"><span>{t('kfd.contrib', { g: s.goal })}</span><span className="faint">{past ? t('common.confirmed') : t('common.planned')}</span></div>
          <div className="contrib num">
            <div className="row">
              <span>+{fmtNum(r.em)} EM</span>
              <b>{((r.em / s.next.em) * 100).toFixed(1)}%</b>
              <Bar conf={past ? r.em / s.next.em : 0} plan={past ? 0 : r.em / s.next.em} thin />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── 항공편 입력 칸 ───────── */
export function SqFields({ s, onChange }) {
  const tbl = kfClassRate(s.airline, s.cls);
  const r = emFor({ ...s, rate: tbl ?? s.rate });
  return (
    <>
      <label className="checkrow light">
        <input type="checkbox" checked={!!s.award} onChange={(e) => onChange({ award: e.target.checked })} />
        <span>{t('ff.award')} <small>{t('kf.awardNote')}</small></span>
      </label>
      {!s.award && (
        <>
          {tbl != null ? (
            <div className="help" style={{ marginTop: -4 }}>{t('kf.clsAuto', { c: String(s.cls).toUpperCase(), r: tbl })}</div>
          ) : (
            <>
              <div className="help" style={{ marginTop: -4 }}>{s.cls ? t('kf.clsUnknown', { c: String(s.cls).toUpperCase() }) : t('kf.clsEmpty')}</div>
              <RateSlider value={s.rate ?? kfDefaultRate(s)} onChange={(v) => onChange({ rate: v })} />
            </>
          )}
        </>
      )}
      <div className="miles-out num">
        <div>
          <div className="lab">{r.why}{isScoot(s.airline) ? ' × 2.5' : ''}</div>
          <b>{fmtNum(r.em)}<small style={{ fontSize: 13, marginLeft: 3 }}>{t('kf.emUnit')}</small></b>{r.est && <span className="faint" style={{ marginLeft: 8, fontWeight: 700 }}>{t('ff.est')}</span>}
        </div>
      </div>
    </>
  );
}

export { KF_TIER };
