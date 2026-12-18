import crypto from 'node:crypto';
import { z } from 'zod';
import { normalizeDigits } from '../shared/validation.js';
import type { Db } from './db.js';
import { AppError } from './errors.js';

const SESSION_MS = 30 * 24 * 3600_000;
const mobile = z.preprocess((v) => (typeof v === 'string' ? normalizeDigits(v.trim()) : v), z.string().regex(/^09\d{9}$/, 'شماره موبایل معتبر نیست'));
export const registerSchema = z.object({ name: z.string().trim().min(3, 'نام را کامل وارد کنید').max(80), mobile, password: z.string().min(8, 'رمز عبور حداقل ۸ کاراکتر باشد').max(100) });
export const loginSchema = z.object({ mobile, password: z.string().min(1).max(100) });
export interface SessionUser { id: number; name: string; mobile: string }

const sha = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const hash = (pw: string) => { const salt = crypto.randomBytes(16); return `${salt.toString('hex')}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`; };
const check = (pw: string, stored: string) => {
  const [salt, key] = stored.split(':');
  const a = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64), b = Buffer.from(key, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export class AuthService {
  constructor(private readonly db: Db) {}
  register(input: unknown) {
    const d = registerSchema.parse(input);
    try {
      const r = this.db.prepare('INSERT INTO users (name,mobile,password_hash,created_at) VALUES (?,?,?,?)').run(d.name, d.mobile, hash(d.password), Date.now());
      return this.open(Number(r.lastInsertRowid), { id: Number(r.lastInsertRowid), name: d.name, mobile: d.mobile });
    } catch { throw new AppError(409, 'exists', 'با این شماره قبلاً ثبت‌نام شده است'); }
  }
  login(input: unknown) {
    const d = loginSchema.parse(input);
    const u = this.db.prepare('SELECT id,name,mobile,password_hash FROM users WHERE mobile = ?').get(d.mobile) as (SessionUser & { password_hash: string }) | undefined;
    // same work and same message whether or not the account exists
    const ok = check(d.password, u?.password_hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (!u || !ok) throw new AppError(401, 'bad_credentials', 'شماره موبایل یا رمز عبور اشتباه است');
    return this.open(u.id, { id: u.id, name: u.name, mobile: u.mobile });
  }
  private open(id: number, user: SessionUser) {
    const token = crypto.randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha(token), id, Date.now() + SESSION_MS);
    return { token, user };
  }
  user(token: string | undefined): SessionUser | null {
    if (!token) return null;
    return (this.db.prepare('SELECT u.id,u.name,u.mobile FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').get(sha(token), Date.now()) as SessionUser | undefined) ?? null;
  }
  logout(token: string | undefined) { if (token) this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)); }
}
