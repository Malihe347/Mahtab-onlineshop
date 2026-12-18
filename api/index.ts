import path from 'node:path';
import { createApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { openDatabase } from '../server/db.js';
import { AuthService } from '../server/auth.js';
import { OrderService } from '../server/orders.js';
import { ZarinpalGateway } from '../server/payments/zarinpal.js';

const config = loadConfig();
const db = await openDatabase(config.dbPath, config.databaseUrl);
const gateway = new ZarinpalGateway(config.merchantId!, config.sandbox);
const orders = new OrderService(db, gateway, { baseUrl: config.baseUrl, ttlMs: config.orderTtlMs });

await orders.recoverInterrupted();
await orders.expireStale();

export default createApp({
  config,
  gateway,
  orders,
  auth: new AuthService(db),
  webRoot: path.resolve(process.cwd(), 'dist'),
});
