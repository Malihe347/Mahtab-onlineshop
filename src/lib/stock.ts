import type { CatalogProduct } from '../../shared/types';

export const colorAvailable = (p: CatalogProduct, ci: number) => (p.available[ci] ?? []).some((q) => q > 0);
export const inStock = (p: CatalogProduct) => p.colors.some((_, ci) => colorAvailable(p, ci));
export const sizeAvailable = (p: CatalogProduct, ci: number, si: number) => p.available[ci]?.[si] ?? 0;
