import { Link } from 'react-router-dom';

export default function Footer() {
  const year = new Date().toLocaleDateString('fa-IR', { year: 'numeric' });
  return (
    <footer>
      <div className="frow">
        <div><b>مَهتاب</b><br />پوشاک زنانه با طراحی ماندگار</div>
        <div>تماس: ۰۲۱-۱۲۳۴۵۶۷۸<br />تهران، خیابان ولیعصر</div>
        <div><Link to="/secure">خرید امن</Link><br /><Link to="/about">درباره ما</Link></div>
      </div>
      <div className="legal">
        <p>© {year} مَهتاب. تمامی حقوق محفوظ است.</p>
        <p dir="ltr">Designed and Developed by Malihe Ghafouri</p>
      </div>
    </footer>
  );
}
