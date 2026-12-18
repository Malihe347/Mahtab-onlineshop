import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  PUBLIC_BASE_URL: z.string().url().optional(),
  PAYMENT_GATEWAY: z.enum(['zarinpal', 'mock']).default('mock'),
  ZARINPAL_MERCHANT_ID: z.string().optional(),
  ZARINPAL_SANDBOX: z.enum(['true', 'false']).default('false'),
  /** must be longer than the gateway session (≈15 min) so a late callback can still be verified */
  ORDER_TTL_MINUTES: z.coerce.number().int().min(16).default(20),
  DB_PATH: z.string().default('data/shop.db'),
  DATABASE_URL: z.string().url().optional(),
  POSTGRES_URL: z.string().url().optional(),
  VERCEL: z.enum(['1', 'true']).optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  VERCEL_URL: z.string().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).optional(),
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
  databaseUrl?: string;
  trustProxy: number;
}

export function loadConfig(raw: NodeJS.ProcessEnv = process.env): Config {
  const e = schema.parse(raw);
  const vercelHost = e.VERCEL_PROJECT_PRODUCTION_URL ?? e.VERCEL_URL;
  const baseUrl = e.PUBLIC_BASE_URL ?? (vercelHost ? `https://${vercelHost.replace(/^https?:\/\//, '')}` : 'http://localhost:3000');
  const databaseUrl = e.DATABASE_URL ?? e.POSTGRES_URL;
  const cfg: Config = {
    env: e.NODE_ENV,
    port: e.PORT,
    baseUrl: baseUrl.replace(/\/+$/, ''),
    gateway: e.PAYMENT_GATEWAY,
    merchantId: e.ZARINPAL_MERCHANT_ID,
    sandbox: e.ZARINPAL_SANDBOX === 'true',
    orderTtlMs: e.ORDER_TTL_MINUTES * 60_000,
    dbPath: e.DB_PATH,
    databaseUrl,
    trustProxy: e.TRUST_PROXY ?? (e.VERCEL ? 1 : 0),
  };
  if (cfg.env === 'production') {
    if (cfg.gateway === 'mock') throw new Error('PAYMENT_GATEWAY=mock is not allowed in production');
    if (!cfg.baseUrl.startsWith('https://')) throw new Error('PUBLIC_BASE_URL must be https:// in production');
    if (e.VERCEL && !cfg.databaseUrl) throw new Error('DATABASE_URL is required for a Vercel production deployment');
  }
  if (cfg.gateway === 'zarinpal' && !/^[0-9a-f-]{36}$/i.test(cfg.merchantId ?? '')) {
    throw new Error('ZARINPAL_MERCHANT_ID must be the 36-character merchant id from your Zarinpal panel');
  }
  return cfg;
}
