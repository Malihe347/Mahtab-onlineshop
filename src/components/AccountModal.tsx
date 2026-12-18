import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';

export default function AccountModal() {
  const { accountOpen, setAccountOpen, toast } = useUi();
  const { user, submit, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ name: '', mobile: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!accountOpen) return null;

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await submit(mode, mode === 'login' ? { mobile: form.mobile, password: form.password } : form);
    setBusy(false);
    setError(err);
    if (!err) { setAccountOpen(false); toast(mode === 'login' ? 'خوش آمدید' : 'ثبت‌نام انجام شد'); setForm({ name: '', mobile: '', password: '' }); }
  };

  return (
    <div className="ov on" onClick={(e) => { if (e.target === e.currentTarget) setAccountOpen(false); }}>
      <div className="modal checkout" role="dialog" aria-modal="true" aria-label="حساب کاربری">
        <button type="button" className="x" onClick={() => setAccountOpen(false)} aria-label="بستن">×</button>
        {user ? (
          <>
            <h3 style={{ marginBottom: 8 }}>{user.name}</h3>
            <p style={{ marginBottom: 16 }}>شماره موبایل: {user.mobile}</p>
            <button className="btn" style={{ width: '100%', margin: 0 }} onClick={async () => { await logout(); setAccountOpen(false); }}>خروج از حساب</button>
          </>
        ) : (
          <form onSubmit={send} noValidate>
            <div className="tabs">
              <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setError(null); }}>ورود</button>
              <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setError(null); }}>ثبت‌نام</button>
            </div>
            {mode === 'register' && <input value={form.name} onChange={set('name')} placeholder="نام و نام خانوادگی" aria-label="نام و نام خانوادگی" autoComplete="name" />}
            <input value={form.mobile} onChange={set('mobile')} placeholder="شماره موبایل" aria-label="شماره موبایل" inputMode="tel" maxLength={11} autoComplete="tel" />
            <input type="password" value={form.password} onChange={set('password')} placeholder="رمز عبور" aria-label="رمز عبور" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {error && <p className="err" role="alert">{error}</p>}
            <button className="btn" style={{ width: '100%', margin: 0 }} disabled={busy}>{mode === 'login' ? 'ورود' : 'ساخت حساب'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
