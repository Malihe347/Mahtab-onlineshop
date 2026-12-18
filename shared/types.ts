export interface ProductImage { src: string; small: string; width: number; height: number }
export interface ProductColor { name: string; hex: string; image: ProductImage | null }
export interface CatalogProduct {
  id: number;
  category: string;
  name: string;
  price: number;
  description: string;
  sizes: string[];
  colors: ProductColor[];
  /** available[color][size] – capped, never the real warehouse number */
  available: number[][];
  /** units sold – drives the best-selling list */
  sales: number;
}
export interface Catalog { categories: { slug: string; title: string }[]; products: CatalogProduct[] }
export type OrderStatus = 'pending' | 'verifying' | 'paid' | 'failed' | 'expired' | 'cancelled';
export interface PublicOrder { status: OrderStatus; total: number; refId: string | null }
