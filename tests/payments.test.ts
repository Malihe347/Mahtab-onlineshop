import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import type { Config } from '../server/config.js';
import { openDb, type Db } from '../server/db.js';
import { AuthService } from '../server/auth.js';
import { OrderService } from '../server/orders.js';
import { MockGateway, luhnValid } from '../server/payments/mock.js';

const customer = { name: 'علی رضایی', mobile: '09123456789', postalCode: '1234567890', address: 'تهران، خیابان ولیعصر، پلاک ۱۰' };
const config: Config = { env: 'test', port: 0, baseUrl: 'http://localhost:3999', gateway: 'mock', sandbox: false, orderTtlMs: 20 * 60_000, dbPath: ':memory:', trustProxy: 0 };
const GOOD_CARD = { number: '4242424242424242', expiry: '12/39', cvv2: '123' };

let db: Db; let gw: MockGateway; let svc: OrderService;
const qty = (p: number, c: number, s: number) => (db.prepare('SELECT quantity FROM stock WHERE product_id=? AND color_index=? AND size_index=?').get(p, c, s) as { quantity: number }).quantity;
const authorityOf = (token: string) => (db.prepare('SELECT authority FROM orders WHERE token=?').get(token) as { authority: string }).authority;
const item = (productId: number, colorIndex = 0, sizeIndex = 0, quantity = 1) => ({ productId, colorIndex, sizeIndex, quantity });
const alt = () => { const r = db.prepare('SELECT product_id p, color_index c, size_index s FROM stock WHERE product_id != 1 AND quantity >= 2 ORDER BY product_id LIMIT 1').get() as { p: number; c: number; s: number }; return item(r.p, r.c, r.s); };
// product 1 / color 0 / size 2 has 5 in stock, size 1 has 0 (see seed)
beforeEach(() => { db = openDb(':memory:'); gw = new MockGateway(config.baseUrl); svc = new OrderService(db, gw, { baseUrl: config.baseUrl, ttlMs: config.orderTtlMs }); });

describe('order creation', () => {
  it('prices come from the database, never from the client', async () => {
    const price = (db.prepare('SELECT price FROM products WHERE id=1').get() as { price: number }).price;
    const { token } = await svc.create({ items: [{ ...item(1, 0, 2, 2), price: 1 }], customer, total: 1 });
    expect((await svc.publicOrder(token))?.total).toBe(price * 2);
  });
  it('reserves stock immediately', async () => {
    const before = qty(1, 0, 2);
    await svc.create({ items: [item(1, 0, 2, 2)], customer });
    expect(qty(1, 0, 2)).toBe(before - 2);
  });
  it('refuses out-of-stock items and never goes negative', async () => {
    expect(qty(1, 0, 1)).toBe(0);
    await expect(svc.create({ items: [item(1, 0, 1, 1)], customer })).rejects.toMatchObject({ status: 409, code: 'out_of_stock' });
    expect(qty(1, 0, 1)).toBe(0);
  });
  it('cannot oversell the last items even with concurrent checkouts', async () => {
    db.prepare('UPDATE stock SET quantity=1 WHERE product_id=1 AND color_index=0 AND size_index=2').run();
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => svc.create({ items: [item(1, 0, 2, 1)], customer })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(qty(1, 0, 2)).toBe(0);
  });
  it('rolls back the whole order when any line is unavailable', async () => {
    const before = qty(1, 0, 2);
    await expect(svc.create({ items: [item(1, 0, 2, 1), item(1, 0, 1, 1)], customer })).rejects.toMatchObject({ code: 'out_of_stock' });
    expect(qty(1, 0, 2)).toBe(before);
  });
  it('rejects invalid products, indices and customer data', async () => {
    await expect(svc.create({ items: [item(9999)], customer })).rejects.toMatchObject({ code: 'invalid_item' });
    await expect(svc.create({ items: [item(1, 7, 0)], customer })).rejects.toMatchObject({ code: 'invalid_item' });
    await expect(svc.create({ items: [item(1, 0, 2)], customer: { ...customer, mobile: '12345' } })).rejects.toThrow();
    await expect(svc.create({ items: [item(1, 0, 2, 0)], customer })).rejects.toThrow();
  });
  it('accepts Persian digits in the form', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer: { ...customer, mobile: '۰۹۱۲۳۴۵۶۷۸۹', postalCode: '۱۲۳۴۵۶۷۸۹۰' } });
    expect(token).toHaveLength(43);
  });
});

describe('payment verification', () => {
  it('marks an order paid only after the gateway confirms it', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token);
    expect(gw.submitCard(a, GOOD_CARD).ok).toBe(true);
    expect(await svc.settle(a, 'OK')).toMatchObject({ status: 'paid' });
    expect(await svc.publicOrder(token)).toMatchObject({ status: 'paid', refId: expect.any(String) });
  });
  it('a forged "OK" callback without a real payment is rejected and stock is restored', async () => {
    const before = qty(1, 0, 2);
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    expect(await svc.settle(authorityOf(token), 'OK')).toMatchObject({ status: 'failed' });
    expect(qty(1, 0, 2)).toBe(before);
    expect((await svc.publicOrder(token))?.refId).toBeNull();
  });
  it('an invalid card number never completes a payment', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token);
    expect(luhnValid('4242424242424241')).toBe(false);
    expect(gw.submitCard(a, { ...GOOD_CARD, number: '4242424242424241' }).ok).toBe(false);
    expect(gw.submitCard(a, { ...GOOD_CARD, expiry: '01/20' }).ok).toBe(false);
    expect((await svc.settle(a, 'OK')).status).toBe('failed');
  });
  it('replaying a successful callback does not charge or change anything twice', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token); gw.submitCard(a, GOOD_CARD);
    await svc.settle(a, 'OK'); const after = qty(1, 0, 2); const ref = (await svc.publicOrder(token))?.refId;
    expect((await svc.settle(a, 'OK')).status).toBe('paid');
    expect(qty(1, 0, 2)).toBe(after); expect((await svc.publicOrder(token))?.refId).toBe(ref);
  });
  it('simultaneous callbacks verify exactly once', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token); gw.submitCard(a, GOOD_CARD);
    let verifies = 0; const real = gw.verify.bind(gw); gw.verify = async (x) => { verifies++; return real(x); };
    await Promise.all([svc.settle(a, 'OK'), svc.settle(a, 'OK'), svc.settle(a, 'OK')]);
    expect(verifies).toBe(1);
  });
  it('a customer who cancels gets the stock back, and a later "OK" cannot revive the order', async () => {
    const before = qty(1, 0, 2);
    const { token } = await svc.create({ items: [item(1, 0, 2, 2)], customer });
    const a = authorityOf(token);
    expect((await svc.settle(a, 'NOK')).status).toBe('cancelled');
    expect(qty(1, 0, 2)).toBe(before);
    gw.submitCard(a, GOOD_CARD);
    expect((await svc.settle(a, 'OK')).status).toBe('cancelled');
    expect(qty(1, 0, 2)).toBe(before);
  });
  it('a payment for a different amount is rejected', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token); gw.submitCard(a, GOOD_CARD);
    db.prepare('UPDATE orders SET total = total + 1000 WHERE token=?').run(token); // simulate tampering
    expect((await svc.settle(a, 'OK')).status).toBe('failed');
  });
  it('each authority belongs to exactly one order', async () => {
    const a1 = authorityOf((await svc.create({ items: [item(1, 0, 2)], customer })).token);
    const t2 = (await svc.create({ items: [alt()], customer })).token;
    gw.submitCard(a1, GOOD_CARD); await svc.settle(a1, 'OK');
    expect((await svc.publicOrder(t2))?.status).toBe('pending');
  });
  it('unknown authorities are ignored', async () => {
    expect(await svc.settle('NOSUCHAUTHORITY123', 'OK')).toEqual({ status: 'unknown' });
  });
  it('unpaid orders expire and release their stock; paid orders are untouched', async () => {
    const before = qty(1, 0, 2);
    const t1 = (await svc.create({ items: [item(1, 0, 2)], customer })).token;
    const t2 = (await svc.create({ items: [alt()], customer })).token;
    gw.submitCard(authorityOf(t2), GOOD_CARD); await svc.settle(authorityOf(t2), 'OK');
    expect(await svc.expireStale(Date.now() + 3600_000)).toBe(1);
    expect((await svc.publicOrder(t1))?.status).toBe('expired'); expect(qty(1, 0, 2)).toBe(before);
    expect((await svc.publicOrder(t2))?.status).toBe('paid');
  });
  it('a gateway outage at verification keeps the order recoverable (no stock loss, no false success)', async () => {
    const { token } = await svc.create({ items: [item(1, 0, 2)], customer });
    const a = authorityOf(token); gw.submitCard(a, GOOD_CARD);
    gw.verify = async () => { throw new Error('network down'); };
    expect((await svc.settle(a, 'OK')).status).toBe('pending');
  });
  it('a gateway outage when starting payment releases the reservation', async () => {
    const before = qty(1, 0, 2);
    gw.request = async () => { throw new Error('down'); };
    await expect(svc.create({ items: [item(1, 0, 2)], customer })).rejects.toMatchObject({ status: 502 });
    expect(qty(1, 0, 2)).toBe(before);
  });
});

describe('HTTP layer', () => {
  let base = ''; let close: () => void;
  beforeEach(async () => {
    const app = createApp({ config, gateway: gw, orders: svc, auth: new AuthService(db), webRoot: '/nonexistent' });
    const s = app.listen(0); base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; close = () => s.close();
    return () => close();
  });
  const post = (body: unknown, type = 'application/json') => fetch(`${base}/api/orders`, { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) });

  it('full purchase through the real endpoints and the bank page', async () => {
    const r = await post({ items: [item(1, 0, 2)], customer }); expect(r.status).toBe(201);
    const { paymentUrl, token } = await r.json() as { paymentUrl: string; token: string };
    const authority = paymentUrl.split('/').pop()!;
    const pay = await fetch(`${base}/mock-pay/${authority}`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ number: '4242424242424242', expiry: '12/39', cvv2: '123' }) });
    expect(pay.status).toBe(303);
    const loc = new URL(pay.headers.get('location')!);
    const cb = await fetch(`${base}${loc.pathname}${loc.search}`, { redirect: 'manual' });
    expect(cb.headers.get('location')).toBe(`/payment/result?token=${token}`);
    expect(await (await fetch(`${base}/api/orders/${token}`)).json()).toMatchObject({ status: 'paid' });
  });
  it('bank page rejects a wrong card number (422) and no payment happens', async () => {
    const { paymentUrl, token } = await (await post({ items: [item(1, 0, 2)], customer })).json() as { paymentUrl: string; token: string };
    const pay = await fetch(`${base}${new URL(paymentUrl).pathname}`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ number: '1111111111111111', expiry: '12/39', cvv2: '123' }) });
    expect(pay.status).toBe(422);
    const authority = paymentUrl.split('/').pop()!;
    await fetch(`${base}/api/payment/callback?Authority=${authority}&Status=OK`, { redirect: 'manual' });
    expect(await (await fetch(`${base}/api/orders/${token}`)).json()).toMatchObject({ status: 'failed', refId: null });
  });
  it('hand-made callbacks with bad parameters go nowhere', async () => {
    for (const q of ['', '?Authority=../../etc', '?Authority=A&Status=OK', `?Authority=${'x'.repeat(200)}&Status=OK`]) {
      const r = await fetch(`${base}/api/payment/callback${q}`, { redirect: 'manual' });
      expect(r.headers.get('location')).toBe('/payment/result?status=unknown');
    }
  });
  it('validates input and content type', async () => {
    expect((await post({ items: [item(1)], customer: { ...customer, mobile: 'abc' } })).status).toBe(400);
    expect((await post('{bad json')).status).toBe(400);
    expect((await post('items=1', 'application/x-www-form-urlencoded')).status).toBe(415);
    expect((await post({ items: [], customer })).status).toBe(400);
  });
  it('does not expose real stock numbers or internal details', async () => {
    const c = await (await fetch(`${base}/api/catalog`)).json() as { products: { available: number[][] }[] };
    expect(Math.max(...c.products.flatMap((p) => p.available.flat()))).toBeLessThanOrEqual(5);
    expect((await fetch(`${base}/api/orders/short`)).status).toBe(404);
  });
  it('sends security headers', async () => {
    const h = (await fetch(`${base}/api/health`)).headers;
    expect(h.get('x-powered-by')).toBeNull(); expect(h.get('content-security-policy')).toContain("default-src 'self'");
    expect(h.get('x-content-type-options')).toBe('nosniff'); expect(h.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });
  it('rate-limits order creation', async () => {
    let limited = 0;
    for (let i = 0; i < 16; i++) { const r = await post({ items: [], customer }); if (r.status === 429) limited++; }
    expect(limited).toBeGreaterThan(0);
  });
});

describe('accounts', () => {
  it('registers, logs in with the right password only, and logs out', async () => {
    const auth = new AuthService(db);
    const r = await auth.register({ name: 'مریم احمدی', mobile: '۰۹۱۲۱۱۱۲۲۲۲', password: 'secret-pass-1' });
    expect((await auth.user(r.token))?.mobile).toBe('09121112222');
    await expect(auth.register({ name: 'مریم احمدی', mobile: '09121112222', password: 'secret-pass-1' })).rejects.toThrow();
    await expect(auth.login({ mobile: '09121112222', password: 'wrong-pass-123' })).rejects.toThrow();
    const l = await auth.login({ mobile: '09121112222', password: 'secret-pass-1' });
    await auth.logout(l.token); expect(await auth.user(l.token)).toBeNull();
    await expect(auth.register({ name: 'علی', mobile: '09121112223', password: 'short' })).rejects.toThrow();
  });
});
