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
  async register(input: unknown) {
    const d = registerSchema.parse(input);
    try {
      const r = await this.db.execute(
        'INSERT INTO users (name,mobile,password_hash,created_at) VALUES (?,?,?,?) RETURNING id',
        [d.name, d.mobile, hash(d.password), Date.now()],
      );
      const id = Number(r.lastInsertRowid);
      return await this.open(id, { id, name: d.name, mobile: d.mobile });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError(409, 'exists', 'با این شماره قبلاً ثبت‌نام شده است');
      throw error;
    }
  }
  async login(input: unknown) {
    const d = loginSchema.parse(input);
    const u = (await this.db.query<SessionUser & { password_hash: string }>(
      'SELECT id,name,mobile,password_hash FROM users WHERE mobile = ?',
      [d.mobile],
    ))[0];
    // same work and same message whether or not the account exists
    const ok = check(d.password, u?.password_hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (!u || !ok) throw new AppError(401, 'bad_credentials', 'شماره موبایل یا رمز عبور اشتباه است');
    return await this.open(u.id, { id: u.id, name: u.name, mobile: u.mobile });
  }
  private async open(id: number, user: SessionUser) {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.db.execute('INSERT INTO sessions VALUES (?,?,?)', [sha(token), id, Date.now() + SESSION_MS]);
    return { token, user };
  }
  async user(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;
    return (await this.db.query<SessionUser>(
      'SELECT u.id,u.name,u.mobile FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',
      [sha(token), Date.now()],
    ))[0] ?? null;
  }
  async logout(token: string | undefined) {
    if (token) await this.db.execute('DELETE FROM sessions WHERE token_hash = ?', [sha(token)]);
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = 'code' in error ? String(error.code) : '';
  return code === '23505' || code === 'SQLITE_CONSTRAINT_UNIQUE';
}
