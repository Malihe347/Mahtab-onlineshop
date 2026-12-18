import { Link } from 'react-router-dom';
import { useSeo } from '../lib/useSeo';

export default function NotFound() {
  useSeo({ title: 'صفحه پیدا نشد | مَهتاب', description: 'صفحه موردنظر پیدا نشد.', path: '/404', noindex: true });
  return (
    <section className="sec">
      <h1>صفحه پیدا نشد</h1>
      <p className="sub">آدرس واردشده وجود ندارد.</p>
      <div className="center"><Link className="btn" style={{ margin: 0 }} to="/">بازگشت به صفحه اصلی</Link></div>
    </section>
  );
}
