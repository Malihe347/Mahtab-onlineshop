import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { PublicOrder } from '../../shared/types';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { getOrder } from '../lib/api';
import { toman } from '../lib/format';
import { useSeo } from '../lib/useSeo';

export default function PaymentResult() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { clear } = useCart();
  const { refresh } = useCatalog();
  const [order, setOrder] = useState<PublicOrder | null | undefined>(token ? undefined : null);
  const cleared = useRef(false);
  useSeo({ title: 'نتیجه پرداخت | مَهتاب', description: 'نتیجه پرداخت سفارش شما', path: '/payment/result', noindex: true });

  useEffect(() => {
    if (!token) return;
    let alive = true; let tries = 0; let timer: number;
    const poll = async () => {
      try {
        const o = await getOrder(token);
        if (!alive) return;
        setOrder(o);
        if (o.status === 'paid' && !cleared.current) { cleared.current = true; clear(); }
        if (o.status !== 'paid') void refresh();
        if (o.status === 'pending' && ++tries < 6) timer = window.setTimeout(poll, 2500);
      } catch { if (alive) setOrder(null); }
    };
    void poll();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  let title = 'در حال بررسی پرداخت…'; let text = '';
  if (order === null) { title = 'سفارش پیدا نشد'; text = 'این لینک معتبر نیست یا سفارش وجود ندارد.'; }
  else if (order?.status === 'paid') { title = 'پرداخت با موفقیت انجام شد'; text = `مبلغ ${toman(order.total)} پرداخت شد. کد پیگیری: ${order.refId}`; }
  else if (order?.status === 'cancelled') { title = 'پرداخت لغو شد'; text = 'پرداختی انجام نشد و مبلغی از حساب شما کسر نشده است. سبد خرید شما حفظ شده است.'; }
  else if (order?.status === 'failed' || order?.status === 'expired') { title = 'پرداخت ناموفق بود'; text = 'پرداخت تأیید نشد. اگر مبلغی از حساب شما کسر شده، طی ۷۲ ساعت به حساب شما بازمی‌گردد.'; }
  else if (order?.status === 'pending') { text = 'تأیید پرداخت کمی زمان می‌برد. اگر مبلغ از حساب شما کسر شده، با پشتیبانی تماس بگیرید.'; }

  return (
    <section className="sec result">
      <h1>{title}</h1>
      <p className="sub">{text}</p>
      <div className="center"><Link className="btn" style={{ margin: 0 }} to={order?.status === 'paid' ? '/' : '/products'}>{order?.status === 'paid' ? 'بازگشت به فروشگاه' : 'ادامه خرید'}</Link></div>
    </section>
  );
}
