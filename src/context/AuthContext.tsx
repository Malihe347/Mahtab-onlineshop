import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface User { id: number; name: string; mobile: string }
interface AuthValue {
  user: User | null;
  submit: (mode: 'login' | 'register', data: Record<string, string>) => Promise<string | null>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthValue | null>(null);

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => { fetch('/api/auth/me').then((r) => r.json()).then((d) => setUser(d.user ?? null)).catch(() => undefined); }, []);
  const submit = useCallback<AuthValue['submit']>(async (mode, data) => {
    const r = await post(`/api/auth/${mode}`, data);
    if (r.ok) { setUser(r.data.user); return null; }
    return r.data.message ?? 'خطایی رخ داد. دوباره تلاش کنید.';
  }, []);
  const logout = useCallback(async () => { await post('/api/auth/logout'); setUser(null); }, []);
  const value = useMemo(() => ({ user, submit, logout }), [user, submit, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
