import type { Catalog, CatalogProduct } from '../shared/types.js';

const SITE = 'مَهتاب';
const DEFAULT_DESC = 'فروشگاه آنلاین پوشاک زنانه مَهتاب: پیراهن، شلوار، دامن، بلوز، پالتو، مانتو و ست با پرداخت امن و ارسال سریع به سراسر ایران.';

export interface PageMeta {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  status?: number;
  jsonLd: object[];
}

const inStock = (p: CatalogProduct) => p.available.some((row) => row?.some((q) => q > 0));

function productLd(p: CatalogProduct, base: string) {
  const img = p.colors[0]?.image?.src;
  return {
    '@type': 'Product',
    name: p.name,
    description: p.description,
    category: p.category,
    ...(img ? { image: `${base}${img}` } : {}),
    brand: { '@type': 'Brand', name: SITE },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'IRR',
      price: p.price * 10,
      availability: inStock(p) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${base}/products`,
    },
  };
}

export function metaFor(pathname: string, catalog: Catalog, base: string): PageMeta {
  const path = pathname.replace(/\/+$/, '') || '/';
  const org = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: base, logo: `${base}/favicon.svg` },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: base, inLanguage: 'fa-IR' },
  ];
  const list = (items: CatalogProduct[]) => [{
    '@context': 'https://schema.org', '@type': 'ItemList',
    itemListElement: items.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: productLd(p, base) })),
  }];
  if (path === '/') return { title: `${SITE} | فروشگاه آنلاین پوشاک زنانه`, description: DEFAULT_DESC, path, jsonLd: [...org, ...list(catalog.products.slice(0, 8))] };
  if (path === '/products') return { title: `همه محصولات | ${SITE}`, description: 'مشاهده و خرید همه محصولات مَهتاب: پیراهن، شلوار، دامن، بلوز، پالتو، مانتو و ست با رنگ‌بندی متنوع.', path, jsonLd: list(catalog.products) };
  const m = /^\/category\/([a-z]+)$/.exec(path);
  if (m) {
    const cat = catalog.categories.find((c) => c.slug === m[1]);
    if (cat) return { title: `${cat.title} زنانه | ${SITE}`, description: `خرید آنلاین ${cat.title} زنانه با کیفیت و رنگ‌بندی متنوع از فروشگاه مَهتاب. پرداخت امن و ارسال سریع.`, path, jsonLd: list(catalog.products.filter((p) => p.category === cat.slug)) };
  }
  if (path === '/secure') return { title: `خرید امن | ${SITE}`, description: 'پرداخت از درگاه بانکی معتبر، رمزگذاری SSL و ضمانت بازگشت کالا؛ با خیال راحت از مَهتاب خرید کنید.', path, jsonLd: [] };
  if (path === '/about') return { title: `درباره ما | ${SITE}`, description: 'مَهتاب، برندی ایرانی برای زنانی که ساده‌پوشی و کیفیت را دوست دارند.', path, jsonLd: org };
  if (path === '/payment/result') return { title: `نتیجه پرداخت | ${SITE}`, description: 'نتیجه پرداخت سفارش شما', path, noindex: true, jsonLd: [] };
  return { title: `صفحه پیدا نشد | ${SITE}`, description: DEFAULT_DESC, path, noindex: true, status: 404, jsonLd: [] };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function renderHead(meta: PageMeta, base: string): string {
  const url = `${base}${meta.path === '/' ? '/' : meta.path}`;
  const tags = [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}">`,
    meta.noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large">',
    `<link rel="canonical" href="${esc(url)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="fa_IR">',
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${base}/images/hero-model.webp">`,
    '<meta name="twitter:card" content="summary_large_image">',
    ...meta.jsonLd.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
  ];
  return tags.join('\n    ');
}
