import { t } from './i18n.js';
import { useMemo, useRef, useState } from 'react';
import { readFlighty, GROUP_LABEL } from './flighty.js';
import { earnedMiles, fmtDate, fmtNum, fmtDot, baselineDate, BASE_KEYS } from './core.js';
import { TIER } from './skypass.js';
import { findAirport, cityName } from './airports.js';
import { Icon, AirlineMark } from './ui.jsx';
import { flightSP } from './alaska.js';
import { emFor } from './krisflyer.js';

const STEPS = () => [1, 2, 3, 4, 5, 6].map((n) => [t(`im.s${n}`), <span key={n} dangerouslySetInnerHTML={{ __html: t(`im.s${n}d`) }} />]);

const BASE_LABEL = new Proxy({}, { get: (_, k) => t(`im.b.${String(k)}`) });

// 설정에 넣어 둔 실적 숫자를 보여주고, CSV와 겹치지 않게 확인하라는 안내
function BaseCheck({ profile, onSettings }) {
  const tier = profile?.tier || 'SKYPASS';
  const keys = BASE_KEYS[tier] || [];
  if (!keys.length) return null;
  const b = profile?.base || {};
  const filled = keys.filter((k) => +b[k] > 0);
  const bd = baselineDate(profile);
  return (
    <div className={`notice ${filled.length ? '' : 'info'}`} style={{ marginTop: 12 }}>
      <b>{t('im.checkFirst')}</b>
      {filled.length ? (
        <>
          <div className="base-list num">
            {filled.map((k) => (
              <div key={k}><span>{BASE_LABEL[k]}</span><b>{fmtNum(+b[k])}{k.endsWith('Pts') ? 'P' : ` ${t('unit.mile')}`}</b></div>
            ))}
          </div>
          <p style={{ margin: '6px 0 0' }} dangerouslySetInnerHTML={{ __html: t('im.savedAs', { until: bd ? t('im.untilD', { d: fmtDot(bd) }) : t('im.untilEntered'), tier: TIER[tier].name, before: bd ? t('im.beforeD', { d: fmtDot(bd) }) : t('im.beforeEntered') }) }} />
          <p style={{ margin: '6px 0 0' }} dangerouslySetInnerHTML={{ __html: t('im.recalc') }} />
        </>
      ) : (
        <p style={{ margin: '4px 0 0' }}>{t('im.allZero')}</p>
      )}
      {onSettings && <button className="link" style={{ marginTop: 6 }} onClick={onSettings}>{t('im.checkInSettings')}</button>}
    </div>
  );
}

export default function ImportFlighty({ ctx, onImport, onClose, onSettings }) {
  const { flights, profile } = ctx;
  const fileRef = useRef(null);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [fname, setFname] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const withOW = !!ctx.asProg;
  const withSA = !!ctx.kfProg;
  const [groups, setGroups] = useState({ KE: true, ST: true, OZ: true, OW: true, SA: true });
  const [showDup, setShowDup] = useState(false);
  const bd = baselineDate(profile);

  const onFile = async (file) => {
    if (!file) return;
    setErr('');
    setFname(file.name);
    try {
      const text = await file.text();
      const r = readFlighty(text, flights, { withOW, withSA });
      setRes(r);
      setPicked(new Set(r.rows.filter((x) => !x.dup).map((x) => x.key)));
      if (!r.rows.length) setErr(withOW || withSA ? t('im.noFlightsAny') : t('im.noFlights'));
    } catch (e) {
      setRes(null);
      setErr(e.message || t('im.readFail'));
    }
  };

  const shownAll = useMemo(() => (res ? res.rows.filter((x) => groups[x.group]) : []), [res, groups]);
  const shown = shownAll.filter((x) => !x.dup); // 새로 추가할 수 있는 항공편
  const dups = shownAll.filter((x) => x.dup); // 이미 앱에 있는 항공편 (기종만 반영)
  const chosen = shown.filter((x) => picked.has(x.key));
  const totalMi = chosen.reduce((a, x) => a + earnedMiles(x.flight), 0);
  const totalEM = chosen.reduce((a, x) => a + (x.flight.program === 'SQ' ? emFor(x.flight).em : 0), 0);
  const totalSP = chosen.reduce((a, x) => a + (x.flight.program === 'AS' ? flightSP(x.flight, ctx.asProg).sp : 0), 0);
  const count = (g) => res?.rows.filter((x) => x.group === g).length || 0;
  const toggle = (k) => setPicked((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const setAll = (on) => setPicked((s) => { const n = new Set(s); shown.forEach((x) => (on ? n.add(x.key) : n.delete(x.key))); return n; });
  const beforeBase = bd ? chosen.filter((x) => x.flight.date <= bd).length : 0;
  const patches = dups.filter((x) => x.patch).map((x) => x.patch);

  // 연도별로 묶어서 보여주기
  const byYear = useMemo(() => {
    const m = new Map();
    for (const x of shown) {
      const y = x.flight.date.slice(0, 4);
      if (!m.has(y)) m.set(y, []);
      m.get(y).push(x);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [shown]);

  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)' }}><Icon name="plane" size={16} /></span>
        <div>
          <div className="k">{t('im.kicker')}</div>
          <h2>{t('im.title')}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>

      {!res && (
        <div className="pad" style={{ marginTop: 10 }}>
          <ol className="steps">
            {STEPS().map(([ttl, d], i) => (
              <li key={i}>
                <span className="n num">{i + 1}</span>
                <div><b>{ttl}</b><p>{d}</p></div>
              </li>
            ))}
          </ol>
          <BaseCheck profile={profile} onSettings={onSettings} />
          <div className="notice info" style={{ marginTop: 12 }} dangerouslySetInnerHTML={{ __html: t('im.rate100') }} />
        </div>
      )}

      <div className="pad" style={{ marginTop: 14 }}>
        <input ref={fileRef} type="file" accept=".csv,text/csv,text/comma-separated-values" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button className={`btn block ${res ? 'ghost' : 'primary'}`} onClick={() => fileRef.current?.click()}>
          <Icon name="plus" size={17} />{res ? t('im.other') : t('im.choose')}
        </button>
        {fname && res && <div className="help" style={{ textAlign: 'center', marginTop: 6 }}>{fname}</div>}
        {err && <div className="notice" style={{ marginTop: 10 }}>{err}</div>}
      </div>

      {res && res.rows.length > 0 && (
        <>
          <div className="pad" style={{ marginTop: 14 }}>
            <div className="card">
              <div className="card-h"><span>{t('im.found', { t: fmtNum(res.total), n: fmtNum(res.rows.length) })}</span></div>
              <div className="imp-groups">
                {['KE', 'ST', 'OZ', ...(withOW ? ['OW'] : []), ...(withSA ? ['SA'] : [])].map((g) => (
                  <button key={g} className={`imp-g ${groups[g] ? 'on' : ''}`} onClick={() => setGroups((s) => ({ ...s, [g]: !s[g] }))} aria-pressed={groups[g]}>
                    <span className="ck">{groups[g] && <Icon name="check" size={12} stroke={3} />}</span>{t(`im.g.${g}`)} <b className="num">{count(g)}</b>
                  </button>
                ))}
              </div>
              <p className="help" style={{ margin: '10px 0 0' }}>
                {t('im.skippedOther', { n: fmtNum(res.skipped.other) })}{res.skipped.canceled ? t('im.skippedCanceled', { n: res.skipped.canceled }) : ''}{t('im.skipped')}{withOW ? t('im.owAS') : t('im.owAdd')}{withSA ? t('im.saKF') : t('im.saAdd')}
              </p>
            </div>
            <BaseCheck profile={profile} onSettings={onSettings} />
            {dups.length > 0 && (
              <div className="notice info" style={{ marginTop: 10 }}>
                <span dangerouslySetInnerHTML={{ __html: t('im.dupFound', { n: dups.length }) }} />
                <p style={{ margin: '4px 0 0' }} dangerouslySetInnerHTML={{ __html: t('im.dupHelp') }} />
                <p style={{ margin: '4px 0 0' }} className="num">{t('im.dupStats', { a: patches.length, b: dups.length - patches.length })}</p>
                <button className="link" style={{ marginTop: 6 }} onClick={() => setShowDup((v) => !v)}>{showDup ? t('list.collapse') : t('im.whichOnes')}</button>
                {showDup && (
                  <div className="dup-list num">
                    {dups.map((x) => (
                      <div key={x.key}>
                        <span>{x.flight.airline} {x.flight.flightNo} · {fmtDate(x.flight.date, { weekday: false })}</span>
                        <span>{x.patch && x.patch.aircraft !== x.patch.was ? <>{x.patch.was || t('im.noType')} → <b>{x.patch.aircraft}</b></> : t('im.same')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {beforeBase > 0 && (
              <div className="notice" style={{ marginTop: 10 }} dangerouslySetInnerHTML={{ __html: t('im.beforeBase', { n: beforeBase, d: fmtDot(bd) }) }} />
            )}
          </div>

          <div className="section-h">
            <span>{t('im.newToAdd')}<span className="num">{chosen.length}</span>/{shown.length}</span>
            <span style={{ display: 'flex', gap: 12 }}>
              <button className="link" onClick={() => setAll(true)}>{t('im.selectAll')}</button>
              <button className="link" onClick={() => setAll(false)}>{t('pick.clear')}</button>
            </span>
          </div>
          {byYear.map(([y, list]) => (
            <div key={y}>
              <div className="imp-year num">{y}</div>
              {list.map((x) => {
                const f = x.flight;
                const on = picked.has(x.key);
                return (
                  <label key={x.key} className={`imp-row ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(x.key)} />
                    <span className="ck">{on && <Icon name="check" size={12} stroke={3} />}</span>
                    <AirlineMark code={f.airline} size="sm" />
                    <span className="mid">
                      <span className="t">{cityName(findAirport(f.from)) || f.from} → {cityName(findAirport(f.to)) || f.to}</span>
                      <span className="s num">{f.airline} {f.flightNo} · {fmtDate(f.date, { weekday: false })}{f.aircraft ? ` · ${f.aircraft}` : ''}</span>
                    </span>
                    <span className="mi num">{f.program === 'SQ' ? `+${fmtNum(emFor(f).em)} EM` : f.program === 'AS' ? `+${fmtNum(flightSP(f, ctx.asProg).sp)} SP` : f.baseMiles != null ? `+${fmtNum(earnedMiles(f))}` : '–'}</span>
                  </label>
                );
              })}
            </div>
          ))}
          {shown.length === 0 && <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('im.noneNew')}</p>}
          <div className="sumbar">
            <div className="line num">
              <span>{t('im.sumNew')}<b>{t('list.cntFlights', { n: chosen.length })}</b>{totalMi > 0 || (!totalSP && !totalEM) ? <>{t('im.sum100')}<b>{t('unit.miles', { n: fmtNum(totalMi) })}</b></> : null}{totalSP ? <>{t('im.sumAS')}<b>{fmtNum(totalSP)} SP</b></> : null}{totalEM ? <>{t('im.sumKF')}<b>{fmtNum(totalEM)} EM</b></> : null}</span>
              {patches.length > 0 && <span dangerouslySetInnerHTML={{ __html: t('im.sumExisting', { n: patches.length }) }} />}
            </div>
            {beforeBase > 0 && <div className="help" style={{ color: 'var(--warn)', margin: 0 }}>{t('im.overlap', { n: beforeBase })}</div>}
            <button className="btn primary block" disabled={!chosen.length && !patches.length} onClick={() => onImport(chosen.map((x) => x.flight), patches, dups.length)}>
              {[chosen.length ? t('im.addN', { n: chosen.length }) : '', patches.length ? t('im.patchN', { n: patches.length }) : ''].filter(Boolean).join(' · ') || t('im.nothing')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
