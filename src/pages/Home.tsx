import { Link } from 'react-router-dom';
import { Pic } from '../components/Pic';
import ProductCard from '../components/ProductCard';
import { useCatalog } from '../context/CatalogContext';
import { sortProducts, SORTS } from '../lib/sort';
import { useSeo } from '../lib/useSeo';

export default function Home() {
  const { catalog } = useCatalog();
  useSeo({ title: 'مَهتاب | فروشگاه آنلاین پوشاک زنانه', description: 'فروشگاه آنلاین پوشاک زنانه مَهتاب: پیراهن، شلوار، دامن، بلوز، پالتو، مانتو و ست با پرداخت امن و ارسال سریع به سراسر ایران.', path: '/' });
  return (
    <>
      <section className="hero2" aria-label="معرفی">
        <h1 className="sr">فروشگاه پوشاک زنانه مَهتاب</h1>
        <div className="word" dir="ltr" aria-hidden="true">STYLE</div>
        <img className="model" src="/images/hero-model.webp" width={366} height={778} alt="مدل با کت و دامن کرم" fetchpriority="high" decoding="async" />
        <div className="glass">
          <div><b>ارسال رایگان</b><small>برای خریدهای بالای 10 میلیون تومان</small></div>
          <div><b>پرداخت امن</b><small>درگاه معتبر و رمزگذاری‌شده</small></div>
          <div><b>کالکشن‌های جدید</b><small>طرح‌های تازه هر هفته</small></div>
          <div><b>پشتیبانی ۲۴ ساعته</b><small>همیشه در کنار شما</small></div>
        </div>
      </section>

      <section className="sec cats">
        <h2>استایل خودت را پیدا کن</h2>
        <p className="sub">مجموعه‌های منتخب برای هر حال و هر مناسبت</p>
        <div className="catrow">
          {catalog?.categories.map((c) => {
            const list = catalog.products.filter((p) => p.category === c.slug);
            const rep = list.find((p) => p.colors[0].image) ?? list[0];
            return (
              <Link className="catc" to={`/category/${c.slug}`} key={c.slug}>
                <div className="im">{rep && <Pic product={rep} colorIndex={0} label={c.title} />}</div>
                <span>{c.title}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {(['newest', 'best'] as const).map((key) => (
        <section className="sec" key={key}>
          <div className="shead">
            <h2>{SORTS[key]}</h2>
            <Link to={`/products?sort=${key}`}>مشاهده همه ←</Link>
          </div>
          <div className="grid4">{catalog && sortProducts(catalog.products, key).slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      ))}
    </>
  );
}
