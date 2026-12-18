import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import type { Config } from './config.js';
import { AppError } from './errors.js';
import type { OrderService } from './orders.js';
import type { AuthService } from './auth.js';
import { MockGateway } from './payments/mock.js';
import type { Gateway } from './payments/gateway.js';
import { metaFor, renderHead } from './seo.js';

interface Deps { config: Config; gateway: Gateway; orders: OrderService; auth: AuthService; webRoot: string }

const AUTHORITY = /^[A-Za-z0-9]{10,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function createApp({ config, gateway, orders, auth, webRoot }: Deps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(helmet({
    hsts: config.env === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:'],
        'font-src': ["'self'"],
        'connect-src': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use(compression());

  /* ---------- API ---------- */
  const api = express.Router();
  api.use(rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false }));
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && !req.is('application/json')) return next(new AppError(415, 'unsupported_media_type', 'Content-Type must be application/json'));
    next();
  });
  api.use(express.json({ limit: '20kb' }));

  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.get('/catalog', async (_req, res, next) => {
    try { res.json(await orders.catalog()); } catch (e) { next(e); }
  });

  api.post('/orders', rateLimit({ windowMs: 10 * 60_000, limit: 12, standardHeaders: true, legacyHeaders: false, message: { error: 'rate_limited', message: 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.' } }), async (req, res, next) => {
    try { res.status(201).json(await orders.create(req.body)); } catch (e) { next(e); }
  });

  api.get('/orders/:token', async (req, res, next) => {
    if (!TOKEN.test(req.params.token)) return res.status(404).json({ error: 'not_found' });
    try {
      const o = await orders.publicOrder(req.params.token);
      return o ? res.json(o) : res.status(404).json({ error: 'not_found' });
    } catch (e) { next(e); }
  });

  // The bank sends the customer here. Nothing in this request is trusted: we only learn *which*
  // transaction to check, then ask the gateway server-to-server whether it was really paid.
  api.get('/payment/callback', async (req, res, next) => {
    try {
      const authority = String(req.query.Authority ?? '');
      const status = req.query.Status === 'OK' ? 'OK' : 'NOK';
      if (!AUTHORITY.test(authority)) return res.redirect(303, '/payment/result?status=unknown');
      const r = await orders.settle(authority, status);
      return res.redirect(303, r.token ? `/payment/result?token=${r.token}` : '/payment/result?status=unknown');
    } catch (e) { next(e); }
  });
  const sid = (req: Request) => /(?:^|; )sid=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  const cookie = (res: Response, token: string, maxAge: number) =>
    res.append('Set-Cookie', `sid=${token}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${config.env === 'production' ? '; Secure' : ''}`);
  const authLimit = rateLimit({ windowMs: 10 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'rate_limited', message: 'تلاش‌های زیاد؛ کمی بعد دوباره امتحان کنید.' } });
  api.get('/auth/me', async (req, res, next) => {
    try { res.json({ user: await auth.user(sid(req)) }); } catch (e) { next(e); }
  });
  api.post('/auth/register', authLimit, async (req, res, next) => {
    try { const r = await auth.register(req.body); cookie(res, r.token, 2_592_000); res.status(201).json({ user: r.user }); } catch (e) { next(e); }
  });
  api.post('/auth/login', authLimit, async (req, res, next) => {
    try { const r = await auth.login(req.body); cookie(res, r.token, 2_592_000); res.json({ user: r.user }); } catch (e) { next(e); }
  });
  api.post('/auth/logout', async (req, res, next) => {
    try { await auth.logout(sid(req)); cookie(res, '', 0); res.json({ ok: true }); } catch (e) { next(e); }
  });
  app.use('/api', api);

  /* ---------- development bank simulator ---------- */
  if (gateway instanceof MockGateway) {
    const form = express.urlencoded({ extended: false, limit: '2kb' });
    const page = (authority: string, error = '') => `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه آزمایشی</title>
<body style="font-family:Tahoma,sans-serif;max-width:360px;margin:40px auto;padding:0 16px"><h2>درگاه پرداخت آزمایشی</h2>
<p style="color:#b91c1c">${error}</p><form method="post" action="/mock-pay/${authority}">
<input name="number" placeholder="شماره کارت ۱۶ رقمی" inputmode="numeric" autocomplete="off" style="width:100%;margin:6px 0;padding:8px">
<input name="expiry" placeholder="MM/YY" style="width:48%;padding:8px"> <input name="cvv2" placeholder="CVV2" style="width:48%;padding:8px">
<button style="width:100%;margin-top:10px;padding:10px">پرداخت</button><button name="cancel" value="1" style="width:100%;margin-top:6px;padding:10px">انصراف</button></form></body></html>`;
    app.get('/mock-pay/:authority', (req, res) => AUTHORITY.test(req.params.authority) && gateway.session(req.params.authority) ? res.send(page(req.params.authority)) : res.status(404).send('not found'));
    app.post('/mock-pay/:authority', form, (req, res) => {
      const a = req.params.authority;
      if (!AUTHORITY.test(a) || !gateway.session(a)) return res.status(404).send('not found');
      const r = gateway.submitCard(a, req.body.cancel ? null : { number: String(req.body.number ?? ''), expiry: String(req.body.expiry ?? ''), cvv2: String(req.body.cvv2 ?? '') });
      return r.redirect ? res.redirect(303, r.redirect) : res.status(422).send(page(a, r.error));
    });
  }

  /* ---------- crawlers ---------- */
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /payment/\nSitemap: ${config.baseUrl}/sitemap.xml\n`));
  app.get('/sitemap.xml', async (_req, res, next) => {
    try {
    const cat = await orders.catalog();
    const urls = ['/', '/products', '/secure', '/about', ...cat.categories.map((c) => `/category/${c.slug}`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${config.baseUrl}${u === '/' ? '/' : u}</loc></url>`).join('\n')}\n</urlset>\n`);
    } catch (e) { next(e); }
  });

  /* ---------- web app ---------- */
  const indexFile = path.join(webRoot, 'index.html');
  if (fs.existsSync(indexFile)) {
    const template = fs.readFileSync(indexFile, 'utf8').replace(/<title>.*?<\/title>/s, ''); // the real title is injected per page
    app.use('/assets', express.static(path.join(webRoot, 'assets'), { immutable: true, maxAge: '1y', index: false }));
    app.use(express.static(webRoot, { maxAge: '7d', index: false, setHeaders: (res, p) => { if (/\.(woff2)$/.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
    app.get('*', async (req, res, next) => {
      try {
      const catalog = await orders.catalog();
      const meta = metaFor(req.path, catalog, config.baseUrl);
      const data = JSON.stringify(catalog).replace(/</g, '\\u003c');
      const html = template
        .replace('<!--app-head-->', renderHead(meta, config.baseUrl))
        .replace('<!--app-data-->', `<script type="application/json" id="catalog-data">${data}</script>`);
      res.status(meta.status ?? 200).set('Cache-Control', 'no-cache').type('html').send(html);
      } catch (e) { next(e); }
    });
  }

  /* ---------- errors ---------- */
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) return res.status(400).json({ error: 'validation', message: err.issues[0]?.message ?? 'اطلاعات واردشده معتبر نیست', fields: err.issues.map((i) => i.path.join('.')) });
    if (err instanceof AppError) return res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
    if (typeof err === 'object' && err && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'درخواست نامعتبر است' });
    console.error(JSON.stringify({ level: 'error', error: String(err) }));
    return res.status(500).json({ error: 'server_error', message: 'خطای داخلی سرور' });
  });
  return app;
}
