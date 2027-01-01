import { t, locale } from './i18n.js';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { TIER, CABIN, AIRLINE } from './skypass.js';
import { fmtDate, fmtDot, fmtNum, daysBetween } from './core.js';
import { findAirport, cityName } from './airports.js';
import { Icon, AirlineMark, Bar } from './ui.jsx';
import { inviteLink, flightKey } from './social.js';
import { aircraftTop } from './aircraft.js';
import { AS_TIER } from './alaska.js';
import { AC_TIER } from './accor.js';
import { KF_TIER } from './krisflyer.js';
import { PA_BG } from './Parata.jsx';
import { CardFace } from './Wallet.jsx';
import Globe from './Globe.jsx';

const city = (c) => cityName(findAirport(c)) || c || '?';
// 친구 목표 제목은 내 언어로 (친구가 올린 글자 대신 목표 등급으로)
// 목표 등급이 지금 등급과 같으면 '유지' 목표
const goalTitle = (g, tier) => (g?.target && TIER[g.target] ? t(g.target === tier ? 'tier.toKeep' : 'tier.to', { tier: TIER[g.target].name }) : g?.title || '');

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
  return o.filter((p) => p === 'KE' || (p === 'AS' && asOf(fr)) || (p === 'SQ' && kfOf(fr)) || (p === 'WE' && paOf(fr)) || (p === 'ALL' && acOf(fr)));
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
  return { at, nt, ach, stretch, done, conf: done ? 1 : byN ? pn : pp, all: done ? 1 : byN ? an : ap, label: w.goal || nt?.name || '', rem: nt ? (remN != null ? t('fr.nightsOrP', { n: fmtNum(remN), p: fmtNum(remP) }) : `${fmtNum(remP)}P`) : '' };
}
function AcChip({ w }) {
  const at = AC_TIER[w.tier];
  return <span className="tier-chip" style={{ background: at.bg, color: at.ink }}>{t('fr.acChip', { name: at.name })}</span>;
}
const asOf = (fr) => (fr.wallet || []).find((w) => w.program === 'AS' && AS_TIER[w.tier]) || null;
// 알래스카 진행률 요약
function asInfo(w) {
  const at = AS_TIER[w.tier];
  const nt = w.next ? AS_TIER[w.next] : null;
  const tgt = w.nextSp || 1;
  const conf = nt ? Math.min(1, w.sp / tgt) : 1;
  const all = nt ? Math.min(1, w.all / tgt) : 1;
  const label = nt ? (nt.sp <= at.sp ? t('as.retain', { name: nt.name }) : nt.name) : '';
  return { at, nt, conf, all, label, rem: nt ? Math.max(0, w.nextSp - w.sp) : 0 };
}
const kfOf = (fr) => (fr.wallet || []).find((w) => w.program === 'SQ' && KF_TIER[w.tier]) || null;
// 크리스플라이어 진행률 요약
function kfInfo(w) {
  const at = KF_TIER[w.tier];
  const nt = w.next ? KF_TIER[w.next] : null;
  const tgt = w.nextEm || 1;
  const conf = nt ? Math.min(1, w.em / tgt) : 1;
  const all = nt ? Math.min(1, w.all / tgt) : 1;
  const label = nt ? (at.em && nt.em <= at.em ? t('kf.retain', { name: nt.name }) : nt.name) : '';
  return { at, nt, conf, all, label, rem: nt ? Math.max(0, w.nextEm - w.em) : 0 };
}
function KfChip({ w }) {
  const at = KF_TIER[w.tier];
  return <span className="tier-chip" style={{ background: at.bg, color: at.ink }}>{at.id === 'MEMBER' ? at.name : t('fr.kfChip', { name: at.name })}</span>;
}
const paOf = (fr) => (fr.wallet || []).find((w) => w.program === 'WE' && w.balance != null) || null;
function PaChip({ w }) {
  return <span className="tier-chip num" style={{ background: PA_BG, color: '#fff' }}>{t('fr.paChip', { n: fmtNum(w.balance) })}</span>;
}
function KeChip({ fr }) {
  const tr = TIER[fr.tier] || TIER.SKYPASS;
  return <span className="tier-chip" style={{ background: tr.bg, color: tr.ink }}>{tr.name}</span>;
}
function AsChip({ w }) {
  const at = AS_TIER[w.tier];
  return <span className="tier-chip" style={{ background: at.bg, color: at.ink }}>{t('fr.asChip', { name: at.name })}</span>;
}
const nextUp = (fr, today) => (fr.upcoming || []).find((u) => u.date >= today);

// 친구 한 줄: 사진·이름, 등급 칩, 다음 등급 진행률, 다음 항공편
export function FriendRow({ fr, ctx, onClick, right }) {
  const tr = TIER[fr.tier] || TIER.SKYPASS;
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
            <b>{fr.name || t('fr.noName')}</b>
            {orderOf(fr).map((p) => (p === 'KE' ? <KeChip key="KE" fr={fr} /> : p === 'ALL' ? <AcChip key="ALL" w={acOf(fr)} /> : p === 'SQ' ? <KfChip key="SQ" w={kfOf(fr)} /> : p === 'WE' ? <PaChip key="WE" w={paOf(fr)} /> : <AsChip key="AS" w={asOf(fr)} />))}
          </span>
          {fr.missing ? (
            <span className="fr-sub">{t('fr.noData')}</span>
          ) : orderOf(fr)[0] === 'ALL' ? (() => {
            const x = acInfo(acOf(fr));
            return x.ach ? (
              <>
                <span className="fr-sub num"><span dangerouslySetInnerHTML={{ __html: t('fr.acAch', { y: acOf(fr).year, name: x.ach.name }) }} />{x.done ? '' : t('fr.toX', { g: x.label, r: x.rem })}</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin done={x.done} />
              </>
            ) : x.nt ? (
              <>
                <span className="fr-sub num">{t('fr.acTo', { g: x.label })}<b>{pct(x.conf)}</b>{t('fr.left', { r: x.rem })}</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin />
              </>
            ) : <span className="fr-sub">{t('fr.acTop')}</span>;
          })() : orderOf(fr)[0] === 'WE' ? (() => {
            const w = paOf(fr);
            return <span className="fr-sub num">{t('fr.paLine', { y: w.year, n: fmtNum(w.yearMi) })}{w.plan ? t('fr.paPlan', { n: fmtNum(w.plan) }) : ''}</span>;
          })() : orderOf(fr)[0] === 'SQ' ? (() => {
            const x = kfInfo(kfOf(fr));
            return x.nt ? (
              <>
                <span className="fr-sub num">{t('fr.kfTo', { g: x.label })}<b>{pct(x.conf)}</b>{t('fr.emLeft', { n: fmtNum(x.rem) })}</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin />
              </>
            ) : <span className="fr-sub">{t('fr.kfTop')}</span>;
          })() : orderOf(fr)[0] === 'AS' ? (() => {
            const x = asInfo(asOf(fr));
            return x.nt ? (
              <>
                <span className="fr-sub num">{t('fr.asTo', { g: x.label })}<b>{pct(x.conf)}</b>{t('fr.spLeft', { n: fmtNum(x.rem) })}</span>
                <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} thin />
              </>
            ) : <span className="fr-sub">{t('fr.asTop')}</span>;
          })() : !orderOf(fr).includes('KE') ? null : g ? (
            <>
              <span className="fr-sub num">{goalTitle(g, fr.tier)} <b>{pct(g.conf)}</b>{g.remMi ? t('fr.miLeft', { n: fmtNum(g.remMi) }) : ''}</span>
              <Bar conf={g.conf} plan={Math.max(0, g.all - g.conf)} thin done={g.done} />
            </>
          ) : (
            <span className="fr-sub">{t('strip.top')}</span>
          )}
          {(fr.stats?.flights > 0 || fr.aircraft?.top?.[0]) && (
            <span className="fr-sub num">
              {[
                fr.stats?.flights ? t('fr.totalFlights', { n: fmtNum(fr.stats.flights) }) : '',
                fr.stats?.airlines?.[0] ? AIRLINE[fr.stats.airlines[0].code]?.name || fr.stats.airlines[0].code : '',
                fr.stats?.airports?.[0] ? city(fr.stats.airports[0].code) : '',
                fr.aircraft?.top?.[0]?.name || '',
              ].filter(Boolean).join(' · ')}
            </span>
          )}
          {nx && (
            <span className="fr-sub num">
              {t('fr.nextFlight', { d: fmtDate(nx.date, { weekday: false }), a: city(nx.from), b: city(nx.to) })}
              {withMe > 0 && <span className="badge together" style={{ marginLeft: 6 }}><Icon name="user" size={12} />{t('fr.withMe')}{withMe > 1 ? t('fr.withMeN', { n: withMe }) : ''}</span>}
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
        <span>{t('fr.section')}</span>
        {box.on && <button className="link" onClick={box.onFriends}>{list.length ? t('fr.manage') : t('fr.invite')}</button>}
      </div>
      {!box.on ? (
        <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('fr.loginHint')}</p>
      ) : box.err ? (
        <div className="notice" style={{ margin: '0 16px' }}>{box.err}</div>
      ) : list.length ? (
        <div className="card fr-card">{list.map((fr) => <FriendRow key={fr.uid} fr={fr} ctx={ctx} onClick={() => box.onOpen(fr.uid)} />)}</div>
      ) : (
        <div className="pad">
          <button className="card fr-empty" onClick={box.onFriends}>
            <Icon name="plus" size={18} />
            <span><b>{t('fr.inviteTitle')}</b><br /><span className="muted">{t('fr.inviteSub')}</span></span>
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
      say(t('fr.copied'));
    } catch {
      say(t('fr.copyFail'));
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: t('fr.shareTitle'), text: t('fr.shareText', { who: name ? t('fr.shareWho', { name }) : '' }), url: link });
    } catch { /* 취소 */ }
  };
  useEffect(() => { onRefresh?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)' }}><Icon name="user" size={16} /></span>
        <div><div className="k">{t('fr.kicker')}</div><h2>{t('fr.section')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      {!social ? (
        <p className="muted" style={{ margin: '12px 20px' }}>{t('fr.googleOnly')}</p>
      ) : (
        <>
          <div className="pad" style={{ marginTop: 10 }}>
            <div className="card">
              <div className="card-h"><span>{t('fr.myLink')}</span></div>
              {link ? (
                <>
                  <div className="invite-link num" onClick={(e) => window.getSelection()?.selectAllChildren(e.currentTarget)}>{link}</div>
                  <div className="row2" style={{ marginTop: 10 }}>
                    <button className="btn sm sky" onClick={copy}><Icon name="copy" size={15} />{t('fr.copyLink')}</button>
                    {typeof navigator !== 'undefined' && navigator.share ? <button className="btn sm primary" onClick={share}>{t('fr.share')}</button> : <button className="btn sm" onClick={copy}>{t('fr.copyKakao')}</button>}
                  </div>
                  <p className="help" style={{ margin: '10px 0 0' }} dangerouslySetInnerHTML={{ __html: t('fr.linkHelp') }} />
                  {resetAsk ? (
                    <div className="row2" style={{ marginTop: 8 }}>
                      <button className="btn sm danger" onClick={() => { onReset(); setResetAsk(false); }}>{t('fr.newLink')}</button>
                      <button className="btn sm ghost" onClick={() => setResetAsk(false)}>{t('list.cancel')}</button>
                    </div>
                  ) : (
                    <button className="link" style={{ marginTop: 8, fontSize: 13 }} onClick={() => setResetAsk(true)}>{t('fr.resetLink')}</button>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>{t('fr.linkAfterSetup')}</p>
              )}
            </div>
            {err && <div className="notice" style={{ marginTop: 10 }}>{err}</div>}
          </div>

          <div className="section-h"><span>{t('fr.countN', { n: list.length })}</span><button className="link" onClick={onRefresh}>{t('fr.refresh')}</button></div>
          {list.length === 0 && <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('fr.none')}</p>}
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
                        <button className="btn sm danger" onClick={() => { setConfirm(null); onRemove(fr.uid); }}>{t('list.delete')}</button>
                        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setConfirm(null)} aria-label={t('list.cancel')}><Icon name="close" size={14} /></button>
                      </span>
                    ) : (
                      <button className="icon-btn fr-x" onClick={() => setConfirm(fr.uid)} aria-label={t('fr.removeName', { name: fr.name || t('common.friend') })}><Icon name="trash" size={16} /></button>
                    )
                  }
                />
              ))}
            </div>
          )}
          <p className="help" style={{ margin: '12px 20px 0' }}>{t('fr.removeHelp')}</p>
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
      {d === 0 ? <div className="dday today"><b>{t('list.today')}</b></div> : <div className="dday"><b className="num">{d}</b><small>{t('list.daysLeft', { n: d })}</small></div>}
      <div>
        <div className="fmeta"><AirlineMark code={u.airline} size="sm" /><span>{u.airline} {u.flightNo}</span><span className="d">{fmtDate(u.date)}</span></div>
        <div className="ftitle">{city(u.from)} → {city(u.to)}</div>
        <div className="ftimes num">
          <span>{u.from} {u.dep && <b>{u.dep}</b>}</span>
          <span>{u.to} {u.arr && <b>{u.arr}{+u.arrOffset ? <sup> +{u.arrOffset}</sup> : null}</b>}</span>
        </div>
        <div className="fchips">
          <span className={`badge cabin-${u.cabin || 'Y'}`}>{CABIN[u.cabin]?.name || t('cabin.Y')}</span>
          {u.via && <span className="badge gray">{t('via.badge', { c: city(u.via) })}</span>}
          {u.aircraft && <span className="badge gray">{u.aircraft}</span>}
          {same && <span className="badge together"><Icon name="user" size={12} />{t('fr.sameMe')}</span>}
          {!AIRLINE[u.airline] && <span className="badge gray">{u.airline}</span>}
        </div>
      </div>
    </div>
  );
}

export function FriendView({ fr, ctx, mobile, onRemove, onBack, onMap }) {
  const [ask, setAsk] = useState(false);
  const tr = TIER[fr.tier] || TIER.SKYPASS;
  const g = fr.goal;
  const today = ctx.today;
  const mineMap = useMemo(() => new Map(ctx.flights.filter((f) => f.date >= today).map((f) => [flightKey(f), f])), [ctx.flights, today]);
  const up = (fr.upcoming || []).filter((u) => u.date >= today);
  const dleft = fr.periodEnd ? daysBetween(today, fr.periodEnd) : null;
  return (
    <div className="fade-in">
      <div className="dhead">
        <FriendFace fr={fr} size={40} />
        <div><div className="k">{t('common.friend')}</div><h2>{fr.name || t('fr.noName')}</h2></div>
        <button className="icon-btn" onClick={onBack} aria-label={t('fr.back')}><Icon name="close" size={18} /></button>
      </div>
      {fr.missing ? (
        <p className="muted" style={{ margin: '12px 20px' }}>{t('fr.oldVersion')}</p>
      ) : (
        <>
          {mobile && up.length > 0 && (
            <button type="button" className="mini-map tap" onClick={onMap} aria-label={t('fr.mapBig')}>
              <Globe flights={up.map((u, i) => ({ ...u, id: `fr-${i}` }))} today={today} interactive={false} fitKey={fr.uid} />
              <span className="mini-hint"><Icon name="fit" size={14} />{t('fr.tapBig')}</span>
            </button>
          )}
          {orderOf(fr).map((p, i) => (p === 'KE' ? (
            <Fragment key="KE">
              {i === 0 && (
                <div className="tcard" style={{ background: tr.bg, color: tr.ink, marginTop: 10 }}>
                  <div><div className="en">{tr.en}</div><div className="ko">{tr.name}</div></div>
                  <div className="foot num">
                    <span>{fr.name}</span>
                    <span>{fr.periodEnd ? `${t('tier.until', { d: fmtDot(fr.periodEnd) })}${dleft != null && dleft >= 0 ? ` · D-${dleft}` : ''}` : fr.tier === 'MCP' || fr.tier === 'MM' ? t('tier.lifetime') : ''}</span>
                  </div>
                </div>
              )}
              <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                <div className="card">
                  {i > 0 && (
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="KE" size="xs" />{t('fr.keFull')}</span>
                      <KeChip fr={fr} />
                    </div>
                  )}
                  {g ? (
                    <>
                      <div className="card-h"><span>{goalTitle(g, fr.tier)}</span><b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{pct(g.conf)}</b></div>
                      <Bar conf={g.conf} plan={Math.max(0, g.all - g.conf)} done={g.done} />
                      <div className="help num" style={{ marginTop: 8 }}>
                        {g.done ? t('strip.done') : t('strip.remMi', { n: fmtNum(g.remMi) })}{!g.done && g.all > g.conf ? t('fr.withPlanFlights', { p: pct(g.all) }) : ''}
                      </div>
                    </>
                  ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('fr.noNext')}</p>}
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
                      sub={w.validUntil ? t('tier.until', { d: fmtDot(w.validUntil) }) : t('fr.hotel')}
                      foot={<div className="wline">{x.ach ? <b>{t('fr.achieved', { y: w.year, name: x.ach.name })}</b> : <span>{fr.name}</span>}<span>{t('fr.nightsP', { y: w.year, n: fmtNum(w.nights), p: fmtNum(w.points) })}</span></div>}
                      conf={x.conf} plan={Math.max(0, x.all - x.conf)}
                    />
                  </div>
                )}
                <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                  <div className="card">
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="ALL" size="xs" />{i === 0 ? (x.ach ? t('fr.yAch', { y: w.year, name: x.ach.name }) : x.nt ? t('fr.toGoal', { g: x.label }) : t('fr.acAll')) : t('fr.acAll')}</span>
                      {i === 0 ? <b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{x.done || !x.nt ? '✓' : pct(x.conf)}</b> : <AcChip w={w} />}
                    </div>
                    <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} done={x.done || !x.nt} />
                    <div className="help num" style={{ marginTop: 8 }}>{t('fr.acLine', { y: w.year, n: fmtNum(w.nights), p: fmtNum(w.points) })}{x.ach ? `${t('fr.achShort', { name: x.ach.name })}${x.done ? (x.stretch ? t('fr.ptsOnly', { name: x.nt.name, r: x.rem }) : '') : t('fr.toX', { g: x.label, r: x.rem })}` : x.nt ? `${t('fr.toX', { g: x.label, r: x.rem })}` : t('fr.topReached')}</div>
                  </div>
                </div>
              </Fragment>
            );
          })() : p === 'WE' ? (() => {
            const w = paOf(fr);
            return (
              <div key="WE" className="pad" style={{ marginTop: 10 }}>
                <div className="card">
                  <div className="card-h">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="WE" size="xs" />{t('pa.stripTitle')}</span>
                    <PaChip w={w} />
                  </div>
                  <div className="help num" style={{ marginTop: 4 }}>{t('fr.paLine', { y: w.year, n: fmtNum(w.yearMi) })}{w.plan ? t('fr.paPlan', { n: fmtNum(w.plan) }) : ''} · {t('list.cntFlights', { n: w.count || 0 })}</div>
                </div>
              </div>
            );
          })() : p === 'SQ' ? (() => {
            const w = kfOf(fr);
            const x = kfInfo(w);
            return (
              <Fragment key="SQ">
                {i === 0 && (
                  <div className="pad" style={{ marginTop: 10 }}>
                    <CardFace
                      bg={x.at.bg} ink={x.at.ink} en="SINGAPORE AIRLINES KRISFLYER" title={x.at.en} gem={x.at.gem} airline="SQ"
                      sub={t('kf.period', { a: fmtDot(w.start), b: fmtDot(w.end) })}
                      foot={<div className="wline"><span>{fr.name}</span><span>{fmtNum(w.em)} EM</span></div>}
                      conf={x.conf} plan={Math.max(0, x.all - x.conf)}
                    />
                  </div>
                )}
                <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                  <div className="card">
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="SQ" size="xs" />{i === 0 ? (x.nt ? t('fr.toGoal', { g: x.label }) : t('prog.SQ')) : t('prog.SQ')}</span>
                      {i === 0 ? <b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{x.nt ? pct(x.conf) : t('goal.done')}</b> : <KfChip w={w} />}
                    </div>
                    <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} done={!x.nt} />
                    <div className="help num" style={{ marginTop: 8 }}>{t('fr.kfLine', { a: fmtDot(w.start), b: fmtDot(w.end), n: fmtNum(w.em) })}{x.nt ? t('fr.toX', { g: x.label, r: `${fmtNum(x.rem)} EM` }) : t('fr.topReached')}{w.all > w.em ? t('fr.kfWithPlan', { n: fmtNum(w.all) }) : ''}</div>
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
                      sub={x.at.ow ? t('w.ow', { x: x.at.ow }) : t('w.owOnly')}
                      foot={<div className="wline"><span>{fr.name}</span><span>{w.year} · {fmtNum(w.sp)} SP</span></div>}
                      conf={x.conf} plan={Math.max(0, x.all - x.conf)}
                    />
                  </div>
                )}
                <div className="pad" style={{ marginTop: i === 0 ? 12 : 10 }}>
                  <div className="card">
                    <div className="card-h">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AirlineMark code="AS" size="xs" />{i === 0 ? (x.nt ? t('fr.toGoal', { g: x.label }) : t('fr.asAtmos')) : t('fr.asAtmos')}</span>
                      {i === 0 ? <b className="num" style={{ color: 'var(--ink)', fontSize: 18 }}>{x.nt ? pct(x.conf) : t('goal.done')}</b> : <AsChip w={w} />}
                    </div>
                    <Bar conf={x.conf} plan={Math.max(0, x.all - x.conf)} done={!x.nt} />
                    <div className="help num" style={{ marginTop: 8 }}>{t('fr.asLine', { y: w.year, n: fmtNum(w.sp) })}{x.nt ? t('fr.toX', { g: x.label, r: `${fmtNum(x.rem)} SP` }) : t('fr.topReached')}{w.all > w.sp ? t('fr.asWithPlan', { n: fmtNum(w.all) }) : ''}</div>
                  </div>
                </div>
              </Fragment>
            );
          })()))}
          <FlightCompare fr={fr} ctx={ctx} />
          <div className="section-h"><span>{t('fr.upcoming')}</span><span className="faint num">{t('list.cntFlights', { n: up.length })}</span></div>
          {up.length === 0 && <p className="muted" style={{ margin: '0 20px', fontSize: 14 }}>{t('list.noneFlights')}</p>}
          {up.map((u, i) => <FriendFlightRow key={i} u={u} today={today} same={!!mineMap.get(flightKey(u))} />)}
          {fr.updatedAt && <p className="help" style={{ margin: '12px 20px 0' }}>{t('fr.updatedAt', { d: new Date(fr.updatedAt).toLocaleString(locale(), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) })}</p>}
        </>
      )}
      <div className="pad" style={{ margin: '18px 0 16px' }}>
        {ask ? (
          <div className="row2">
            <button className="btn danger block" onClick={onRemove}>{t('fr.remove')}</button>
            <button className="btn ghost block" onClick={() => setAsk(false)}>{t('list.cancel')}</button>
          </div>
        ) : (
          <button className="btn danger block" onClick={() => setAsk(true)}><Icon name="trash" size={16} />{t('fr.remove')}</button>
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
          <span className="c"><b>{it.count}</b>{t('ac.timesUnit')}</span>
          <span className="me">{t('fr.meTimes', { n: mine.get(it.key) || 0 })}</span>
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
          <div className="card-h"><span>{t('fr.cmp')}</span></div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('fr.cmpOld', { name: fr.name || t('common.friend') })}</p>
        </div>
      </div>
    );
  }
  const rows = [
    [t('fr.cmpFlights'), st?.flights, me.n, t('fr.uFlights')],
    [t('fr.cmpDist'), st?.dist, me.dist, t('fr.uMiles')],
    [t('fr.cmpAirlines'), st?.airlineCount, me.al.size, t('fr.uPlaces')],
    [t('fr.cmpAirports'), st?.airportCount, me.ap.size, t('fr.uPlaces')],
    [t('fr.cmpTypes'), ac?.types, me.ac.size, t('fr.uTypes')],
  ].filter((r) => r[1] != null);
  return (
    <div className="pad cmp" style={{ marginTop: 12 }}>
      <div className="card">
        <div className="card-h"><span>{t('fr.cmp')}</span><span className="faint">{t('ac.flownBasis')}</span></div>
        <div className="cmp-table num">
          <span /><b className="who">{fr.name || t('common.friend')}</b><b className="who me">{t('fr.me')}</b>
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
        title={t('fr.topAirlines')}
        sub={st?.airlineCount ? t('fr.totalPlaces', { n: st.airlineCount }) : ''}
        items={(st?.airlines || []).map((x) => ({ key: x.code, count: x.count }))}
        mine={me.al}
        render={(it) => <><AirlineMark code={it.key} size="xs" /><b>{AIRLINE[it.key]?.name || it.key}</b></>}
      />
      <RankCard
        title={t('fr.topAirports')}
        sub={st?.airportCount ? t('fr.totalPlaces', { n: st.airportCount }) : ''}
        items={(st?.airports || []).map((x) => ({ key: x.code, count: x.count }))}
        mine={me.ap}
        render={(it) => <><b>{city(it.key)}</b><span className="faint">{it.key}</span></>}
      />
      <RankCard
        title={t('fr.topTypes')}
        sub={ac?.types ? t('fr.totalTypes', { n: ac.types }) : ''}
        items={(ac?.top || []).map((x) => ({ key: x.name, count: x.count }))}
        mine={me.ac}
        render={(it) => <b>{it.key}</b>}
      />
    </div>
  );
}
