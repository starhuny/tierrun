// 기내식 사진: 항공편 상세에서 찍거나 골라 올리고, 썸네일로 보기·크게 보기·지우기
// 사진은 Firestore photos 컬렉션에 줄인 JPEG(긴 쪽 1280px)로 따로 저장 (본인만 봄)
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n.js';
import { Icon } from './ui.jsx';

const MAX = 1280;
const LIMIT = 650000; // data URL 길이 (규칙 상한 900KB보다 여유 있게)

// 사진 파일 → 줄인 JPEG data URL
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('decode'));
      i.src = url;
    });
    let w = img.naturalWidth, h = img.naturalHeight;
    const k = Math.min(1, MAX / Math.max(w, h));
    w = Math.round(w * k); h = Math.round(h * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    let q = 0.8, out = c.toDataURL('image/jpeg', q);
    while (out.length > LIMIT && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
    if (out.length > LIMIT) {
      const c2 = document.createElement('canvas');
      c2.width = Math.round(w * 0.7); c2.height = Math.round(h * 0.7);
      c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height);
      out = c2.toDataURL('image/jpeg', 0.7); w = c2.width; h = c2.height;
    }
    return { img: out, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function MealPhotos({ f, store }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState('');
  const [view, setView] = useState(null);
  const [ask, setAsk] = useState(false);
  const cam = useRef(null);
  const lib = useRef(null);

  useEffect(() => {
    if (!store) return;
    let alive = true;
    store.list(f.id).then((x) => alive && setList(x)).catch(() => alive && (setList([]), setErr(t('meal.loadErr'))));
    return () => { alive = false; };
  }, [store, f.id]);

  const pick = async (e) => {
    const files = [...(e.target.files || [])].filter((x) => x.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(x.name));
    e.target.value = '';
    if (!files.length) return;
    setErr('');
    setBusy(files.length);
    for (const file of files.slice(0, 10)) {
      try {
        const p = await shrink(file);
        const saved = await store.add(f.id, p);
        setList((l) => [...(l || []), saved]);
      } catch (x) {
        setErr(String(x?.code || x?.message || '').includes('permission') ? t('meal.ruleErr') : t('meal.addErr'));
      }
      setBusy((n) => n - 1);
    }
  };
  const remove = async (p) => {
    setView(null); setAsk(false);
    setList((l) => l.filter((x) => x.id !== p.id));
    try { await store.remove(p.id); } catch { setErr(t('meal.delErr')); setList((l) => [...l, p]); }
  };

  return (
    <div className="pad" style={{ marginTop: 14 }}>
      <div className="card">
        <div className="card-h"><span>{t('meal.title')}</span>{list?.length ? <span className="faint num">{t('meal.count', { n: list.length })}</span> : null}</div>
        {!store ? (
          <p className="help" style={{ margin: 0 }}>{t('meal.needLogin')}</p>
        ) : (
          <>
            <div className="meal-grid">
              {(list || []).map((p) => (
                <button key={p.id} type="button" className="meal-th" onClick={() => { setView(p); setAsk(false); }} aria-label={t('meal.open')}>
                  <img src={p.img} alt="" loading="lazy" />
                </button>
              ))}
              {Array.from({ length: busy }, (_, i) => <div key={`b${i}`} className="meal-th busy" aria-label={t('meal.uploading')} />)}
            </div>
            {list === null && <p className="help" style={{ margin: 0 }}>{t('meal.loading')}</p>}
            {list?.length === 0 && !busy && <p className="help" style={{ margin: '0 0 2px' }}>{t('meal.empty')}</p>}
            <div className="row2" style={{ marginTop: 10 }}>
              <button type="button" className="btn sm sky" onClick={() => cam.current?.click()} disabled={busy > 0}><Icon name="camera" size={15} />{t('meal.shoot')}</button>
              <button type="button" className="btn sm" onClick={() => lib.current?.click()} disabled={busy > 0}><Icon name="image" size={15} />{t('meal.pick')}</button>
            </div>
            <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
            <input ref={lib} type="file" accept="image/*" multiple hidden onChange={pick} />
            {err && <div className="notice" style={{ marginTop: 10 }}>{err}</div>}
          </>
        )}
      </div>
      {view && (
        <div className="meal-view" role="dialog" aria-modal="true" onClick={() => setView(null)}>
          <img src={view.img} alt={t('meal.title')} onClick={(e) => e.stopPropagation()} />
          <div className="meal-bar" onClick={(e) => e.stopPropagation()}>
            {ask ? (
              <>
                <button type="button" className="btn sm danger" onClick={() => remove(view)}>{t('meal.delConfirm')}</button>
                <button type="button" className="btn sm" onClick={() => setAsk(false)}>{t('list.cancel')}</button>
              </>
            ) : (
              <>
                <button type="button" className="btn sm" onClick={() => setAsk(true)}><Icon name="trash" size={15} />{t('list.delete')}</button>
                <button type="button" className="btn sm" onClick={() => setView(null)}><Icon name="close" size={15} />{t('common.close')}</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
