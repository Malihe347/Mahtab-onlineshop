import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),
  PAYMENT_GATEWAY: z.enum(['zarinpal', 'mock']).default('mock'),
  ZARINPAL_MERCHANT_ID: z.string().optional(),
  ZARINPAL_SANDBOX: z.enum(['true', 'false']).default('false'),
  /** must be longer than the gateway session (≈15 min) so a late callback can still be verified */
  ORDER_TTL_MINUTES: z.coerce.number().int().min(16).default(20),
  DB_PATH: z.string().default('data/shop.db'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  baseUrl: string;
  gateway: 'zarinpal' | 'mock';
  merchantId?: string;
  sandbox: boolean;
  orderTtlMs: number;
  dbPath: string;
  trustProxy: number;
}

export function loadConfig(raw: NodeJS.ProcessEnv = process.env): Config {
  const e = schema.parse(raw);
  const cfg: Config = {
    env: e.NODE_ENV,
    port: e.PORT,
    baseUrl: e.PUBLIC_BASE_URL.replace(/\/+$/, ''),
    gateway: e.PAYMENT_GATEWAY,
    merchantId: e.ZARINPAL_MERCHANT_ID,
    sandbox: e.ZARINPAL_SANDBOX === 'true',
    orderTtlMs: e.ORDER_TTL_MINUTES * 60_000,
    dbPath: e.DB_PATH,
    trustProxy: e.TRUST_PROXY,
  };
  if (cfg.env === 'production') {
    if (cfg.gateway === 'mock') throw new Error('PAYMENT_GATEWAY=mock is not allowed in production');
    if (!cfg.baseUrl.startsWith('https://')) throw new Error('PUBLIC_BASE_URL must be https:// in production');
  }
  if (cfg.gateway === 'zarinpal' && !/^[0-9a-f-]{36}$/i.test(cfg.merchantId ?? '')) {
    throw new Error('ZARINPAL_MERCHANT_ID must be the 36-character merchant id from your Zarinpal panel');
  }
  return cfg;
}
