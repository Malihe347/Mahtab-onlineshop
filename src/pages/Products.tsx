import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { useCatalog } from '../context/CatalogContext';
import { fa } from '../lib/format';
import { sortProducts, SORTS } from '../lib/sort';
import { useSeo } from '../lib/useSeo';

export default function Products() {
  const { catalog } = useCatalog();
  const [params] = useSearchParams();
  const sort = params.get('sort') === 'newest' || params.get('sort') === 'best' ? (params.get('sort') as 'newest' | 'best') : null;
  const title = sort ? SORTS[sort] : 'همه محصولات';
  useSeo({ title: `${title} | مَهتاب`, description: 'مشاهده و خرید محصولات مَهتاب: پیراهن، شلوار، دامن، بلوز، پالتو، مانتو و ست با رنگ‌بندی متنوع.', path: '/products', noindex: !!sort });
  const list = catalog ? (sort ? sortProducts(catalog.products, sort) : catalog.products) : [];
  return (
    <section className="sec">
      <h1>{title}</h1>
      <p className="sub">{fa(list.length)} محصول</p>
      <div className="grid4">{list.map((p) => <ProductCard key={p.id} product={p} />)}</div>
    </section>
  );
}
