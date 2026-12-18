import type { CatalogProduct } from '../../shared/types';

export const SORTS = { newest: 'جدیدترین محصولات', best: 'پرفروش‌ترین محصولات' } as const;

export function sortProducts(list: CatalogProduct[], by: keyof typeof SORTS): CatalogProduct[] {
  return [...list].sort(by === 'newest' ? (a, b) => b.id - a.id : (a, b) => b.sales - a.sales || a.id - b.id);
}
