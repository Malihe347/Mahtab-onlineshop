import { useParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { useCatalog } from '../context/CatalogContext';
import { useSeo } from '../lib/useSeo';
import NotFound from './NotFound';

export default function Category() {
  const { slug } = useParams();
  const { catalog } = useCatalog();
  const cat = catalog?.categories.find((c) => c.slug === slug);
  useSeo({
    title: cat ? `${cat.title} زنانه | مَهتاب` : 'صفحه پیدا نشد | مَهتاب',
    description: cat ? `خرید آنلاین ${cat.title} زنانه با کیفیت و رنگ‌بندی متنوع از فروشگاه مَهتاب. پرداخت امن و ارسال سریع.` : 'صفحه موردنظر پیدا نشد.',
    path: `/category/${slug ?? ''}`,
    noindex: !cat,
  });
  if (catalog && !cat) return <NotFound />;
  return (
    <section className="sec">
      <h1>{cat?.title}</h1>
      <p className="sub">محصولات دسته {cat?.title}</p>
      <div className="grid4">{catalog?.products.filter((p) => p.category === slug).map((p) => <ProductCard key={p.id} product={p} />)}</div>
    </section>
  );
}
