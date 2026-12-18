import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useUi } from '../context/UiContext';
import { fa, toman } from '../lib/format';
import { Pic } from './Pic';

export default function CartDrawer() {
  const { cartOpen, setCartOpen, setCheckoutOpen, toast } = useUi();
  const { lines, change, total } = useCart();
  const { product, catalog } = useCatalog();

  useEffect(() => {
    if (!cartOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setCartOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [cartOpen, setCartOpen]);

  return (
    <aside className={`drawer${cartOpen ? ' on' : ''}`} role="dialog" aria-label="سبد خرید" aria-hidden={!cartOpen}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h3>سبد خرید</h3>
        <button onClick={() => setCartOpen(false)} style={{ fontSize: 24 }} aria-label="بستن">×</button>
      </div>
      <div className="items">
        {lines.length === 0 && (
          <div style={{ padding: '30px 0', textAlign: 'center' }}>
            <p style={{ marginBottom: 16 }}>سبد خرید شما خالی است.</p>
            <Link className="btn" style={{ margin: 0 }} to="/products" onClick={() => setCartOpen(false)}>مشاهده محصولات</Link>
          </div>
        )}
        {lines.map((l, k) => {
          const p = product(l.productId);
          if (!p) return null;
          const label = catalog?.categories.find((c) => c.slug === p.category)?.title ?? '';
          return (
            <div className="ci" key={`${l.productId}-${l.colorIndex}-${l.sizeIndex}`}>
              <div className="t"><Pic product={p} colorIndex={l.colorIndex} label={label} /></div>
              <div style={{ flex: 1 }}>
                <div>{p.name}</div>
                <small>{p.colors[l.colorIndex]?.name} · سایز {p.sizes[l.sizeIndex]}</small><br />
                <small>{toman(p.price * l.quantity)}</small>
              </div>
              <div className="qty">
                <button onClick={() => change(k, 1) === 'limit' && toast('موجودی بیشتر از این در انبار نیست')} aria-label="افزایش">+</button>
                <span>{fa(l.quantity)}</span>
                <button onClick={() => change(k, -1)} aria-label="کاهش">−</button>
              </div>
            </div>
          );
        })}
      </div>
      {lines.length > 0 && (
        <div>
          <p style={{ margin: '12px 0', fontWeight: 600 }}>جمع کل: {toman(total)}</p>
          <button className="btn" style={{ width: '100%', margin: 0 }} onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>ادامه و پرداخت</button>
        </div>
      )}
    </aside>
  );
}
