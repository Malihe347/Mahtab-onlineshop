import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

interface UiValue {
  productId: number | null;
  openProduct: (id: number | null) => void;
  cartOpen: boolean;
  setCartOpen: (v: boolean) => void;
  accountOpen: boolean;
  setAccountOpen: (v: boolean) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (v: boolean) => void;
  toast: (message: string) => void;
  toastText: string;
}
const Ctx = createContext<UiValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [productId, openProduct] = useState<number | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [toastText, setToastText] = useState('');
  const timer = useRef<number>();
  const toast = useCallback((m: string) => {
    setToastText(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastText(''), 2200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const value = useMemo(() => ({ productId, openProduct, cartOpen, setCartOpen, checkoutOpen, setCheckoutOpen, accountOpen, setAccountOpen, toast, toastText }), [productId, cartOpen, checkoutOpen, accountOpen, toast, toastText]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUi() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUi must be used inside UiProvider');
  return v;
}
