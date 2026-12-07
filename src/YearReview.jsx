// 올해의 마일런 (12월 한정): 나의 한 해 + 부문별 1등
import { t, locale } from './i18n.js';
import { AIRLINE } from './skypass.js';
import { useEffect, useMemo, useState } from 'react';
import { yearReview, boardMetrics, leaders, CATEGORIES, CPM_MIN_MILES } from './yearReview.js';
import { findAirport, cityName } from './airports.js';
import { fmtNum, fmtWon } from './core.js';
import { Icon, AirlineMark } from './ui.jsx';

const city = (c) => cityName(findAirport(c)) || c;
const won1 = (v) => (v == null ? '–' : `₩${v >= 100 ? fmtNum(v) : (Math.round(v * 10) / 10).toLocaleString(locale())}`);
export function fmtMetric(id, v) {
  if (v == null) return '–';
  if (id === 'cpm') return t('y.perMi', { x: won1(v) });
  if (id === 'spend') return fmtWon(v);
  if (id === 'miles' || id === 'dist') return t('unit.miles', { n: fmtNum(v) });
  if (id === 'biz') return t('y.times', { n: fmtNum(v) });
  if (id === 'flights') return t('y.flightsN', { n: fmtNum(v) });
  if (id === 'airports') return t('y.places', { n: fmtNum(v) });
  return fmtNum(v);
}
const ymLabel = (ym) => t('y.ym', { y: +ym.slice(0, 4), m: +ym.slice(5, 7) });

export default function YearView({ ctx, year, head, board, onAdd }) {
  const r = useMemo(() => yearReview({ flights: ctx.flights, trips: ctx.trips, stays: ctx.stays, today: ctx.today, year }), [ctx.flights, ctx.trips, ctx.stays, ctx.today, year]);
  const mine = boardMetrics(r);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(false);
  const uid = ctx.user?.id;
  useEffect(() => {
    if (!board || !uid) return;
    let live = true;
    board.list(year).then((l) => live && setRows(l)).catch(() => live && (setErr(true), setRows([])));
    return () => { live = false; };
  }, [board, uid, year]);
  // 방금 바뀐 내 숫자를 바로 반영
  const all = useMemo(() => {
    if (!rows) return null;
    const others = rows.filter((x) => x.uid !== uid);
    return uid ? [...others, { uid, m: mine }] : others;
  }, [rows, uid, mine]);
  const lead = useMemo(() => (all ? leaders(all, uid) : null), [all, uid]);
  const me = { name: ctx.profile?.name || ctx.user?.name || t('y.me'), photo: ctx.user?.photo || '' };
  const [shareMsg, setShareMsg] = useState('');

  const share = async () => {
    try {
      const blob = await drawCard(r, me.name);
      const file = new File([blob], `tiertracker-${year}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t('y.myYear', { y: year }) });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        setShareMsg(t('y.saved'));
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setShareMsg(t('y.saveFail'));
    }
  };

  const hl = [
    r.topAirline && { k: t('y.topAirline'), v: <><AirlineMark code={r.topAirline.code} size="xs" />{AIRLINE[r.topAirline.code]?.name || r.topAirline.name}</>, s: t('y.flightsN', { n: r.topAirline.count }) },
    r.topRoute && { k: t('y.topRoute'), v: `${city(r.topRoute.codes[0])} ↔ ${city(r.topRoute.codes[1])}`, s: t('y.timesB', { n: r.topRoute.count }) },
    r.topAirport && { k: t('y.topAirport'), v: `${city(r.topAirport.code)} ${r.topAirport.code}`, s: t('y.timesB', { n: r.topAirport.count }) },
    r.longest && { k: t('y.longest'), v: `${city(r.longest.from)} → ${city(r.longest.to)}`, s: `${t('unit.miles', { n: fmtNum(r.longest.dist) })} · ${r.longest.airline} ${r.longest.flightNo || ''}`.trim() },
    r.busiestMonth && { k: t('y.busiest'), v: ymLabel(r.busiestMonth.ym), s: t('y.flightsN', { n: r.busiestMonth.count }) },
    r.topAircraft && { k: t('y.topType'), v: r.topAircraft.name, s: t('y.timesB', { n: r.topAircraft.count }) },
    r.nights > 0 && { k: t('y.hotel'), v: t('y.nights', { n: fmtNum(r.nights) }), s: t('y.acBasis') },
  ].filter(Boolean);

  return (
    <div className="fade-in yir">
      {head}
      <div className="pad">
        <div className="yir-hero">
          <div className="k">{r.from.replaceAll('-', '.')} ~ {r.to.replaceAll('-', '.')} · {t('common.limited12')}</div>
          <h2>{t('y.whose', { name: me.name, y: year })}</h2>
          {r.flights ? (
            <>
              <div className="yir-big num" dangerouslySetInnerHTML={{ __html: t('y.big', { f: fmtNum(r.flights), d: fmtNum(r.dist) }) }} />
              <div className="yir-sub">{r.laps >= 1 ? t('y.laps', { n: (Math.round(r.laps * 10) / 10).toLocaleString(locale()) }) : t('y.lapsPct', { n: Math.round(r.laps * 100) })}{t('y.subRest', { a: r.airports, c: r.countries })}</div>
              <div className="yir-grid num">
                <div><span>{t('y.miEarned')}</span><b>{fmtNum(r.miles)}</b></div>
                <div><span>{t('y.spend')}</span><b>{r.spend ? fmtWon(r.spend) : '–'}</b></div>
                <div><span>{t('y.avgCpm')}</span><b>{r.cpm != null ? `${won1(r.cpm)}` : '–'}</b></div>
                <div><span>{t('y.biz')}</span><b>{t('y.times', { n: fmtNum(r.biz) })}</b></div>
              </div>
              <button className="btn sm yir-share" onClick={share}><Icon name="share" size={16} />{t('y.share')}</button>
              {shareMsg && <div className="yir-sub" style={{ marginTop: 6 }}>{shareMsg}</div>}
            </>
          ) : (
            <>
              <p className="yir-sub" style={{ marginTop: 10 }}>{t('y.empty', { y0: r.from.slice(0, 4), y: year })}</p>
              {onAdd && <button className="btn sm yir-share" onClick={onAdd}><Icon name="plus" size={16} />{t('y.addPast')}</button>}
            </>
          )}
        </div>
      </div>

      {hl.length > 0 && (
        <div className="pad" style={{ marginTop: 12 }}>
          <div className="card yir-hl">
            {hl.map((x) => (
              <div key={x.k} className="row">
                <span className="k">{x.k}</span>
                <span className="v"><b>{x.v}</b><small>{x.s}</small></span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="section-h"><span>{t('y.firsts')}</span><span className="faint">{all ? t('y.participants', { n: fmtNum(all.filter((x) => x.m?.flights > 0).length) }) : ''}</span></div>
      {!uid ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('y.loginToCompare')}</p>
      ) : !all ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('y.loading')}</p>
      ) : (
        <div className="pad yir-cats">
          {err && <div className="notice" style={{ margin: 0 }}>{t('y.loadFail')}</div>}
          {CATEGORIES.map((c) => {
            const L = lead?.[c.id];
            const my = mine[c.id];
            return (
              <div key={c.id} className={`yir-cat${L?.meTop ? ' me' : ''}`}>
                <div className="yc-h">
                  <span className="yc-ic"><Icon name={c.icon} size={18} /></span>
                  <div><b>{t('y.catFirst', { c: c.title })}</b><small>{c.desc}</small></div>
                </div>
                {!L ? (
                  <div className="yc-v muted">{t('y.noRecord')}</div>
                ) : L.meTop ? (
                  <div className="yc-me">
                    {me.photo ? <img src={me.photo} alt="" referrerPolicy="no-referrer" /> : <span className="yc-av">{me.name.slice(0, 1)}</span>}
                    <div><div className="yc-crown"><Icon name="trophy" size={15} />{L.ties > 1 ? t('y.tie', { n: L.ties }) : t('y.iWon')}</div><b className="num">{fmtMetric(c.id, L.best)}</b><small className="yc-name">{me.name}</small></div>
                  </div>
                ) : (
                  <div className="yc-rec num">
                    <div><span>{t('y.best')}{L.ties > 1 ? t('y.bestTie', { n: L.ties }) : ''}</span><b>{fmtMetric(c.id, L.best)}</b></div>
                    <div className="mine"><span>{t('y.mine')}</span><b>{my != null && my > 0 ? fmtMetric(c.id, my) : c.id === 'cpm' ? t('y.cpmEarned', { n: fmtNum(r.cpmMiles) }) : '–'}</b></div>
                  </div>
                )}
                {c.id === 'cpm' && <div className="yc-note">{c.note}{mine.cpm == null && r.cpmMiles < CPM_MIN_MILES ? t('y.notQualified') : ''}</div>}
              </div>
            );
          })}
        </div>
      )}

      <p className="basis">{t('y.basis')}</p>
    </div>
  );
}

// 공유용 이미지 (1080×1350)
async function drawCard(r, name) {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0c1d55'); g.addColorStop(0.6, '#24307a'); g.addColorStop(1, '#6b3fa0');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 궤도 장식
  c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 3;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(W * 0.78, H * 0.18, 260 + i * 120, 120 + i * 60, -0.4, 0, Math.PI * 2); c.stroke(); }
  const F = getComputedStyle(document.body).getPropertyValue('--font') || 'sans-serif';
  const txt = (s, x, y, size, w = 700, col = '#fff', al = 'left') => { c.font = `${w} ${size}px ${F}`; c.fillStyle = col; c.textAlign = al; c.fillText(s, x, y); };
  txt(t('y.myYear', { y: r.year }), 80, 150, 44, 700, 'rgba(255,255,255,.75)');
  txt(name, 80, 240, 84, 800);
  txt(t('y.cardMiles', { f: fmtNum(r.flights), d: fmtNum(r.dist) }), 80, 380, 92, 800);
  txt(t('y.cardSub', { l: (Math.round(r.laps * 10) / 10).toLocaleString(locale()), a: r.airports, c: r.countries }), 80, 450, 38, 600, 'rgba(255,255,255,.8)');
  const cells = [[t('y.miEarned'), fmtNum(r.miles)], [t('y.spend'), r.spend ? fmtWon(r.spend) : '–'], [t('y.avgCpm'), r.cpm != null ? t('y.perMi', { x: won1(r.cpm) }) : '–'], [t('y.biz'), t('y.times', { n: fmtNum(r.biz) })]];
  cells.forEach(([k, v], i) => {
    const x = 80 + (i % 2) * 470, y = 560 + Math.floor(i / 2) * 190;
    c.fillStyle = 'rgba(255,255,255,.1)';
    c.beginPath(); c.roundRect ? c.roundRect(x, y, 440, 160, 28) : c.rect(x, y, 440, 160); c.fill();
    txt(k, x + 36, y + 58, 32, 600, 'rgba(255,255,255,.75)');
    txt(v, x + 36, y + 122, 52, 800);
  });
  const lines = [
    r.topAirline && t('y.lineAirline', { name: AIRLINE[r.topAirline.code]?.name || r.topAirline.name, n: r.topAirline.count }),
    r.topRoute && t('y.lineRoute', { a: city(r.topRoute.codes[0]), b: city(r.topRoute.codes[1]), n: r.topRoute.count }),
    r.longest && t('y.lineLongest', { a: city(r.longest.from), b: city(r.longest.to), n: fmtNum(r.longest.dist) }),
  ].filter(Boolean);
  lines.forEach((s, i) => t(s, 80, 1000 + i * 66, 38, 600, '#fff'));
  txt(t('app.name'), W - 80, H - 70, 36, 800, 'rgba(255,255,255,.85)', 'right');
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
}
