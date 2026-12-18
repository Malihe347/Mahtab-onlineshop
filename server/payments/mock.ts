import crypto from 'node:crypto';
import type { Gateway, PaymentRequest, VerifyResult } from './gateway.js';

interface Session { amountRial: number; callbackUrl: string; paid: boolean; refId?: string }

/** Luhn checksum – the same sanity check real card networks apply. */
export function luhnValid(card: string): boolean {
  if (!/^\d{16}$/.test(card)) return false;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    let d = Number(card[15 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * Local stand-in for a bank gateway (development and automated tests only; refused in production).
 * Card details are checked here, on the "bank" side – the shop itself never receives them.
 */
export class MockGateway implements Gateway {
  readonly name = 'mock' as const;
  private sessions = new Map<string, Session>();
  constructor(private readonly baseUrl: string) {}

  async request(req: PaymentRequest) {
    const authority = 'MOCK' + crypto.randomBytes(12).toString('hex').toUpperCase();
    this.sessions.set(authority, { amountRial: req.amountRial, callbackUrl: req.callbackUrl, paid: false });
    return { authority, payUrl: `${this.baseUrl}/mock-pay/${authority}` };
  }

  session(authority: string) { return this.sessions.get(authority); }

  /** Returns the callback URL to send the customer back to. */
  submitCard(authority: string, card: { number: string; expiry: string; cvv2: string } | null): { ok: boolean; redirect: string; error?: string } {
    const s = this.sessions.get(authority);
    if (!s) return { ok: false, redirect: '', error: 'unknown session' };
    const back = (status: 'OK' | 'NOK') => `${s.callbackUrl}${s.callbackUrl.includes('?') ? '&' : '?'}Authority=${authority}&Status=${status}`;
    if (!card) return { ok: false, redirect: back('NOK') };
    const m = /^(\d{2})\/(\d{2})$/.exec(card.expiry);
    const expired = !m || Number(m[1]) < 1 || Number(m[1]) > 12 || new Date(2000 + Number(m[2]), Number(m[1]), 1) <= new Date();
    if (!luhnValid(card.number.replace(/\s/g, '')) || expired || !/^\d{3,4}$/.test(card.cvv2)) {
      return { ok: false, redirect: '', error: 'اطلاعات کارت نامعتبر است' };
    }
    s.paid = true;
    s.refId = String(Math.floor(1e8 + Math.random() * 9e8));
    return { ok: true, redirect: back('OK') };
  }

  async verify({ authority, amountRial }: { authority: string; amountRial: number }): Promise<VerifyResult> {
    const s = this.sessions.get(authority);
    if (!s || !s.paid) return { ok: false, code: -53, message: 'not paid' };
    if (s.amountRial !== amountRial) return { ok: false, code: -50, message: 'amount mismatch' };
    return { ok: true, code: 100, refId: s.refId };
  }
}
