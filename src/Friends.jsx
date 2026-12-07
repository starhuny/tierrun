import { Fragment, useEffect, useMemo, useState } from 'react';
import { TIER, CABIN, AIRLINE } from './skypass.js';
import { fmtDate, fmtDot, fmtNum, daysBetween } from './core.js';
import { findAirport, cityName } from './airports.js';
import { Icon, AirlineMark, Bar } from './ui.jsx';
import { inviteLink, flightKey } from './social.js';
import { aircraftTop } from './aircraft.js';
import { AS_TIER } from './alaska.js';
import { AC_TIER } from './accor.js';
import { CardFace } from './Wallet.jsx';
import Globe from './Globe.jsx';

const city = (c) => cityName(findAirport(c)) || c || '?';

export function FriendFace({ fr, size = 40 }) {
  const n = (fr?.name || '').trim();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {fr?.photo ? <img src={fr.photo} alt="" referrerPolicy="no-referrer" /> : n ? n.slice(0, 1) : <Icon name="user" size={size * 0.45} />}
    </span>
  );
}

const pct = (x) => `${Math.floor((x || 0) * 1000) / 10}%`;

// 친구가 정한 지갑 순서 (예전 버전 친구는 스카이패스 먼저)
const orderOf = (fr) => {
  const o = Array.isArray(fr.order) ? fr.order : [...(fr.ke === false ? [] : ['KE']), ...(fr.wallet || []).map((w) => w.program)];
  return o.filter((p) => p === 'KE' || (p === 'AS' && asOf(fr)) || (p === 'ALL' && acOf(fr)));
};
const acOf = (fr) => (fr.wallet || []).find((w) => w.program === 'ALL' && AC_TIER[w.tier]) || null;
// 아코르 진행률 요약 (박·포인트 중 가까운 쪽)
function acInfo(w) {
  const at = AC_TIER[w.tier];
  const nt = w.next ? AC_TIER[w.next] : null;
  const pn = nt && w.nextNights ? Math.min(1, w.nights / w.nextNights) : 0;
  const pp = nt ? Math.min(1, w.points / w.nextPoints) : 1;
  const an = nt && w.nextNights ? Math.min(1, w.allNights / w.nextNights) : 0;
  const ap = nt ? Math.min(1, w.allPoints / w.nextPoints) : 1;
  const byN = !!(nt && w.nextNights) && an >= ap;
  const remN = nt && w.nextNights ? Math.max(0, w.nextNights - w.nights) : null;
  const remP = nt ? Math.max(0, w.nextPoints - w.points) : 0;
  // 그 해 등급을 이미 땄으면(포인트로만 가는 다이아몬드는 '도전') 달성 표시가 먼저
  const ach = w.earned ? AC_TIER[w.earned] : null;
  const stretch = !!(ach && nt && !w.nextNights);
  const done = !!ach && (stretch || !nt);
  return { at, nt, ach, stretch, done, conf: done ? 1 : byN ? pn : pp, all: done ? 1 : byN ? an : ap, label: w.goal || nt?.name || '', rem: nt ? (remN != null ? `${fmtNum(remN)}박 또는 ${fmtNum(remP)}P` : `${fmtNum(remP)}P`) : '' };
}
function AcChip({ w }) {
  const at = AC_TIER[w.tier];
  return <span className="tier-chip" style={{ background: at.bg, color: at.ink }}>아코르 {at.name}</span>;
}
const asOf = (fr) => (fr.wallet || []).find((w) => w.program === 'AS' && AS_TIER[w.tier]) || null;
// 알래스카 진행률 요약
function asInfo(w) {
  const at = AS_TIER[w.tier];
  const nt = w.next ? AS_TIER[w.next] : null;
  const tgt = w.nextSp || 1;
  const conf = nt ? Math.min(1, w.sp / tgt) : 1;
  const all = nt ? Math.min(1, w.all / tgt) : 1;
  const label = nt ? w.goal || (nt.sp <= at.sp ? `${nt.name} 유지` : nt.name) : '';
  return { at, nt, conf, all, label, rem: nt ? Math.max(0, w.nextSp - w.sp) : 0 };
}
function KeChip({ fr }) {
  const t = TIER[fr.tier] || TIER.SKYPASS;
  return <span className="tier-chip" style={{ background: t.bg, color: t.ink }}>{t.name}</span>;
}
function AsChip({ w }) {
  const at = AS_TIER[w.tier];
  return <span className="tier-chip" style={{ background: at.bg, color: at.ink }}>알래스카 {at.name}</span>;
}
const nextUp = (fr, today) => (fr.upcoming || []).find((u) => u.date >= today);

// 친구 한 줄: 사진·이름, 등급 칩, 다음 등급 진행률, 다음 항공편
export function FriendRow({ fr, ctx, onClick, right }) {
  const t = TIER[fr.tier] || TIER.SKYPASS;
  const g = fr.goal;
  const nx = nextUp(fr, ctx.today);
  const mine = useMemo(() => new Set(ctx.flights.filter((f) => f.date >= ctx.today).map(flightKey)), [ctx.flights, ctx.today]);
  const withMe = (fr.upcoming || []).filter((u) => u.date >= ctx.today && mine.has(flightKey(u))).length;
  return (
    <div className="fr-row">
      <button className="fr-main" onClick={onClick}>
        <FriendFace fr={fr} />
        <span className="fr-mid">
          <span className="fr-top">
            <b>{fr.name || '이름 없음'}</b>
            {orderOf(fr).map((p) => (p === 'KE' ? <KeChip key="KE" fr={fr} /> : p === 'ALL' ? <AcChip key="ALL" w={acOf(fr)} /> : <AsChip key="AS" w={asOf(fr)} />))}
          </span>
          {fr.missing ? (
            <span className="fr-sub">아직 티어 트래커 정보가 올라오지 않았어요</span>
          ) : orderOf(fr)[0] === 'ALL' ? (() => {
            const x = acInfo(acOf(fr));
            return x.ach ? (
              <>
                <span className="fr-sub num">아코르 <b>{acOf(fr).year} {x.ach.name} 달성</b>{x.done ? '' : ` · ${x.label}까지 ${x.rem}`}</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin done={x.done} />
              </>
            ) : x.nt ? (
              <>
                <span className="fr-sub num">아코르 {x.label}까지 <b>{pct(x.conf)}</b> · {x.rem} 남음</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin />
              </>
            ) : <span className="fr-sub">아코르 최고 등급 달성</span>;
          })() : orderOf(fr)[0] === 'AS' ? (() => {
            const x = asInfo(asOf(fr));
            return x.nt ? (
              <>
                <span className="fr-sub num">알래스카 {x.label}까지 <b>{pct(x.conf)}</b> · {fmtNum(x.rem)} SP 남음</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin />
              </>
            ) : <span className="fr-sub">알래스카 최고 등급 달성</span>;
          })() : !orderOf(fr).includes('KE') ? null : g ? (
            <>
              <span className="fr-sub num">{g.title} <b>{pct(g.conf)}</b>{g.remMi ? ` · ${fmtNum(g.remMi)}마일 남음` : ''}</span>
              <Bar conf={g.conf} plan={Math.max(0, g.all - g.conf)} thin done={g.done} />
            </>
          ) : (
            <span className="fr-sub">최고 등급이에요</span>
          )}
          {(fr.stats?.flights > 0 || fr.aircraft?.top?.[0]) && (
            <span className="fr-sub num">
              {[
                fr.stats?.flights ? `총 ${fmtNum(fr.stats.flights)}편` : '',
                fr.stats?.airlines?.[0] ? AIRLINE[fr.stats.airlines[0].code]?.name || fr.stats.airlines[0].code : '',
                fr.stats?.airports?.[0] ? city(fr.stats.airports[0].code) : '',
                fr.aircraft?.top?.[0]?.name || '',
              ].filter(Boolean).join(' · ')}
            </span>
          )}
          {nx && (
            <span className="fr-sub num">
              다음 비행 {fmtDate(nx.date, { weekday: false })} · {city(nx.from)} → {city(nx.to)}
              {withMe > 0 && <span className="badge together" style={{ marginLeft: 6 }}><Icon name="user" size={12} />같이 가요{withMe > 1 ? ` ${withMe}편` : ''}</span>}
            </span>
          )}
        </span>
      </button>
      {right}
    </div>
  );
}

// 등급 탭 안의 친구 섹션
export function FriendsSection({ ctx, box }) {
  useEffect(() => { box.onMount?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = ctx.friends || [];
  return (
    <>
      <div className="section-h">
        <span>친구</span>
        {box.on && <button className="link" onClick={box.onFriends}>{list.length ? '친구 관리·초대' : '친구 초대'}</button>}
      </div>
      {!box.on ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>Google로 로그인하면 친구와 등급·다가오는 항공편을 함께 볼 수 있어요.</p>
      ) : box.err ? (
        <div className="notice" style={{ margin: '0 16px' }}>{box.err}</div>
      ) : list.length ? (
        <div className="card fr-card">{list.map((fr) => <FriendRow key={fr.uid} fr={fr} ctx={ctx} onClick={() => box.onOpen(fr.uid)} />)}</div>
      ) : (
        <div className="pad">
          <button className="card fr-empty" onClick={box.onFriends}>
            <Icon name="plus" size={18} />
            <span><b>친구 초대하기</b><br /><span className="muted">링크를 보내면 열자마자 친구가 돼요. 서로의 등급과 다가오는 항공편을 볼 수 있어요.</span></span>
          </button>
        </div>
      )}
    </>
  );
}

// 친구 관리: 초대 링크 + 목록(삭제)
export function FriendsView({ ctx, social, err, invite, onOpen, onRemove, onReset, onRefresh, onClose, say }) {
  const [confirm, setConfirm] = useState(null);
  const [resetAsk, setResetAsk] = useState(false);
  const link = invite ? inviteLink(invite) : '';
  const list = ctx.friends || [];
  const name = ctx.profile?.name || ctx.user?.name || '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say('초대 링크를 복사했어요');
    } catch {
      say('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: '티어 트래커 친구 초대', text: `${name ? `${name}님이 ` : ''}티어 트래커에서 친구 초대를 보냈어요. 열면 바로 친구가 돼요.`, url: link });
    } catch { /* 취소 */ }
  };
  useEffect(() => { onRefresh?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)' }}><Icon name="user" size={16} /></span>
        <div><div className="k">등급 현황</div><h2>친구</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label="닫기"><Icon name="close" size={18} /></button>
      </div>
      {!social ? (
        <p className="muted" style={{ margin: '12px 20px' }}>친구 기능은 Google로 로그인했을 때만 쓸 수 있어요. 설정에서 로그아웃 후 Google로 다시 들어와 주세요.</p>
      ) : (
        <>
          <div className="pad" style={{ marginTop: 10 }}>
            <div className="card">
              <div className="card-h"><span>내 초대 링크</span></div>
              {link ? (
                <>
                  <div className="invite-link num" onClick={(e) => window.getSelection()?.selectAllChildren(e.currentTarget)}>{link}</div>
                  <div className="row2" style={{ marginTop: 10 }}>
                    <button className="btn sm sky" onClick={copy}><Icon name="copy" size={15} />링크 복사</button>
                    {typeof navigator !== 'undefined' && navigator.share ? <button className="btn sm primary" onClick={share}>공유하기</button> : <button className="btn sm" onClick={copy}>카톡에 붙여넣기용 복사</button>}
                  </div>
                  <p className="help" style={{ margin: '10px 0 0' }}>이 링크를 연 사람은 <b>바로 친구</b>가 돼요(로그인 필요). 친구에게는 <b>등급 카드, 다음 등급 진행률, 다가오는 항공편</b>(편명·날짜·노선·시각·좌석 등급·기종), <b>비행 기록 요약</b>(총 편수·거리, 많이 탄 항공사·공항·기종 순위)만 보여요. 운임, 지난 항공편, 메모, 설정 숫자는 보이지 않아요.</p>
                  {resetAsk ? (
                    <div className="row2" style={{ marginTop: 8 }}>
                      <button className="btn sm danger" onClick={() => { onReset(); setResetAsk(false); }}>새 링크 만들기</button>
                      <button className="btn sm ghost" onClick={() => setResetAsk(false)}>취소</button>
                    </div>
                  ) : (
                    <button className="link" style={{ marginTop: 8, fontSize: 13 }} onClick={() => setResetAsk(true)}>링크 새로 만들기 (예전 링크는 막힘, 기존 친구는 그대로)</button>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>설정을 마치면 초대 링크가 만들어져요.</p>
              )}
            </div>
            {err && <div className="notice" style={{ marginTop: 10 }}>{err}</div>}
          </div>

          <div className="section-h"><span>친구 {list.length}명</span><button className="link" onClick={onRefresh}>새로고침</button></div>
          {list.length === 0 && <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>아직 친구가 없어요. 위 링크를 보내 보세요.</p>}
          {list.length > 0 && (
            <div className="card fr-card" style={{ margin: '0 16px' }}>
              {list.map((fr) => (
                <FriendRow
                  key={fr.uid}
                  fr={fr}
                  ctx={ctx}
                  onClick={() => onOpen(fr.uid)}
                  right={
                    confirm === fr.uid ? (
                      <span className="fr-del">
                        <button className="btn sm danger" onClick={() => { setConfirm(null); onRemove(fr.uid); }}>삭제</button>
                        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setConfirm(null)} aria-label="취소"><Icon name="close" size={14} /></button>
                      </span>
                    ) : (
                      <button className="icon-btn fr-x" onClick={() => setConfirm(fr.uid)} aria-label={`${fr.name || '친구'} 삭제`}><Icon name="trash" size={16} /></button>
                    )
                  }
                />
              ))}
            </div>
          )}
          <p className="help" style={{ margin: '12px 20px 0' }}>친구를 삭제하면 서로의 정보가 바로 안 보여요. 상대에게 알림은 가지 않아요.</p>
        </>
      )}
    </div>
  );
}

// 친구 한 명: 등급 카드, 진행률, 다가오는 항공편
// 친구의 다가오는 항공편 한 줄
export function FriendFlightRow({ u, today, same }) {
  const d = daysBetween(today, u.date);
  return (
    <div className={`frow ffr ${same ? 'sel' : ''}`}>
      {d === 0 ? <div className="dday today"><b>오늘</b></div> : <div className="dday"><b className="num">{d}</b><small>일 후</small></div>}
      <div>
        <div className="fmeta"><AirlineMark code={u.airline} size="sm" /><span>{u.airline} {u.flightNo}</span><span className="d">{fmtDate(u.date)}</span></div>
        <div className="ftitle">{city(u.from)} → {city(u.to)}</div>
        <div className="ftimes num">
          <span>{u.from} {u.dep && <b>{u.dep}</b>}</span>
          <span>{u.to} {u.arr && <b>{u.arr}{+u.arrOffset ? <sup> +{u.arrOffset}</sup> : null}</b>}</span>
        </div>
        <div className="fchips">
          <span className={`badge cabin-${u.cabin || 'Y'}`}>{CABIN[u.cabin]?.name || '일반석'}</span>
          {u.aircraft && <span className="badge gray">{u.aircraft}</span>}
          {same && <span className="badge together"><Icon name="user" size={12} />나도 탑승 · 같이 가요</span>}
          {!AIRLINE[u.airline] && <span className="badge gray">{u.airline}</span>}
        </div>
      </div>
    </div>
  );
}

export function FriendView({ fr, ctx, mobile, onRemove, onBack, onMap }) {
  const [ask, setAsk] = useState(false);
  const t = TIER[fr.tier] || TIER.SKYPASS;
  const g = fr.goal;
  const today = ctx.today;
  const mineMap = useMemo(() => new Map(ctx.flights.filter((f) => f.date >= today).map((f) => [flightKey(f), f])), [ctx.flights, today]);
  const up = (fr.upcoming || []).filter((u) => u.date >= today);
  const dleft = fr.periodEnd ? daysBetween(today, fr.periodEnd) : null;
  return (
    <div className="fade-in">
      <div className="dhead">
        <FriendFace fr={fr} size={40} />
        <div><div className="k">친구</div><h2>{fr.name || '이름 없음'}</h2></div>
        <button className="icon-btn" onClick={onBack} aria-label="뒤로"><Icon name="close" size={18} /></button>
      </div>
      {fr.missing ? (
        <p className="muted" style={{ margin: '12px 20px' }}>친구가 아직 새 버전의 티어 트래커를 열지 않아 정보가 없어요. 친구가 앱을 한 번 열면 보여요.</p>
      ) : (
        <>
          {mobile && up.length > 0 && (
            <button type="button" className="mini-map tap" onClick={onMap} aria-label="친구 지도 크게 보기">
              <Globe flights={up.map((u, i) => ({ ...u, id: `fr-${i}` }))} today={today} interactive={false} fitKey={fr.uid} />
              <span className="mini-hint"><Icon name="fit" size={14} />눌러서 크게 보기</span>
            </button>
          )}
          {orderOf(fr).map((p, i) => (p === 'KE' ? (
            <Fragment key="KE">
              {i === 0 && (
                <div className="tcard" style={{ background: t.bg, color: t.ink, marginTop: 10 }}>
                  <div><div className="en">{t.en}</div><div className="ko">{t.name}</div></div>
                  <div className="foot num">
                    <span>{fr.name}</span>
                    <span>{fr.periodEnd ? `${fmtDot(fr.periodEnd)}까지${dleft != null && dleft >= 0 ? ` · D-${dleft}` : ''}` : fr.tier === 'MCP' || fr.tier === 'MM' ? '평생 등급' : ''}</span>
                  </div>
                </div>
              )}
              <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                <div className="card">
                  {i > 0 && (
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="KE" size="xs" />대한항공 스카이패스</span>
                      <KeChip fr={fr} />
                    </div>
                  )}
                  {g ? (
                    <>
                      <div className="card-h"><span>{g.title}</span><b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{pct(g.conf)}</b></div>
                      <Bar conf={g.conf} plan={Math.max(0, g.all - g.conf)} done={g.done} />
                      <div className="help num" style={{ marginTop: 8 }}>
                        {g.done ? '달성했어요' : `${fmtNum(g.remMi)}마일 남음`}{!g.done && g.all > g.conf ? ` · 예정 항공편 포함 ${pct(g.all)}` : ''}
                      </div>
                    </>
                  ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>최고 등급이라 다음 목표가 없어요.</p>}
                </div>
              </div>
            </Fragment>
          ) : p === 'ALL' ? (() => {
            const w = acOf(fr);
            const x = acInfo(w);
            return (
              <Fragment key="ALL">
                {i === 0 && (
                  <div className="pad" style={{ marginTop: 10 }}>
                    <CardFace
                      bg={x.at.bg} ink={x.at.ink} en="ACCOR · ALL" title={x.at.en} airline="ALL"
                      sub={w.validUntil ? `${fmtDot(w.validUntil)}까지` : '호텔'}
                      foot={<div className="wline">{x.ach ? <b>✓ {w.year} {x.ach.name} 달성</b> : <span>{fr.name}</span>}<span>{w.year} · {fmtNum(w.nights)}박 · {fmtNum(w.points)}P</span></div>}
                      conf={x.conf} plan={Math.max(0, x.all - x.conf)}
                    />
                  </div>
                )}
                <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                  <div className="card">
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="ALL" size="xs" />{i === 0 ? (x.ach ? `${w.year} ${x.ach.name} 달성` : x.nt ? `${x.label}까지` : '아코르 ALL') : '아코르 ALL'}</span>
                      {i === 0 ? <b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{x.done || !x.nt ? '✓' : pct(x.conf)}</b> : <AcChip w={w} />}
                    </div>
                    <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} done={x.done || !x.nt} />
                    <div className="help num" style={{ marginTop: 8 }}>{w.year}년 {fmtNum(w.nights)}박 · {fmtNum(w.points)}P{x.ach ? ` · ${x.ach.name} 달성${x.done ? (x.stretch ? ` · ${x.nt.name}는 포인트로만 (${x.rem} 남음)` : '') : ` · ${x.label}까지 ${x.rem}`}` : x.nt ? ` · ${x.label}까지 ${x.rem} 남음` : ' · 최고 등급 달성'}</div>
                  </div>
                </div>
              </Fragment>
            );
          })() : (() => {
            const w = asOf(fr);
            const x = asInfo(w);
            return (
              <Fragment key="AS">
                {i === 0 && (
                  <div className="pad" style={{ marginTop: 10 }}>
                    <CardFace
                      bg={x.at.bg} ink={x.at.ink} en="ALASKA ATMOS REWARDS" title={x.at.en} gem={x.at.gem} airline="AS"
                      sub={x.at.ow ? `원월드 ${x.at.ow}` : '원월드'}
                      foot={<div className="wline"><span>{fr.name}</span><span>{w.year} · {fmtNum(w.sp)} SP</span></div>}
                      conf={x.conf} plan={Math.max(0, x.all - x.conf)}
                    />
                  </div>
                )}
                <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                  <div className="card">
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="AS" size="xs" />{i === 0 ? (x.nt ? `${x.label}까지` : '알래스카 Atmos') : '알래스카 Atmos'}</span>
                      {i === 0 ? <b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{x.nt ? pct(x.conf) : '달성'}</b> : <AsChip w={w} />}
                    </div>
                    <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} done={!x.nt} />
                    <div className="help num" style={{ marginTop: 8 }}>{w.year}년 {fmtNum(w.sp)} SP{x.nt ? ` · ${x.label}까지 ${fmtNum(x.rem)} SP 남음` : ' · 최고 등급 달성'}{w.all > w.sp ? ` · 예정 포함 ${fmtNum(w.all)} SP` : ''}</div>
                  </div>
                </div>
              </Fragment>
            );
          })()))}
          <FlightCompare fr={fr} ctx={ctx} />
          <div className="section-h"><span>다가오는 항공편</span><span className="faint num">{up.length}편</span></div>
          {up.length === 0 && <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>예정된 항공편이 없어요.</p>}
          {up.map((u, i) => <FriendFlightRow key={i} u={u} today={today} same={!!mineMap.get(flightKey(u))} />)}
          {fr.updatedAt && <p className="help" style={{ margin: '12px 20px 0' }}>{(() => { const d = new Date(fr.updatedAt); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; })()}에 업데이트된 정보예요.</p>}
        </>
      )}
      <div className="pad" style={{ margin: '18px 0 16px' }}>
        {ask ? (
          <div className="row2">
            <button className="btn danger block" onClick={onRemove}>친구 삭제</button>
            <button className="btn ghost block" onClick={() => setAsk(false)}>취소</button>
          </div>
        ) : (
          <button className="btn danger block" onClick={() => setAsk(true)}><Icon name="trash" size={16} />친구 삭제</button>
        )}
      </div>
    </div>
  );
}

// 탑승 완료 기준 내 기록 (항공사·공항·기종별 횟수)
function useMyCounts(flights, today) {
  return useMemo(() => {
    const al = new Map(), ap = new Map(), ac = new Map();
    let n = 0, dist = 0;
    const add = (m, k) => k && m.set(k, (m.get(k) || 0) + 1);
    for (const f of flights) {
      if (f.date >= today) continue;
      n++;
      dist += +f.baseMiles || 0;
      add(al, String(f.airline || '').toUpperCase());
      add(ap, f.from);
      add(ap, f.to);
      add(ac, f.aircraft);
    }
    return { n, dist: Math.round(dist), al, ap, ac };
  }, [flights, today]);
}

function RankCard({ title, sub, items, render, mine }) {
  if (!items?.length) return null;
  return (
    <div className="card">
      <div className="card-h"><span>{title}</span>{sub && <span className="faint num">{sub}</span>}</div>
      {items.map((it, i) => (
        <div key={it.key} className="ac-rank num">
          <span className="n">{i + 1}</span>
          <span className="rk-name">{render(it)}</span>
          <span className="c"><b>{it.count}</b>회</span>
          <span className="me">나 {mine.get(it.key) || 0}회</span>
        </div>
      ))}
    </div>
  );
}

// 친구 vs 나: 비행 기록 요약과 많이 탄 항공사·공항·기종
export function FlightCompare({ fr, ctx }) {
  const me = useMyCounts(ctx.flights, ctx.today);
  const st = fr.stats;
  const ac = fr.aircraft;
  if (!st) {
    return (
      <div className="pad" style={{ marginTop: 12 }}>
        <div className="card">
          <div className="card-h"><span>비행 기록 비교</span></div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{fr.name || '친구'}님이 아직 예전 버전이라 비교할 기록이 없어요. 친구가 티어 트래커를 새로고침해서 한 번 열면 많이 탄 항공사·공항·기종 비교가 여기에 나와요.</p>
        </div>
      </div>
    );
  }
  const rows = [
    ['총 비행', st?.flights, me.n, '편'],
    ['비행 거리', st?.dist, me.dist, '마일'],
    ['항공사', st?.airlineCount, me.al.size, '곳'],
    ['공항', st?.airportCount, me.ap.size, '곳'],
    ['기종', ac?.types, me.ac.size, '종'],
  ].filter((r) => r[1] != null);
  return (
    <div className="pad cmp" style={{ marginTop: 12 }}>
      <div className="card">
        <div className="card-h"><span>비행 기록 비교</span><span className="faint">탑승 완료 기준</span></div>
        <div className="cmp-table num">
          <span /><b className="who">{fr.name || '친구'}</b><b className="who me">나</b>
          {rows.map(([k, a, b, u]) => (
            <Fragment key={k}>
              <span className="k">{k}</span>
              <span className={a > b ? 'win' : ''}>{fmtNum(a)}{u}</span>
              <span className={b > a ? 'win' : ''}>{fmtNum(b)}{u}</span>
            </Fragment>
          ))}
        </div>
      </div>
      <RankCard
        title="많이 탄 항공사"
        sub={st?.airlineCount ? `총 ${st.airlineCount}곳` : ''}
        items={(st?.airlines || []).map((x) => ({ key: x.code, count: x.count }))}
        mine={me.al}
        render={(it) => <><AirlineMark code={it.key} size="xs" /><b>{AIRLINE[it.key]?.name || it.key}</b></>}
      />
      <RankCard
        title="많이 이용한 공항"
        sub={st?.airportCount ? `총 ${st.airportCount}곳` : ''}
        items={(st?.airports || []).map((x) => ({ key: x.code, count: x.count }))}
        mine={me.ap}
        render={(it) => <><b>{city(it.key)}</b><span className="faint">{it.key}</span></>}
      />
      <RankCard
        title="많이 탄 기종"
        sub={ac?.types ? `총 ${ac.types}종` : ''}
        items={(ac?.top || []).map((x) => ({ key: x.name, count: x.count }))}
        mine={me.ac}
        render={(it) => <b>{it.key}</b>}
      />
    </div>
  );
}
