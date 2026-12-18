import type { KeyboardEvent } from 'react';
import type { CatalogProduct } from '../../shared/types';
import { useCatalog } from '../context/CatalogContext';
import { useUi } from '../context/UiContext';
import { toman } from '../lib/format';
import { inStock } from '../lib/stock';
import { Pic } from './Pic';

export default function ProductCard({ product, priority = false }: { product: CatalogProduct; priority?: boolean }) {
  const { openProduct } = useUi();
  const { catalog } = useCatalog();
  const out = !inStock(product);
  const label = catalog?.categories.find((c) => c.slug === product.category)?.title ?? '';
  const open = () => openProduct(product.id);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  return (
    <article className="pc" onClick={open} onKeyDown={onKey} role="button" tabIndex={0} aria-label={product.name}>
      <div className="im">
        <Pic product={product} colorIndex={0} label={label} priority={priority} />
        {out && <span className="bdg">ناموجود</span>}
      </div>
      <div className="in">
        <h3 className="nm2">{product.name}</h3>
        <div className="dots2">{product.colors.map((c) => <i key={c.name} style={{ background: c.hex }} title={c.name} />)}</div>
        <div className="pr">{toman(product.price)}</div>
      </div>
      <button className="add" tabIndex={-1} disabled={out}>{out ? 'ناموجود' : 'انتخاب رنگ و سایز'}</button>
    </article>
  );
}
