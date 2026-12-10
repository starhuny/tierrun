// 파라타항공 마일리지 화면 (실험실): 지갑 카드, 띠, 추가·삭제, 적립 화면, 항공편 적립 카드, 입력 칸
import { useMemo, useState } from 'react';
import { t } from './i18n.js';
import { findAirport, cityName } from './airports.js';
import { fmtNum, fmtDot, fmtDate } from './core.js';
import { paSummary, paMilesFor, paExpiry, paRouteKnown, paClassRate, PA_START } from './parata.js';
import { Icon, AirlineMark, CardFace, RateSlider } from './ui.jsx';

const city = (c) => cityName(findAirport(c)) || c || '?';
// 파라타 홈페이지 남색(#0d2559) 기준
export const PA_BG = 'linear-gradient(135deg,#253b6b 0%,#0d2559 55%,#091a40 100%)';
const BG = PA_BG;

/* ───────── 지갑 카드 ───────── */
export function paFace(flights, today) {
  const s = paSummary(flights, today);
  return {
    bg: BG, ink: '#ffffff', en: 'PARATA AIR · CLUB PARATA', title: t('pa.cardTitle', { n: fmtNum(s.balance) }), gem: null, airline: 'WE',
    sub: s.plan ? t('pa.cardPlan', { n: fmtNum(s.plan) }) : t('pa.cardSub'),
    foot: <div className="wline"><b>{t('pa.yearLine', { y: s.year, n: fmtNum(s.yearConf) })}</b><span>{s.nextExp ? t('pa.expLine', { d: fmtDot(s.nextExp), n: fmtNum(s.expiring) }) : t('pa.lab')}</span></div>,
    conf: null,
  };
}

/* ───────── 내 항공편 맨 위 띠 ───────── */
export function PaStrip({ ctx, onClick }) {
  const s = paSummary(ctx.flights, ctx.today);
  return (
    <button className="strip as" onClick={onClick} aria-label={t('pa.view')}>
      <div>
        <div className="t"><AirlineMark code="WE" size="xs" />{t('pa.stripTitle')}<span className="badge gray" style={{ marginLeft: 6 }}>{t('pa.lab')}</span></div>
        <div className="v num">{t('pa.balance', { n: fmtNum(s.balance) })}{s.plan ? <small className="strip-plan">{t('pa.plusPlan', { n: fmtNum(s.plan) })}</small> : null}</div>
      </div>
      <div className="num" style={{ fontWeight: 800, fontSize: 15 }}>{t('pa.yearShort', { y: s.year, n: fmtNum(s.yearConf) })}</div>
    </button>
  );
}

/* ───────── 지갑에 추가·삭제 ───────── */
export function PaTierAdd({ entry, ctx, onSave, onDelete, onClose }) {
  const editing = !!entry;
  const we = ctx.flights.filter((f) => f.airline === 'WE' && f.program !== 'WE');
  const [convert, setConvert] = useState(true);
  const [ask, setAsk] = useState(false);
  const cnt = ctx.flights.filter((f) => f.program === 'WE').length;
  return (
    <div className="fade-in">
      <div className="dhead">
        <AirlineMark code="WE" />
        <div><div className="k">{t('pa.kicker')}</div><h2>{t('p.WE.name')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        <div className="notice info">{t('pa.labNote')}</div>
        <div className="segcard">
          <div className="sh">{t('pa.howH')}</div>
          <p className="help" style={{ margin: 0 }}>{t('pa.how1')}</p>
          <p className="help" style={{ margin: 0 }}>{t('pa.how2')}</p>
          <p className="help" style={{ margin: 0 }}>{t('pa.how3')}</p>
        </div>
        {!editing && we.length > 0 && (
          <label className="checkrow">
            <input type="checkbox" checked={convert} onChange={(e) => setConvert(e.target.checked)} />
            <span dangerouslySetInnerHTML={{ __html: t('pa.convert', { n: we.length }) }} />
          </label>
        )}
        {editing && (ask ? (
          <div className="row2">
            <button className="btn sm danger" onClick={onDelete}>{t('as.removeWallet')}</button>
            <button className="btn sm ghost" onClick={() => setAsk(false)}>{t('list.cancel')}</button>
          </div>
        ) : (
          <button className="btn sm ghost danger-t" onClick={() => setAsk(true)}><Icon name="trash" size={15} />{t('as.removeWallet')}</button>
        ))}
        {ask && <p className="help" style={{ margin: 0 }}>{t('pa.removeHelp', { n: cnt })}</p>}
      </div>
      {!editing && (
        <div className="sumbar">
          <button className="btn primary block" onClick={() => onSave({ program: 'WE' }, { convert: convert ? we.map((f) => f.id) : [] })}>{t('as.addWallet')}</button>
        </div>
      )}
    </div>
  );
}

/* ───────── 적립 화면 ───────── */
export function ParataView({ ctx, head, footer, onOpen }) {
  const { flights, today } = ctx;
  const s = useMemo(() => paSummary(flights, today), [flights, today]);
  return (
    <div className="fade-in">
      {head}
      <div className="pad" style={{ paddingTop: 6 }}>
        <CardFace {...paFace(flights, today)} />
      </div>
      <div className="tiles num" style={{ marginTop: 12 }}>
        <div className="tile"><div className="k">{t('pa.tBalance')}</div><div className="v">{fmtNum(s.balance)}</div><div className="s">{t('pa.tBalanceS')}</div></div>
        <div className="tile"><div className="k">{t('pa.tYear', { y: s.year })}</div><div className="v">{fmtNum(s.yearConf)}</div><div className="s">{s.yearPlan ? t('pa.plusPlan', { n: fmtNum(s.yearPlan) }) : t('pa.tYearS')}</div></div>
        <div className="tile"><div className="k">{t('pa.tPlan')}</div><div className="v">{fmtNum(s.plan)}</div><div className="s">{t('pa.tPlanS')}</div></div>
        <div className="tile"><div className="k">{t('pa.tExp')}</div><div className="v">{s.expiring ? fmtNum(s.expiring) : '–'}</div><div className="s">{s.nextExp ? t('pa.tExpS', { d: fmtDot(s.nextExp) }) : t('pa.tExpNone')}</div></div>
      </div>
      {s.est > 0 && <div className="notice" style={{ margin: '8px 16px 0' }}>{t('pa.estNote', { n: s.est })}</div>}
      <div className="section-h"><span>{t('pa.flights')}</span><span className="faint num">{t('list.cntFlights', { n: s.count })}</span></div>
      {s.rows.length ? s.rows.map((r) => (
        <button key={r.f.id} className="sprow num" onClick={() => onOpen(r.f.id)}>
          <AirlineMark code="WE" size="sm" />
          <span className="m">
            <b>{city(r.f.from)} → {city(r.f.to)}</b>
            <small>{r.f.flightNo ? `WE ${r.f.flightNo} · ` : ''}{fmtDate(r.f.date, { weekday: false })}{r.f.cls ? ` · ${r.f.cls}` : ''}{r.past ? '' : t('as.planned')}</small>
          </span>
          <span className="v"><b>{r.mi ? `+${fmtNum(r.mi)}` : '0'}</b><small>{r.est ? t('ff.est') : t('unit.mile')}</small></span>
        </button>
      )) : <p className="muted pad" style={{ margin: '0 20px', fontSize: 14 }}>{t('pa.noFlights')}</p>}
      <p className="basis">{t('pa.basis')}</p>
      {footer}
    </div>
  );
}

/* ───────── 항공편 상세: 적립 카드 ───────── */
export function PaEarnCard({ f, ctx }) {
  const r = paMilesFor(f);
  const past = f.date < ctx.today;
  return (
    <div className="card">
      <div className="card-h"><span>{t('pa.detailH')}</span><span className="badge cr-WE">{t('pa.lab')}</span></div>
      <div className="calc num">
        <span className="muted">{t('asd.calc')}</span><b style={{ fontSize: 14 }}>{r.why}</b>
        <div className="eq">
          <span className="muted">{past ? t('asd.earned') : t('asd.earning')}</span>
          <b>{fmtNum(r.mi)}<small style={{ fontSize: 14, marginLeft: 3 }}>{t('unit.mile')}</small></b>
        </div>
      </div>
      <div className="help num" style={{ marginTop: 8 }}>{t('pa.expires', { d: fmtDot(paExpiry(f)) })}</div>
      {r.est && <div className="notice" style={{ marginTop: 10 }}>{paRouteKnown(f) ? t('pa.estCls') : t('pa.estRoute')}</div>}
      {f.date < PA_START && <div className="notice" style={{ marginTop: 10 }}>{t('pa.beforeStart')}</div>}
    </div>
  );
}

/* ───────── 항공편 입력 칸 ───────── */
export function PaFields({ s, onChange }) {
  const r = paMilesFor(s);
  const rate = s.paManual && s.rate != null && s.rate !== '' ? +s.rate : paClassRate(s);
  return (
    <>
      <div className="help" style={{ marginTop: -4 }}>{s.paManual ? t('pa.hintManual') : s.cls ? (paRouteKnown(s) ? t('pa.hintTable') : t('pa.hintNoRoute')) : t('pa.hintCls')}</div>
      <RateSlider value={rate} onChange={(v) => onChange({ rate: v, paManual: true })} />
      {s.paManual && <button type="button" className="link" style={{ alignSelf: 'flex-start', marginTop: -2 }} onClick={() => onChange({ paManual: false, rate: paClassRate(s) })}>{t('pa.resetRate')}</button>}
      <div className="miles-out num">
        <div>
          <div className="lab">{r.why}</div>
          <b>{fmtNum(r.mi)}<small style={{ fontSize: 13, marginLeft: 3 }}>{t('unit.mile')}</small></b>{r.est && <span className="faint" style={{ marginLeft: 8, fontWeight: 700 }}>{t('ff.est')}</span>}
        </div>
      </div>
    </>
  );
}
