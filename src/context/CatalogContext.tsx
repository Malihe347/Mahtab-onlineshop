import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Catalog, CatalogProduct } from '../../shared/types';
import { fetchCatalog } from '../lib/api';

interface CatalogValue {
  catalog: Catalog | null;
  product: (id: number) => CatalogProduct | undefined;
  refresh: () => Promise<void>;
}
const Ctx = createContext<CatalogValue | null>(null);

function embedded(): Catalog | null {
  try {
    const el = document.getElementById('catalog-data');
    return el?.textContent ? (JSON.parse(el.textContent) as Catalog) : null;
  } catch { return null; }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog | null>(embedded);
  const refresh = useCallback(async () => { try { setCatalog(await fetchCatalog()); } catch { /* keep the last known catalog */ } }, []);
  useEffect(() => { if (!catalog) void refresh(); }, [catalog, refresh]);
  const value = useMemo<CatalogValue>(() => ({ catalog, refresh, product: (id) => catalog?.products.find((p) => p.id === id) }), [catalog, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCatalog() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCatalog must be used inside CatalogProvider');
  return v;
}
