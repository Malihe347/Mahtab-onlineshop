import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useCatalog } from './CatalogContext';
import { sizeAvailable } from '../lib/stock';

export interface CartLine { productId: number; colorIndex: number; sizeIndex: number; quantity: number }
interface CartValue {
  lines: CartLine[];
  count: number;
  total: number;
  lastAdded: number;
  add: (line: Omit<CartLine, 'quantity'>) => 'ok' | 'limit';
  change: (index: number, delta: number) => 'ok' | 'limit';
  clear: () => void;
}
const KEY = 'mahtab-cart-v1';
const Ctx = createContext<CartValue | null>(null);

function load(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((l): l is CartLine => ['productId', 'colorIndex', 'sizeIndex', 'quantity'].every((k) => Number.isInteger(l?.[k]) && l[k] >= 0) && l.quantity > 0 && l.quantity <= 10);
  } catch { return []; }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { product } = useCatalog();
  const [lines, setLines] = useState<CartLine[]>(load);
  const [lastAdded, setLastAdded] = useState(0);

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* storage unavailable */ } }, [lines]);

  const limitFor = useCallback((l: Omit<CartLine, 'quantity'>) => {
    const p = product(l.productId);
    return p ? sizeAvailable(p, l.colorIndex, l.sizeIndex) : 0;
  }, [product]);

  const add = useCallback<CartValue['add']>((l) => {
    const cur = lines.find((x) => x.productId === l.productId && x.colorIndex === l.colorIndex && x.sizeIndex === l.sizeIndex);
    if ((cur?.quantity ?? 0) + 1 > limitFor(l)) return 'limit';
    setLines((all) => cur ? all.map((x) => (x === cur ? { ...x, quantity: x.quantity + 1 } : x)) : [...all, { ...l, quantity: 1 }]);
    setLastAdded(Date.now());
    return 'ok';
  }, [lines, limitFor]);

  const change = useCallback<CartValue['change']>((index, delta) => {
    const l = lines[index];
    if (!l) return 'ok';
    if (delta > 0 && l.quantity + 1 > limitFor(l)) return 'limit';
    setLines((all) => all.flatMap((x, i) => (i !== index ? [x] : x.quantity + delta < 1 ? [] : [{ ...x, quantity: x.quantity + delta }])));
    return 'ok';
  }, [lines, limitFor]);

  const value = useMemo<CartValue>(() => ({
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    total: lines.reduce((s, l) => s + l.quantity * (product(l.productId)?.price ?? 0), 0),
    lastAdded, add, change, clear: () => setLines([]),
  }), [lines, lastAdded, add, change, product]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCart must be used inside CartProvider');
  return v;
}
