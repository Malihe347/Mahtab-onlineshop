import { useEffect, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useUi } from '../context/UiContext';

const MESSAGES = ['سبد خرید شما هنوز تکمیل نشده است', 'خرید خود را تکمیل کنید', 'فرایند خرید را کامل کنید'];

/** Short toast for confirmations plus the gentle "finish your order" reminder. */
export default function Notices() {
  const { toastText, cartOpen, checkoutOpen, setCartOpen } = useUi();
  const { count, lastAdded } = useCart();
  const [reminder, setReminder] = useState<string | null>(null);

  useEffect(() => {
    if (!lastAdded) return;
    let hide: number;
    const show = window.setTimeout(() => {
      if (count === 0 || cartOpen || checkoutOpen) return;
      setReminder(MESSAGES[Math.floor(Math.random() * MESSAGES.length)]);
      hide = window.setTimeout(() => setReminder(null), 9000);
    }, 8000);
    return () => { window.clearTimeout(show); window.clearTimeout(hide); };
  }, [lastAdded]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className={`toast${toastText ? ' on' : ''}`} role="status" aria-live="polite">{toastText}</div>
      <div className={`rm${reminder && !cartOpen ? ' on' : ''}`} role="status" aria-live="polite">
        <span>{reminder}</span>
        <button onClick={() => { setReminder(null); setCartOpen(true); }}>مشاهده سبد</button>
        <button className="c" onClick={() => setReminder(null)} aria-label="بستن">×</button>
      </div>
    </>
  );
}
