import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useUi } from '../context/UiContext';
import { fa, toman } from '../lib/format';
import { colorAvailable, inStock, sizeAvailable } from '../lib/stock';
import { Pic } from './Pic';

export default function ProductModal() {
  const { productId, openProduct, toast } = useUi();
  const { product, catalog } = useCatalog();
  const { add } = useCart();
  const p = productId ? product(productId) : undefined;
  const [ci, setCi] = useState(0);
  const [si, setSi] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!p) return;
    setCi(Math.max(0, p.colors.findIndex((_, i) => colorAvailable(p, i))));
    setSi(null);
    closeBtn.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') openProduct(null); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <div className="ov" id="pm" />;
  const label = catalog?.categories.find((c) => c.slug === p.category)?.title ?? '';
  const many = p.colors.length > 1;
  const out = !inStock(p);
  const colorOut = !colorAvailable(p, ci);
  const left = si === null ? null : sizeAvailable(p, ci, si);

  const go = (d: number) => selectColor((ci + d + p.colors.length) % p.colors.length);
  const selectColor = (k: number) => { setCi(k); if (si !== null && !sizeAvailable(p, k, si)) setSi(null); };
  const onTouchEnd = (e: TouchEvent) => {
    if (touchX.current === null) return;
    const d = e.changedTouches[0].clientX - touchX.current; touchX.current = null;
    if (Math.abs(d) > 40 && many) go(d < 0 ? 1 : -1);
  };
  const submit = () => {
    if (si === null) return toast('لطفاً سایز را انتخاب کنید');
    if (add({ productId: p.id, colorIndex: ci, sizeIndex: si }) === 'limit') return toast('موجودی بیشتر از این در انبار نیست');
    openProduct(null);
    toast('به سبد خرید اضافه شد');
  };

  let message = ''; let tone = '';
  if (out) { message = 'در حال حاضر موجود نیست'; tone = 'no'; }
  else if (colorOut) { message = 'این رنگ در حال حاضر موجود نیست'; tone = 'no'; }
  else if (left !== null) {
    message = left === 1 ? 'فقط ۱ عدد در انبار باقی مانده' : left <= 3 ? `تنها ${fa(left)} عدد در انبار باقی مانده` : 'موجود در انبار';
    tone = left <= 3 ? 'low' : '';
  }

  return (
    <div className="ov on" id="pm" onClick={(e) => { if (e.target === e.currentTarget) openProduct(null); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={p.name}>
        <button ref={closeBtn} className="x" onClick={() => openProduct(null)} aria-label="بستن">×</button>
        <div className="gal">
          <div className="trk" style={{ transform: `translateX(${-ci * 100}%)` }} onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }} onTouchEnd={onTouchEnd}>
            {p.colors.map((_, k) => <div className="sl" key={k}><Pic product={p} colorIndex={k} label={label} priority={k === ci} /></div>)}
          </div>
          {many && <>
            <button className="ar l" onClick={() => go(-1)} aria-label="قبلی">‹</button>
            <button className="ar r" onClick={() => go(1)} aria-label="بعدی">›</button>
            <div className="dots">{p.colors.map((c, k) => <i key={c.name} className={k === ci ? 'on' : ''} onClick={() => selectColor(k)} />)}</div>
          </>}
        </div>
        <div className="inf">
          <h2 style={{ fontSize: 24 }}>{p.name}</h2>
          <p className="pr" style={{ color: 'var(--accent)', fontSize: 20, margin: '8px 0' }}>{toman(p.price)}</p>
          <p style={{ color: '#6b5a50', marginBottom: 10 }}>{p.description}</p>
          <h4>رنگ: <span>{p.colors[ci].name}</span></h4>
          <div className="sw">
            {p.colors.map((c, k) => (
              <button key={c.name} className={`${k === ci ? 'on' : ''} ${colorAvailable(p, k) ? '' : 'out'}`} style={{ background: c.hex }} title={c.name} aria-label={c.name} onClick={() => selectColor(k)} />
            ))}
          </div>
          {!many && <p className="note">این محصول فقط در رنگ {p.colors[0].name} موجود است</p>}
          <h4>سایز</h4>
          <div className="szs">
            {p.sizes.map((s, k) => <button key={s} className={k === si ? 'on' : ''} disabled={!sizeAvailable(p, ci, k)} onClick={() => setSi(k)}>{s}</button>)}
          </div>
          <p className={`stk ${tone}`} aria-live="polite">{message}</p>
          <button className="btn" style={{ margin: 0, width: '100%' }} disabled={out || colorOut} onClick={submit}>{out ? 'ناموجود' : 'افزودن به سبد خرید'}</button>
        </div>
      </div>
    </div>
  );
}
