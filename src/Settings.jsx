import { useState } from 'react';
import { TIERS, TIER, DEFAULT_RULES } from './skypass.js';
import { todayISO, mergeRules, fmtNum, BASE_KEYS } from './core.js';
import { Icon, NumInput, DateInput, Seg } from './ui.jsx';
import { t, LANGS, LANG_PICKER, getLang, setLang } from './i18n.js';

const twoYearsEnd = (start) => {
  if (!start) return '';
  const [y, m] = start.split('-').map(Number);
  const d = new Date(y + 2, m, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const emptyProfile = (name = '') => ({
  name, tier: 'MC', periodStart: '', periodEnd: '', baseDate: '',
  base: { preKE: null, preOZ: null, perKE: null, perST: null, perOT: null, perPts: null, lifeKE: null, lifeST: null, lifeOT: null, lifePts: null, lifeOZ: null }, rules: {},
});



export default function Settings({ profile, user, mode, note, isSetup, setupTitle, hasFlights, onSave, onClose, onSample, onFlighty, onRemoveKE, onExport, onImport, onReset, onSignOut }) {
  const [p, setP] = useState(() => ({ ...emptyProfile(user?.name || ''), ...(profile || {}), base: { ...emptyProfile().base, ...(profile?.base || {}) } }));
  const [rules, setRules] = useState(() => mergeRules(profile?.rules));
  const [imp, setImp] = useState('');
  const [msg, setMsg] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editEnd, setEditEnd] = useState(false);
  const [askKE, setAskKE] = useState(false);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const setB = (k, v) => setP((x) => ({ ...x, base: { ...x.base, [k]: v } }));
  const setR = (g, k, v) => setRules((r) => ({ ...r, [g]: { ...r[g], [k]: v ?? 0 } }));
  const periodic = p.tier === 'MC' || p.tier === 'MCS';
  // 등급 시작일이 아직 안 왔으면 지금까지 탄 건 전부 시작일 이전 실적(①)
  const startsLater = periodic && !!p.periodStart && p.periodStart > todayISO();

  const save = () => {
    const diff = {};
    for (const g of Object.keys(DEFAULT_RULES)) {
      for (const k of Object.keys(DEFAULT_RULES[g])) if (rules[g][k] !== DEFAULT_RULES[g][k]) (diff[g] ||= {})[k] = rules[g][k];
    }
    // 숫자를 넣었으면 오늘까지의 실적으로 보고, 오늘 이전 항공편은 중복 계산하지 않음
    const keys = BASE_KEYS[p.tier] || [];
    const base = { ...p.base };
    if ((p.tier === 'MC' || p.tier === 'MCS') && base.preKE == null) base.preKE = 0;
    if (startsLater) {
      // 시작일 전에 입력한 ② 숫자는 ①로 옮김 (대한항공·스카이팀만 평생 누적에 해당)
      base.preKE = (+base.preKE || 0) + (+base.perKE || 0) + (+base.perST || 0);
      base.perKE = base.perST = base.perOT = base.perPts = 0;
    }
    const pick = (b) => JSON.stringify(keys.map((k) => +b?.[k] || 0));
    const hasNums = keys.some((k) => +base[k] > 0);
    const changed = pick(base) !== pick(profile?.base) || p.tier !== profile?.tier;
    const baseDate = !hasNums ? '' : changed || !profile?.baseDate ? todayISO() : profile.baseDate;
    const periodEnd = p.periodEnd || twoYearsEnd(p.periodStart);
    onSave({ ...p, base, baseDate, periodEnd, rules: diff, sample: false });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(onExport());
      setMsg(t('st.copied'));
    } catch {
      setMsg(t('st.copyBlocked'));
      setImp(onExport());
    }
  };

  const z = (keys) => keys.every((k) => !(+p.base[k] > 0));
  const startTxt = p.periodStart ? `(${p.periodStart.replaceAll('-', '.')})` : '';
  const zeroNote =
    p.tier === 'SKYPASS' && z(BASE_KEYS.SKYPASS)
      ? t('st.zeroSky')
      : periodic && !startsLater && z(['perKE', 'perST', 'perOT', 'perPts'])
        ? t('st.zeroPer', { d: startTxt }) + (z(['preKE', 'preOZ']) ? t('st.zeroPerAlso') : '')
        : periodic && z(['preKE', 'preOZ'])
          ? t('st.zeroPre')
          : p.tier === 'MCP' && z(['lifeKE'])
            ? t('st.zeroLife')
            : null;

  const num = (k, label, suffix = t('ff.miSuffix')) => (
    <label className="field" key={k}><span>{label}</span><NumInput value={p.base[k]} suffix={suffix} placeholder="0" onChange={(v) => setB(k, v)} /></label>
  );

  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="user" size={16} /></span>
        <div><div className="k">{isSetup ? t('w.setupKicker') : t('st.myInfo')}</div><h2>{isSetup ? setupTitle || t('st.setupTitle') : t('st.title')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={isSetup ? t('fr.back') : t('common.close')}><Icon name={isSetup ? 'back' : 'close'} size={18} /></button>
      </div>
      <div className="form">
        {isSetup && (
          <div className="card" style={{ background: 'var(--sky-soft)', border: 0 }}>
            <p style={{ margin: 0, fontSize: 14 }} dangerouslySetInnerHTML={{ __html: t('st.setupNote') }} />
          </div>
        )}
        <label className="field"><span>{t('w.name')}</span><input className="input" value={p.name} placeholder={t('w.namePh')} onChange={(e) => set({ name: e.target.value })} /></label>
        {(LANG_PICKER || getLang() !== 'ko') && (
          <div className="field">
            <span>{t('settings.language')}</span>
            <Seg options={LANGS.map((l) => [l.id, l.label])} value={getLang()} onChange={setLang} />
          </div>
        )}

        <div className="field">
          <span>{t('st.curTier')}</span>
          <div className="tierpick">
            {TIERS.map((x) => (
              <button key={x.id} type="button" className={p.tier === x.id ? 'on' : ''} style={{ background: x.bg, color: x.ink }} onClick={() => set({ tier: x.id })} aria-pressed={p.tier === x.id}>{x.name}</button>
            ))}
          </div>
        </div>

        {periodic && (
          <div className="segcard">
            <div className="sh">{t('st.start')}</div>
            <label className="field">
              <span>{t('st.becameOn', { tier: TIER[p.tier]?.name || '' })}</span>
              <DateInput value={p.periodStart} onChange={(v) => set({ periodStart: v, periodEnd: editEnd ? p.periodEnd : twoYearsEnd(v) })} />
            </label>
            {editEnd ? (
              <label className="field"><span>{t('st.end')}</span><DateInput value={p.periodEnd} onChange={(v) => set({ periodEnd: v })} /></label>
            ) : (
              <p className="help" style={{ margin: 0 }}>
                {p.periodStart ? <span dangerouslySetInnerHTML={{ __html: t('st.endIs', { d: (p.periodEnd || twoYearsEnd(p.periodStart)).replaceAll('-', '.') }) }} /> : t('st.endAuto')}
                <button type="button" className="link" onClick={() => setEditEnd(true)}>{t('st.editEnd')}</button>
              </p>
            )}
            <p className="help" style={{ margin: 0 }}>{p.tier === 'MC' ? t('st.periodMC') : t('st.periodMCS')}</p>
          </div>
        )}

        <div className="segcard">
          <div className="sh">{t('st.soFar')}</div>
          <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('st.soFarHelp') }} />
          {zeroNote && <div className="notice">{zeroNote}</div>}
          {p.tier === 'SKYPASS' && (
            <>
              <div className="lab">{t('st.sinceJoin')}</div>
              <div className="row2">{num('lifeKE', t('st.keMi'))}{num('lifePts', t('st.pts'), 'P')}</div>
              <div className="row2">{num('lifeST', t('st.stMi'))}{num('lifeOT', t('st.otMi'))}</div>
            </>
          )}
          {periodic && (
            <>
              {startsLater && <div className="notice" dangerouslySetInnerHTML={{ __html: t('st.startsLater', { d: p.periodStart.replaceAll('-', '.'), tier: p.tier === 'MCS' ? t('st.selectWord') : t('st.mcWord') }) }} />}
              <div className="lab">{t('st.pre', { x: startsLater ? t('st.preSoFar') : t('st.preBefore') })}</div>
              <div className="row2">{num('preKE', t('st.keStMi'))}{num('preOZ', t('st.ozMi'))}</div>
              <p className="help" style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: t('st.ozHelp') }} />
              {!startsLater && (
                <>
                  <div className="lab" style={{ marginTop: 4 }}>{t('st.per')}</div>
                  <div className="row2">{num('perKE', t('st.keMi'))}{num('perPts', t('st.pts'), 'P')}</div>
                  <div className="row2">{num('perST', t('st.stMi'))}{num('perOT', t('st.otMi'))}</div>
                </>
              )}
              <p className="help" style={{ margin: 0 }}>{t('st.prePerHelp')}</p>
            </>
          )}
          {p.tier === 'MCP' && (
            <>
              <div className="row2">{num('lifeKE', t('st.lifeKeSt'))}{num('lifeOZ', t('st.ozMi'))}</div>
              <p className="help" style={{ margin: 0 }}>{t('st.ozHelp2')}</p>
            </>
          )}
          {p.tier === 'MM' && <p className="help" style={{ margin: 0 }}>{t('st.mmNote')}</p>}
        </div>

        <details className="adv">
          <summary>{t('st.rules')}</summary>
          <p className="help">{t('st.rulesHelp')}</p>
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="lab">{t('st.rMcQ')}</div>
            <div className="row3">
              <label className="field"><span>{t('st.rTotal')}</span><NumInput value={rules.mcQualify.total} onChange={(v) => setR('mcQualify', 'total', v)} /></label>
              <label className="field"><span>{t('st.rKeMin')}</span><NumInput value={rules.mcQualify.keMin} onChange={(v) => setR('mcQualify', 'keMin', v)} /></label>
              <label className="field"><span>{t('st.rOrPts')}</span><NumInput value={rules.mcQualify.points} onChange={(v) => setR('mcQualify', 'points', v)} /></label>
            </div>
            <div className="lab">{t('st.rMcR')}</div>
            <div className="row3">
              <label className="field"><span>{t('st.r1Total')}</span><NumInput value={rules.mcRetain.total} onChange={(v) => setR('mcRetain', 'total', v)} /></label>
              <label className="field"><span>{t('st.r1KeMin')}</span><NumInput value={rules.mcRetain.keMin} onChange={(v) => setR('mcRetain', 'keMin', v)} /></label>
              <label className="field"><span>{t('st.r2Pts')}</span><NumInput value={rules.mcRetain.points2} onChange={(v) => setR('mcRetain', 'points2', v)} /></label>
            </div>
            <div className="row2">
              <label className="field"><span>{t('st.r2Total')}</span><NumInput value={rules.mcRetain.total2} onChange={(v) => setR('mcRetain', 'total2', v)} /></label>
              <label className="field"><span>{t('st.r3Pts')}</span><NumInput value={rules.mcRetain.points3} onChange={(v) => setR('mcRetain', 'points3', v)} /></label>
            </div>
            <div className="lab">{t('st.rSel')}</div>
            <div className="row2">
              <label className="field"><span>{t('st.rSelMi')}</span><NumInput value={rules.select.miles} onChange={(v) => setR('select', 'miles', v)} /></label>
              <label className="field"><span>{t('st.rSelPts')}</span><NumInput value={rules.select.points} onChange={(v) => setR('select', 'points', v)} /></label>
            </div>
            <div className="row2">
              <label className="field"><span>{t('st.rKeepMi')}</span><NumInput value={rules.selectRetain.miles} onChange={(v) => setR('selectRetain', 'miles', v)} /></label>
              <label className="field"><span>{t('st.rKeepPts')}</span><NumInput value={rules.selectRetain.points} onChange={(v) => setR('selectRetain', 'points', v)} /></label>
            </div>
            <div className="row2">
              <label className="field"><span>{t('st.rPrem')}</span><NumInput value={rules.premium.miles} onChange={(v) => setR('premium', 'miles', v)} /></label>
              <label className="field"><span>{t('st.rMM')}</span><NumInput value={rules.million.miles} onChange={(v) => setR('million', 'miles', v)} /></label>
            </div>
            <button className="btn sm ghost" onClick={() => setRules(mergeRules({}))}>{t('st.rDefault')}</button>
          </div>
        </details>

        {onRemoveKE && (
          askKE ? (
            <div className="row2">
              <button className="btn sm danger" onClick={onRemoveKE}>{t('st.removeKE')}</button>
              <button className="btn sm ghost" onClick={() => setAskKE(false)}>{t('list.cancel')}</button>
            </div>
          ) : (
            <button className="btn sm ghost danger-t" onClick={() => setAskKE(true)}><Icon name="trash" size={15} />{t('st.removeKEFull')}</button>
          )
        )}
        {!isSetup && (
          <div className="segcard">
            <div className="sh">{t('st.data')}</div>
            <div className="help" style={{ marginTop: -6 }}>{mode === 'artifact' ? t('st.savedMine') : mode === 'firebase' ? t('st.savedGoogle', { who: user?.email || user?.name || '' }) : note}</div>
            <div className="row2">
              <button className="btn sm" onClick={copy}><Icon name="copy" size={15} />{t('st.export')}</button>
              {!hasFlights ? <button className="btn sm" onClick={onSample}>{t('st.sample')}</button> : <button className="btn sm" onClick={() => setImp((v) => (v ? '' : ' '))}>{t('st.import')}</button>}
            </div>
            {imp !== '' && (
              <>
                <textarea className="input" rows={4} value={imp.trim() ? imp : ''} placeholder={t('st.importPh')} onChange={(e) => setImp(e.target.value)} />
                <button className="btn sm sky" onClick={() => { const ok = onImport(imp); setMsg(ok ? t('st.imported') : t('st.badFormat')); if (ok) setImp(''); }}>{t('st.replace')}</button>
              </>
            )}
            {msg && <div className="ai-note">{msg}</div>}
            {onFlighty && <button className="btn sm sky" onClick={onFlighty}><Icon name="plane" size={15} />{t('st.flighty')}</button>}
            {confirmReset ? <button className="btn sm danger" onClick={onReset}>{t('st.resetConfirm')}</button> : <button className="btn sm danger" onClick={() => setConfirmReset(true)}><Icon name="trash" size={15} />{t('st.resetAll')}</button>}
            {mode === 'firebase' && <button className="btn sm ghost" onClick={onSignOut}>{t('st.signOut')}</button>}
          </div>
        )}
        <p className="help" style={{ margin: '4px 2px' }}>{t('st.disclaimer')}</p>
      </div>
      <div className="sumbar">
        {isSetup && <button className="btn ghost block" onClick={onSample}>{t('w.sampleFirst')}</button>}
        <button className="btn primary block" onClick={save}>{isSetup ? t('st.start2') : t('ff.save')}</button>
      </div>
    </div>
  );
}
