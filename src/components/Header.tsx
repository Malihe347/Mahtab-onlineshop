import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useUi } from '../context/UiContext';
import { fa } from '../lib/format';

const icon = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export default function Header() {
  const { catalog } = useCatalog();
  const { count } = useCart();
  const { setCartOpen, setAccountOpen } = useUi();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [dropdown, setDropdown] = useState(false);
  const dd = useRef<HTMLDivElement>(null);

  useEffect(() => { setMenu(false); setDropdown(false); }, [pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!dd.current?.contains(e.target as Node)) setDropdown(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const productsActive = pathname.startsWith('/products') || pathname.startsWith('/category');
  const active = ({ isActive }: { isActive: boolean }) => (isActive ? 'on' : '');
  return (
    <header>
      <button className="ham" aria-label="منو" aria-expanded={menu} aria-controls="main-nav" onClick={() => setMenu((v) => !v)}><span /></button>
      <Link className="logo" to="/">مَهتاب</Link>
      <nav id="main-nav" aria-label="منوی اصلی" className={menu ? 'open' : ''}>
        <NavLink to="/" end className={active}>خانه</NavLink>
        <div ref={dd} className={`dd${dropdown ? ' open' : ''}`}>
          <button id="ddb" className={productsActive ? 'on' : ''} aria-haspopup="true" aria-expanded={dropdown} onClick={() => setDropdown((v) => !v)}>محصولات</button>
          <div className="ddm">
            <Link to="/products">همه محصولات</Link>
            {catalog?.categories.map((c) => <Link key={c.slug} to={`/category/${c.slug}`}>{c.title}</Link>)}
          </div>
        </div>
        <NavLink to="/secure" className={active}>خرید امن</NavLink>
        <NavLink to="/about" className={active}>درباره ما</NavLink>
      </nav>
      <div className={`nbd${menu ? ' on' : ''}`} onClick={() => setMenu(false)} />
      <div className="hicons">
        <button aria-label="حساب کاربری" onClick={() => setAccountOpen(true)}>
          <svg {...icon}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" /></svg>
        </button>
        <button aria-label={`سبد خرید، ${fa(count)} کالا`} onClick={() => setCartOpen(true)}>
          <svg {...icon}><path d="M3 4h2.5l2.2 11h10.6L20.5 8H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></svg>
          {count > 0 && <b>{fa(count)}</b>}
        </button>
      </div>
    </header>
  );
}
