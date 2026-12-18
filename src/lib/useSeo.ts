import { useEffect } from 'react';

interface Seo { title: string; description: string; path: string; noindex?: boolean }

function setMeta(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el) { el = create(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
}

/** Keeps title/description/canonical in sync on client-side navigation (the server renders them for the first load). */
export function useSeo({ title, description, path, noindex }: Seo) {
  useEffect(() => {
    document.title = title;
    const meta = (name: string, content: string, prop = false) =>
      setMeta(`meta[${prop ? 'property' : 'name'}="${name}"]`, () => { const m = document.createElement('meta'); m.setAttribute(prop ? 'property' : 'name', name); return m; }, 'content', content);
    meta('description', description);
    meta('robots', noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large');
    meta('og:title', title, true);
    meta('og:description', description, true);
    setMeta('link[rel="canonical"]', () => { const l = document.createElement('link'); l.rel = 'canonical'; return l; }, 'href', `${location.origin}${path}`);
  }, [title, description, path, noindex]);
}
