import { t } from './i18n.js';
import { useMemo, useState } from 'react';
import { aircraftFamily, acFamilyLabel } from './aircraft.js';
import { fmtDate, fmtNum, sortFlights, earnedMiles } from './core.js';
import { findAirport, cityName } from './airports.js';
import { Icon, AirlineMark, Bar, Seg } from './ui.jsx';
import { FriendFace } from './Friends.jsx';

const city = (c) => cityName(findAirport(c)) || c || '?';

function useAircraftStats(flights, today, pastOnly) {
  return useMemo(() => {
    const list = sortFlights(flights).filter((f) => !pastOnly || f.date < today);
    const byType = new Map();
    const missing = [];
    for (const f of list) {
      if (!f.aircraft) { missing.push(f); continue; }
      if (!byType.has(f.aircraft)) byType.set(f.aircraft, { name: f.aircraft, family: aircraftFamily(f.aircraft), flights: [], past: 0, plan: 0, miles: 0, airlines: new Set() });
      const ty = byType.get(f.aircraft);
      ty.flights.push(f);
      ty[f.date < today ? 'past' : 'plan']++;
      ty.miles += f.baseMiles || 0;
      ty.airlines.add(f.airline);
    }
    const types = [...byType.values()].sort((a, b) => b.flights.length - a.flights.length || a.name.localeCompare(b.name));
    const fams = new Map();
    for (const ty of types) {
      if (!fams.has(ty.family)) fams.set(ty.family, { name: ty.family, types: [], count: 0 });
      const g = fams.get(ty.family);
      g.types.push(ty);
      g.count += ty.flights.length;
    }
    return { types, families: [...fams.values()].sort((a, b) => b.count - a.count), missing, total: list.length };
  }, [flights, today, pastOnly]);
}

// 항공편 탭 위 요약 띠
export function AircraftStrip({ flights, today, onClick }) {
  const st = useAircraftStats(flights, today, false);
  const top = st.types[0];
  return (
    <button className="ac-strip" onClick={onClick}>
      <span className="ac-ic"><Icon name="plane" size={18} /></span>
      <span className="ac-txt">
        <b>{t('ac.title')}</b>
        <span className="num">
          {st.types.length ? t('ac.summary', { n: st.types.length, top: top.name, c: top.flights.length }) : t('ac.emptyHint')}
        </span>
      </span>
      <Icon name="chev" size={16} />
    </button>
  );
}

export function AircraftView({ ctx, onOpen, onClose, onFriend }) {
  const { flights, today } = ctx;
  const [mode, setMode] = useState('all');
  const [open, setOpen] = useState(null);
  const [showMissing, setShowMissing] = useState(false);
  const st = useAircraftStats(flights, today, mode === 'past');
  const max = Math.max(1, ...st.types.map((x) => x.flights.length));
  const withType = st.total - st.missing.length;
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)' }}><Icon name="plane" size={16} /></span>
        <div><div className="k">{t('tab.flightsLong')}</div><h2>{t('ac.title')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>

      <div className="pad" style={{ marginTop: 8 }}>
        <Seg small light options={[['all', t('ac.optAll')], ['past', t('ac.optPast')]]} value={mode} onChange={setMode} />
      </div>
      <div className="tiles num" style={{ marginTop: 10 }}>
        <div className="tile"><div className="k">{t('ac.typesFlown')}</div><div className="v">{t('ac.typesN', { n: st.types.length })}</div><div className="s">{t('ac.families', { n: st.families.length })}</div></div>
        <div className="tile"><div className="k">{t('ac.logged')}</div><div className="v">{t('ac.flightsN', { n: withType })}</div><div className="s">{t('ac.ofTotal', { n: st.total })}</div></div>
        {st.types[0] && <div className="tile"><div className="k">{t('ac.most')}</div><div className="v">{st.types[0].name}</div><div className="s">{t('ac.times', { n: st.types[0].flights.length })}</div></div>}
        {st.missing.length > 0 && <div className="tile"><div className="k">{t('ac.missing')}</div><div className="v">{t('ac.flightsN', { n: st.missing.length })}</div><div className="s">{t('ac.missingHint')}</div></div>}
      </div>

      {st.types.length === 0 && (
        <p className="muted" style={{ margin: '14px 20px', fontSize: 14 }}>
          <span dangerouslySetInnerHTML={{ __html: t('ac.none') }} />
        </p>
      )}

      {st.families.map((g) => (
        <div key={g.name}>
          <div className="section-h"><span>{acFamilyLabel(g.name)}</span><span className="faint num">{t('ac.times', { n: g.count })}</span></div>
          <div className="card ac-card">
            {g.types.map((ty) => {
              const isOpen = open === ty.name;
              const last = [...ty.flights].reverse().find((f) => f.date < today);
              return (
                <div key={ty.name} className="ac-type">
                  <button className="ac-row" onClick={() => setOpen(isOpen ? null : ty.name)} aria-expanded={isOpen}>
                    <span className="ac-name">{ty.name}</span>
                    <span className="ac-marks">{[...ty.airlines].slice(0, 4).map((a) => <AirlineMark key={a} code={a} size="xs" />)}</span>
                    <span className="ac-cnt num"><b>{ty.flights.length}</b>{t('ac.timesUnit')}</span>
                    <span className="ac-bar"><Bar conf={ty.past / max} plan={ty.plan / max} thin /></span>
                    <span className="ac-sub num">
                      {ty.plan ? t('ac.subBoth', { a: ty.past, b: ty.plan }) : t('ac.subPast', { a: ty.past })}{t('ac.totalMi', { n: fmtNum(ty.miles) })}{last ? t('ac.recent', { d: fmtDate(last.date, { weekday: false }) }) : ''}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="ac-list">
                      {[...ty.flights].reverse().map((f) => (
                        <button key={f.id} className="ac-fl num" onClick={() => onOpen(f.id)}>
                          <AirlineMark code={f.airline} size="xs" />
                          <span>{f.airline} {f.flightNo}</span>
                          <span className="r">{city(f.from)} → {city(f.to)}</span>
                          <span className="d">{fmtDate(f.date, { weekday: false })}{f.reg ? ` · ${f.reg}` : ''}{f.date >= today ? t('ac.planned') : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {(ctx.friends || []).some((fr) => fr.aircraft?.top?.length) && (
        <>
          <div className="section-h"><span>{t('ac.friends')}</span><span className="faint">{t('ac.flownBasis')}</span></div>
          <div className="card ac-card">
            {ctx.friends.filter((fr) => fr.aircraft?.top?.length).map((fr) => (
              <button key={fr.uid} className="ac-friend" onClick={() => onFriend?.(fr.uid)}>
                <FriendFace fr={fr} size={32} />
                <span className="mid">
                  <b>{fr.name || t('common.friend')}</b>
                  <span className="num">{fr.aircraft.top.map((a) => `${a.name} ${t('ac.times', { n: a.count })}`).join(' · ')}</span>
                </span>
                <span className="faint num" style={{ fontSize: 12 }}>{t('ac.typesN', { n: fr.aircraft.types })}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {st.missing.length > 0 && (
        <>
          <div className="section-h"><span>{t('ac.missing')}</span><button className="link" onClick={() => setShowMissing((v) => !v)}>{showMissing ? t('list.collapse') : t('ac.showN', { n: st.missing.length })}</button></div>
          {showMissing && (
            <div className="card ac-card" style={{ padding: '6px 0' }}>
              {[...st.missing].reverse().map((f) => (
                <button key={f.id} className="ac-fl num" onClick={() => onOpen(f.id)}>
                  <AirlineMark code={f.airline} size="xs" />
                  <span>{f.airline} {f.flightNo}</span>
                  <span className="r">{city(f.from)} → {city(f.to)}</span>
                  <span className="d">{fmtDate(f.date, { weekday: false })} · +{t('unit.miles', { n: fmtNum(earnedMiles(f)) })}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div style={{ height: 16 }} />
    </div>
  );
}
