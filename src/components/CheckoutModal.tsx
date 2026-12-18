import { useState, type FormEvent } from 'react';
import { customerSchema } from '../../shared/validation';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useUi } from '../context/UiContext';
import { ApiError, createOrder } from '../lib/api';
import { toman } from '../lib/format';

type Fields = 'name' | 'mobile' | 'postalCode' | 'address';
const empty = { name: '', mobile: '', postalCode: '', address: '' };

export default function CheckoutModal() {
  const { checkoutOpen, setCheckoutOpen, setCartOpen, toast } = useUi();
  const { lines, total } = useCart();
  const { refresh } = useCatalog();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({});
  const [busy, setBusy] = useState(false);

  if (!checkoutOpen) return <div className="ov" id="co" />;

  const set = (k: Fields) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = customerSchema.safeParse(form);
    if (!parsed.success) {
      const next: Partial<Record<Fields, string>> = {};
      for (const i of parsed.error.issues) next[i.path[0] as Fields] ??= i.message;
      return setErrors(next);
    }
    setErrors({});
    setBusy(true);
    try {
      const { paymentUrl } = await createOrder({ items: lines, customer: parsed.data });
      window.location.assign(paymentUrl);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === 'out_of_stock') {
        await refresh();
        toast(err.message);
        setCheckoutOpen(false);
        setCartOpen(true);
      } else {
        toast(err instanceof ApiError ? err.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
      }
    }
  };

  const field = (k: Fields, placeholder: string, extra: Record<string, string> = {}) => (
    <>
      <input value={form[k]} onChange={set(k)} placeholder={placeholder} aria-label={placeholder} aria-invalid={!!errors[k]} {...extra} />
      {errors[k] && <p className="err" role="alert">{errors[k]}</p>}
    </>
  );

  return (
    <div className="ov on" id="co" onClick={(e) => { if (e.target === e.currentTarget) setCheckoutOpen(false); }}>
      <form className="modal checkout" role="dialog" aria-modal="true" aria-label="تکمیل سفارش" onSubmit={submit} noValidate>
        <button type="button" className="x" onClick={() => setCheckoutOpen(false)} aria-label="بستن">×</button>
        <h3 style={{ marginBottom: 12 }}>تکمیل سفارش</h3>
        {field('name', 'نام و نام خانوادگی', { autoComplete: 'name' })}
        {field('mobile', 'شماره موبایل', { autoComplete: 'tel', inputMode: 'tel', maxLength: '11' })}
        {field('postalCode', 'کد پستی', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: '10' })}
        {field('address', 'آدرس', { autoComplete: 'street-address' })}
        <p style={{ margin: '8px 0' }}>مبلغ قابل پرداخت: {toman(total)}</p>
        <button className="btn" style={{ width: '100%', margin: 0 }} disabled={busy}>{busy ? 'در حال انتقال به درگاه…' : 'پرداخت امن با درگاه'}</button>
        <p style={{ fontSize: 12, color: '#7a6a60', marginTop: 8 }}>اطلاعات کارت شما فقط در صفحه امن بانک وارد می‌شود و هرگز در این سایت ذخیره نمی‌شود.</p>
      </form>
    </div>
  );
}
