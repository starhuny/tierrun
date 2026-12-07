// 앱 설정: 언어, 실험실(호텔)
import { useState } from 'react';
import { t, LANGS, getLangPref, setLang, deviceLang } from './i18n.js';
import { hotelsOn } from './wallet.js';
import { Icon, Seg } from './ui.jsx';

export default function AppSettings({ profile, onHotels, onClose }) {
  const [pref, setPref] = useState(getLangPref);
  const dev = LANGS.find((l) => l.id === deviceLang());
  const hotels = hotelsOn(profile);
  const choose = (v) => { setPref(v); setLang(v); };
  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="gear" size={16} /></span>
        <div><div className="k">{t('as2.kicker')}</div><h2>{t('as2.title')}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        <div className="field">
          <span>{t('settings.language')} · Language</span>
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
          ) : (
            <p className="help" style={{ margin: 0 }}>{t('as2.needProfile')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
