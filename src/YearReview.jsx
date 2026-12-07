// 올해의 마일런 (12월 한정): 나의 한 해 + 부문별 1등
import { useEffect, useMemo, useState } from 'react';
import { yearReview, boardMetrics, leaders, CATEGORIES, CPM_MIN_MILES } from './yearReview.js';
import { findAirport } from './airports.js';
import { fmtNum, fmtWon } from './core.js';
import { Icon, AirlineMark } from './ui.jsx';

const city = (c) => findAirport(c)?.city || c;
const won1 = (v) => (v == null ? '–' : `₩${v >= 100 ? fmtNum(v) : (Math.round(v * 10) / 10).toLocaleString('ko-KR')}`);
export function fmtMetric(id, v) {
  if (v == null) return '–';
  if (id === 'cpm') return `${won1(v)}/마일`;
  if (id === 'spend') return fmtWon(v);
  if (id === 'miles' || id === 'dist') return `${fmtNum(v)}마일`;
  if (id === 'biz') return `${fmtNum(v)}회`;
  if (id === 'flights') return `${fmtNum(v)}편`;
  if (id === 'airports') return `${fmtNum(v)}곳`;
  return fmtNum(v);
}
const ymLabel = (ym) => `${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월`;

export default function YearView({ ctx, year, head, board, optOut, onOptOut }) {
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
  // 방금 바뀐 내 숫자를 바로 반영 (빠지기 했으면 나는 빼고)
  const all = useMemo(() => {
    if (!rows) return null;
    const others = rows.filter((x) => x.uid !== uid);
    return optOut || !uid ? others : [...others, { uid, m: mine }];
  }, [rows, uid, optOut, mine]);
  const lead = useMemo(() => (all ? leaders(all, optOut ? null : uid) : null), [all, uid, optOut]);
  const me = { name: ctx.profile?.name || ctx.user?.name || '나', photo: ctx.user?.photo || '' };
  const [shareMsg, setShareMsg] = useState('');

  const share = async () => {
    try {
      const blob = await drawCard(r, me.name);
      const file = new File([blob], `tiertracker-${year}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${year} 나의 마일런` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        setShareMsg('이미지를 저장했어요');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setShareMsg('이미지를 만들지 못했어요');
    }
  };

  const hl = [
    r.topAirline && { k: '가장 많이 탄 항공사', v: <><AirlineMark code={r.topAirline.code} size="xs" />{r.topAirline.name}</>, s: `${r.topAirline.count}편` },
    r.topRoute && { k: '가장 많이 탄 노선', v: `${city(r.topRoute.codes[0])} ↔ ${city(r.topRoute.codes[1])}`, s: `${r.topRoute.count}번` },
    r.topAirport && { k: '가장 많이 간 공항', v: `${city(r.topAirport.code)} ${r.topAirport.code}`, s: `${r.topAirport.count}번` },
    r.longest && { k: '가장 긴 비행', v: `${city(r.longest.from)} → ${city(r.longest.to)}`, s: `${fmtNum(r.longest.dist)}마일 · ${r.longest.airline} ${r.longest.flightNo || ''}`.trim() },
    r.busiestMonth && { k: '가장 바빴던 달', v: ymLabel(r.busiestMonth.ym), s: `${r.busiestMonth.count}편` },
    r.topAircraft && { k: '가장 많이 탄 기종', v: r.topAircraft.name, s: `${r.topAircraft.count}번` },
    r.nights > 0 && { k: '호텔', v: `${fmtNum(r.nights)}박`, s: '아코르 기록 기준' },
  ].filter(Boolean);

  return (
    <div className="fade-in yir">
      {head}
      <div className="pad">
        <div className="yir-hero">
          <div className="k">{r.from.replaceAll('-', '.')} ~ {r.to.replaceAll('-', '.')} · 12월 한정</div>
          <h2>{me.name}님의 {year}</h2>
          {r.flights ? (
            <>
              <div className="yir-big num"><b>{fmtNum(r.flights)}</b>편을 타고 <b>{fmtNum(r.dist)}</b>마일을 날았어요</div>
              <div className="yir-sub">지구 {r.laps >= 1 ? `${(Math.round(r.laps * 10) / 10).toLocaleString('ko-KR')}바퀴` : `${Math.round(r.laps * 100)}%`} · 공항 {r.airports}곳 · {r.countries}개 나라</div>
              <div className="yir-grid num">
                <div><span>적립 마일</span><b>{fmtNum(r.miles)}</b></div>
                <div><span>지출</span><b>{r.spend ? fmtWon(r.spend) : '–'}</b></div>
                <div><span>평균 단가</span><b>{r.cpm != null ? `${won1(r.cpm)}` : '–'}</b></div>
                <div><span>비즈니스</span><b>{fmtNum(r.biz)}회</b></div>
              </div>
              <button className="btn sm yir-share" onClick={share}><Icon name="share" size={16} />이미지로 공유</button>
              {shareMsg && <div className="yir-sub" style={{ marginTop: 6 }}>{shareMsg}</div>}
            </>
          ) : (
            <p className="yir-sub" style={{ marginTop: 10 }}>이 기간에 탄 항공편이 아직 없어요. 지난 항공편을 넣으면 한 해가 정리돼요.</p>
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

      <div className="section-h"><span>부문별 1등</span><span className="faint">{all ? `참여 ${fmtNum(all.length)}명` : ''}</span></div>
      {!uid ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>구글로 로그인하면 티어 트래커 사용자 전체와 비교할 수 있어요.</p>
      ) : !all ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>순위를 불러오는 중…</p>
      ) : (
        <div className="pad yir-cats">
          {err && <div className="notice" style={{ margin: 0 }}>순위를 불러오지 못했어요. Firebase 규칙이 아직이거나 연결이 불안정해요.</div>}
          {CATEGORIES.map((c) => {
            const L = lead?.[c.id];
            const my = optOut ? null : mine[c.id];
            return (
              <div key={c.id} className={`yir-cat${L?.meTop ? ' me' : ''}`}>
                <div className="yc-h">
                  <span className="yc-ic"><Icon name={c.icon} size={18} /></span>
                  <div><b>{c.title} 1등</b><small>{c.desc}</small></div>
                </div>
                {!L ? (
                  <div className="yc-v muted">아직 기록이 없어요</div>
                ) : L.meTop ? (
                  <div className="yc-me">
                    {me.photo ? <img src={me.photo} alt="" referrerPolicy="no-referrer" /> : <span className="yc-av">{me.name.slice(0, 1)}</span>}
                    <div><div className="yc-crown"><Icon name="trophy" size={15} />{L.ties > 1 ? `공동 1등이에요 (${L.ties}명)` : '1등은 나예요!'}</div><b className="num">{fmtMetric(c.id, L.best)}</b><small className="yc-name">{me.name}</small></div>
                  </div>
                ) : (
                  <div className="yc-rec num">
                    <div><span>1등 기록{L.ties > 1 ? ` (공동 ${L.ties}명)` : ''}</span><b>{fmtMetric(c.id, L.best)}</b></div>
                    <div className="mine"><span>내 기록</span><b>{my != null && my > 0 ? fmtMetric(c.id, my) : c.id === 'cpm' ? `적립 ${fmtNum(r.cpmMiles)}마일` : '–'}</b></div>
                  </div>
                )}
                {c.id === 'cpm' && <div className="yc-note">{c.note}{!optOut && mine.cpm == null && r.cpmMiles < CPM_MIN_MILES ? ' · 아직 자격 전이에요' : ''}</div>}
              </div>
            );
          })}
        </div>
      )}

      {uid && (
        <div className="pad" style={{ marginTop: 12 }}>
          <label className="checkrow light">
            <input type="checkbox" checked={!optOut} onChange={(e) => onOptOut(!e.target.checked)} />
            <span>순위에 참여하기 <small>(부문별 숫자만 올라가요. 이름·노선·편명은 올라가지 않고, 1등이 아니면 누구인지 보이지 않아요)</small></span>
          </label>
        </div>
      )}
      <p className="basis">기간 안에 이미 탄 항공편 기준이에요. 지출은 운임을 넣은 항공편만, 단가는 스카이패스로 적립한 유상 항공편만 셉니다. 12월이 지나면 이 탭은 사라져요.</p>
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
  const t = (s, x, y, size, w = 700, col = '#fff', al = 'left') => { c.font = `${w} ${size}px ${F}`; c.fillStyle = col; c.textAlign = al; c.fillText(s, x, y); };
  t(`${r.year} 나의 마일런`, 80, 150, 44, 700, 'rgba(255,255,255,.75)');
  t(name, 80, 240, 84, 800);
  t(`${fmtNum(r.flights)}편 · ${fmtNum(r.dist)}마일`, 80, 380, 92, 800);
  t(`지구 ${(Math.round(r.laps * 10) / 10).toLocaleString('ko-KR')}바퀴 · 공항 ${r.airports}곳 · ${r.countries}개 나라`, 80, 450, 38, 600, 'rgba(255,255,255,.8)');
  const cells = [['적립 마일', fmtNum(r.miles)], ['지출', r.spend ? fmtWon(r.spend) : '–'], ['평균 단가', r.cpm != null ? `${won1(r.cpm)}/마일` : '–'], ['비즈니스', `${fmtNum(r.biz)}회`]];
  cells.forEach(([k, v], i) => {
    const x = 80 + (i % 2) * 470, y = 560 + Math.floor(i / 2) * 190;
    c.fillStyle = 'rgba(255,255,255,.1)';
    c.beginPath(); c.roundRect ? c.roundRect(x, y, 440, 160, 28) : c.rect(x, y, 440, 160); c.fill();
    t(k, x + 36, y + 58, 32, 600, 'rgba(255,255,255,.75)');
    t(v, x + 36, y + 122, 52, 800);
  });
  const lines = [
    r.topAirline && `가장 많이 탄 항공사  ${r.topAirline.name} ${r.topAirline.count}편`,
    r.topRoute && `가장 많이 탄 노선  ${city(r.topRoute.codes[0])} ↔ ${city(r.topRoute.codes[1])} ${r.topRoute.count}번`,
    r.longest && `가장 긴 비행  ${city(r.longest.from)} → ${city(r.longest.to)} ${fmtNum(r.longest.dist)}마일`,
  ].filter(Boolean);
  lines.forEach((s, i) => t(s, 80, 1000 + i * 66, 38, 600, '#fff'));
  t('티어 트래커', W - 80, H - 70, 36, 800, 'rgba(255,255,255,.85)', 'right');
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
}
