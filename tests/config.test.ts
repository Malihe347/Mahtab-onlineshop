import { describe, expect, it } from 'vitest';
import { loadConfig } from '../server/config.js';

const prod = { NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://shop.example.ir', PAYMENT_GATEWAY: 'zarinpal', ZARINPAL_MERCHANT_ID: '12345678-1234-1234-1234-123456789012' };
describe('configuration safety', () => {
  it('accepts a valid production setup', () => expect(loadConfig(prod).gateway).toBe('zarinpal'));
  it('refuses the mock gateway in production', () => expect(() => loadConfig({ ...prod, PAYMENT_GATEWAY: 'mock' })).toThrow());
  it('requires https in production', () => expect(() => loadConfig({ ...prod, PUBLIC_BASE_URL: 'http://shop.example.ir' })).toThrow());
  it('requires a merchant id for Zarinpal', () => expect(() => loadConfig({ ...prod, ZARINPAL_MERCHANT_ID: '' })).toThrow());
  it('keeps order expiry longer than the gateway session', () => expect(() => loadConfig({ ...prod, ORDER_TTL_MINUTES: '5' })).toThrow());
  it('uses the Vercel production URL and requires a database URL', () => {
    const vercel = { ...prod, VERCEL: '1', PUBLIC_BASE_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: 'shop.example.ir', DATABASE_URL: 'postgresql://user:pass@host/db' };
    expect(loadConfig(vercel).baseUrl).toBe('https://shop.example.ir');
    expect(() => loadConfig({ ...vercel, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });
});
