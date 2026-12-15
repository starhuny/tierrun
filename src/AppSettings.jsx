// 앱 설정: 언어, 실험실(호텔), 데이터·계정, 문의·버그 제보
import { useState } from 'react';
import { t, LANGS, getLangPref, getLang, setLang, deviceLang } from './i18n.js';
import { hotelsOn, labOn } from './wallet.js';
import { Icon, Seg } from './ui.jsx';

const FEEDBACK_TO = 'bpplefly@gmail.com';

export default function AppSettings({ profile, user, onRename, onLab, mode, note, flightCount = 0, onHotels, onExport, onImport, onReset, onSignOut, onSample, onFlighty, onFeedback, widget, onClose }) {
  const [pref, setPref] = useState(getLangPref);
  const dev = LANGS.find((l) => l.id === deviceLang());
  const hotels = hotelsOn(profile);
  const choose = (v) => { setPref(v); setLang(v); };

  const [imp, setImp] = useState('');
  const [msg, setMsg] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(onExport());
      setMsg(t('st.copied'));
    } catch {
      setMsg(t('st.copyBlocked'));
      setImp(onExport());
    }
  };

  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="gear" size={16} /></span>
        <div><div className="k">{t('as2.kicker')}</div><h2>{t('as2.title')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        {profile && onRename && <NameField name={profile.name || user?.name || ''} onSave={onRename} />}

        <div className="field">
          <span>{t('settings.language')}{getLang() === 'en' ? '' : ' · Language'}</span>
          <Seg small options={[['auto', t('as2.auto')], ...LANGS.map((l) => [l.id, l.label])]} value={pref} onChange={choose} />
          <p className="help" style={{ margin: '6px 0 0' }}>{t('as2.autoHelp', { lang: dev?.label || 'English' })}</p>
        </div>

        <div className="field">
          <span>{t('as2.labs')}</span>
          <p className="help" style={{ margin: '0 0 8px' }}>{t('as2.labsHelp')}</p>
          {profile ? (
            <button type="button" className="labrow" role="switch" aria-checked={hotels} onClick={() => onHotels(!hotels)}>
              <Icon name="bed" size={18} />
              <span><b>{t('as2.hotels')}</b><small>{t('as2.hotelsSub')}</small></span>
              <i className={`sw ${hotels ? 'on' : ''}`} aria-hidden="true" />
            </button>
          ) : null}
          {profile ? (
            <button type="button" className="labrow" role="switch" aria-checked={labOn(profile, 'parata')} onClick={() => onLab('parata', !labOn(profile, 'parata'))} style={{ marginTop: 8 }}>
              <Icon name="plane" size={18} />
              <span><b>{t('as2.lab.parata')}</b><small>{t('as2.parataSub')}</small></span>
              <i className={`sw ${labOn(profile, 'parata') ? 'on' : ''}`} aria-hidden="true" />
            </button>
          ) : (
            <p className="help" style={{ margin: 0 }}>{t('as2.needProfile')}</p>
          )}
        </div>

        {widget && <WidgetLink {...widget} />}

        <div className="segcard">
          <div className="sh">{t('as2.dataAccount')}</div>
          <div className="help" style={{ marginTop: -6 }}>{mode === 'artifact' ? t('st.savedMine') : mode === 'firebase' ? t('st.savedGoogle', { who: user?.email || user?.name || '' }) : note}</div>
          <div className="row2">
            <button className="btn sm" onClick={copy}><Icon name="copy" size={15} />{t('st.export')}</button>
            {!flightCount ? <button className="btn sm" onClick={onSample}>{t('st.sample')}</button> : <button className="btn sm" onClick={() => setImp((v) => (v ? '' : ' '))}>{t('st.import')}</button>}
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

        <Feedback user={user} flightCount={flightCount} onSent={onFeedback} />
      </div>
    </div>
  );
}

// 홈 화면 위젯용 주소: 켜기·끄기, 복사, 새로 만들기
function WidgetLink({ link, err, onToggle, onRenew }) {
  const [msg, setMsg] = useState('');
  const [goal, setGoal] = useState('');
  // 목적을 비워 두면 [목적] 자리가 그대로 남아서 Claude에 붙여 넣은 뒤 고칠 수 있음
  const prompt = t('as2.widgetPrompt', { goal: goal.trim() || t('as2.widgetGoalSlot'), link });
  const copyText = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(done);
    } catch {
      setMsg(t('st.copyBlocked'));
    }
  };
  return (
    <div className="field">
      <span>{t('as2.widget')}</span>
      <button type="button" className="labrow" role="switch" aria-checked={!!link} onClick={() => { setMsg(''); onToggle(!link); }}>
        <Icon name="share" size={18} />
        <span><b>{t('as2.widgetName')}</b><small>{t('as2.widgetSub')}</small></span>
        <i className={`sw ${link ? 'on' : ''}`} aria-hidden="true" />
      </button>
      {link && (
        <>
          <input className="input" readOnly value={link} aria-label={t('as2.widget')} onFocus={(e) => e.currentTarget.select()} style={{ marginTop: 8 }} />
          <div className="row2" style={{ marginTop: 8 }}>
            <button type="button" className="btn sm sky" onClick={() => copyText(link, t('as2.widgetCopied'))}><Icon name="copy" size={15} />{t('as2.widgetCopy')}</button>
            <button type="button" className="btn sm" onClick={() => { setMsg(''); onRenew(); }}>{t('as2.widgetRenew')}</button>
          </div>
          <p className="help" style={{ margin: '6px 0 0' }}>{t('as2.widgetHelp')}</p>
          <label className="field" style={{ marginTop: 14 }}>
            <span>{t('as2.widgetGoal')}</span>
            <input className="input" value={goal} maxLength={120} placeholder={t('as2.widgetGoalPh')} onChange={(e) => { setGoal(e.target.value); setMsg(''); }} />
          </label>
          <textarea className="input" readOnly rows={8} value={prompt} aria-label={t('as2.widgetPromptName')} onFocus={(e) => e.currentTarget.select()} style={{ marginTop: 8 }} />
          <button type="button" className="btn sm sky" style={{ marginTop: 8 }} onClick={() => copyText(prompt, t('as2.widgetPromptCopied'))}><Icon name="copy" size={15} />{t('as2.widgetPromptCopy')}</button>
        </>
      )}
      {(err || msg) && <div className="ai-note">{err || msg}</div>}
      <details className="help" style={{ marginTop: 8 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('as2.widgetHow')}</summary>
        <ol style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
          {[1, 2, 3, 4].map((i) => <li key={i}>{t(`as2.widgetStep${i}`)}</li>)}
        </ol>
        <p style={{ margin: '6px 0 0' }}>{t('as2.widgetNeed')}</p>
      </details>
    </div>
  );
}

function NameField({ name, onSave }) {
  const [v, setV] = useState(name);
  const save = () => {
    const x = v.trim().slice(0, 20);
    if (!x) { setV(name); return; }
    if (x !== name) onSave(x);
  };
  return (
    <label className="field">
      <span>{t('w.name')}</span>
      <input className="input" value={v} maxLength={20} placeholder={t('w.namePh')} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <small className="help" style={{ marginTop: 4 }}>{t('as2.nameHelp')}</small>
    </label>
  );
}

function Feedback({ user, flightCount, onSent }) {
  const [kind, setKind] = useState('bug');
  const [text, setText] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [hp, setHp] = useState(''); // 봇용 숨은 칸
  const [state, setState] = useState('idle'); // idle | sending | sent | fallback | error
  const mailto = () => {
    const sub = `[Status Wallet ${t(`as2.fb.${kind}`)}]`;
    return `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(`${text}\n\n— ${getLang()} · ${navigator.userAgent}`)}`;
  };
  const send = async () => {
    if (text.trim().length < 5 || state === 'sending') return;
    setState('sending');
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind, text: text.trim(), email: email.trim(), website: hp,
          meta: { lang: getLang(), uid: user?.id || '', flights: String(flightCount), screen: `${innerWidth}x${innerHeight}`, ua: navigator.userAgent, url: location.origin + location.pathname },
        }),
      });
      if (r.ok) { setState('sent'); setText(''); onSent?.(); return; }
      setState(r.status === 503 || r.status === 404 ? 'fallback' : r.status === 429 ? 'error429' : 'error');
    } catch {
      setState('fallback');
    }
  };
  return (
    <div className="segcard">
      <div className="sh">{t('as2.fb.title')}</div>
      <div className="help" style={{ marginTop: -6 }}>{t('as2.fb.help')}</div>
      <Seg small options={[['bug', t('as2.fb.bug')], ['idea', t('as2.fb.idea')], ['other', t('as2.fb.other')]]} value={kind} onChange={setKind} />
      <textarea className="input" rows={5} maxLength={4000} value={text} placeholder={t(`as2.fb.ph.${kind}`)} onChange={(e) => { setText(e.target.value); if (state !== 'sending') setState('idle'); }} />
      <input className="input" type="email" value={email} placeholder={t('as2.fb.emailPh')} onChange={(e) => setEmail(e.target.value)} />
      <input type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
      <button className="btn sm sky" disabled={text.trim().length < 5 || state === 'sending'} onClick={send}>
        <Icon name="share" size={15} />{state === 'sending' ? t('as2.fb.sending') : t('as2.fb.send')}
      </button>
      {state === 'sent' && <div className="ai-note">{t('as2.fb.sent')}</div>}
      {state === 'error429' && <div className="ai-note">{t('as2.fb.tooMany')}</div>}
      {(state === 'fallback' || state === 'error') && (
        <div className="ai-note">
          {t('as2.fb.fallback')} <a href={mailto()}>{t('as2.fb.openMail')}</a>
        </div>
      )}
    </div>
  );
}
