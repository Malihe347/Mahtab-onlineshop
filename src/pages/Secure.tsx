import { useSeo } from '../lib/useSeo';

const POINTS = [
  ['پرداخت از درگاه بانکی معتبر', 'اطلاعات کارت بانکی شما هرگز روی سرور ما ذخیره نمی‌شود.'],
  ['رمزگذاری SSL', 'تمام ارتباطات شما با پروتکل HTTPS محافظت می‌شود.'],
  ['ضمانت بازگشت کالا', 'تا ۷ روز فرصت مرجوع کردن کالا را دارید.'],
  ['پشتیبانی ۲۴ ساعته', 'در هر مرحله از خرید کنار شما هستیم.'],
];

export default function Secure() {
  useSeo({ title: 'خرید امن | مَهتاب', description: 'پرداخت از درگاه بانکی معتبر، رمزگذاری SSL و ضمانت بازگشت کالا؛ با خیال راحت از مَهتاب خرید کنید.', path: '/secure' });
  return (
    <section className="sec">
      <h1>خرید امن</h1>
      <p className="sub">امنیت خرید شما اولویت اصلی ماست</p>
      <div className="grid4">{POINTS.map(([t, d]) => <div className="sc" key={t}><b>{t}</b><p>{d}</p></div>)}</div>
    </section>
  );
}
