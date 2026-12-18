import crypto from 'node:crypto';
import { createOrderSchema, type OrderItemInput } from '../shared/validation.js';
import type { Catalog, CatalogProduct, OrderStatus, PublicOrder } from '../shared/types.js';
import type { Db } from './db.js';
import { AppError } from './errors.js';
import type { Gateway } from './payments/gateway.js';

const MAX_ORDER_TOMAN = 200_000_000;
const AVAILABLE_CAP = 5;

interface OrderRow {
  id: number; token: string; status: OrderStatus; total: number; authority: string | null; ref_id: string | null; mobile: string;
}
export type SettleOutcome = { status: OrderStatus | 'unknown'; token?: string };

export class OrderService {
  constructor(
    private readonly db: Db,
    private readonly gateway: Gateway,
    private readonly opts: { baseUrl: string; ttlMs: number; log?: (event: string, data: object) => void },
  ) {}

  private log(event: string, data: object) { this.opts.log?.(event, data); }

  /* ---------- catalog (read model) ---------- */
  catalog(): Catalog {
    const cats = this.db.prepare('SELECT slug, title FROM categories ORDER BY sort').all() as Catalog['categories'];
    const rows = this.db.prepare('SELECT * FROM products ORDER BY id').all() as {
      id: number; category: string; name: string; price: number; description: string; sizes: string; colors: string;
    }[];
    const stock = this.db.prepare('SELECT product_id, color_index, size_index, quantity FROM stock').all() as {
      product_id: number; color_index: number; size_index: number; quantity: number;
    }[];
    const byProduct = new Map<number, number[][]>();
    for (const s of stock) {
      const grid = byProduct.get(s.product_id) ?? [];
      (grid[s.color_index] ??= [])[s.size_index] = Math.min(s.quantity, AVAILABLE_CAP);
      byProduct.set(s.product_id, grid);
    }
    const sold = new Map((this.db.prepare("SELECT oi.product_id AS id, SUM(oi.quantity) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status = 'paid' GROUP BY oi.product_id").all() as { id: number; n: number }[]).map((r) => [r.id, r.n]));
    const products: CatalogProduct[] = rows.map((r) => ({
      id: r.id, category: r.category, name: r.name, price: r.price, description: r.description,
      sizes: JSON.parse(r.sizes), colors: JSON.parse(r.colors), available: byProduct.get(r.id) ?? [], sales: sold.get(r.id) ?? 0,
    }));
    return { categories: cats, products };
  }

  /* ---------- checkout ---------- */
  async create(input: unknown): Promise<{ token: string; paymentUrl: string }> {
    const data = createOrderSchema.parse(input);
    const items = mergeItems(data.items);
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();

    const reserve = this.db.prepare(
      'UPDATE stock SET quantity = quantity - ? WHERE product_id = ? AND color_index = ? AND size_index = ? AND quantity >= ?',
    );
    const getProduct = this.db.prepare('SELECT price, name, sizes, colors FROM products WHERE id = ?');
    const getQty = this.db.prepare('SELECT quantity FROM stock WHERE product_id = ? AND color_index = ? AND size_index = ?');

    const placed = this.db.transaction(() => {
      let total = 0;
      const lines: { it: OrderItemInput; price: number }[] = [];
      for (const it of items) {
        const p = getProduct.get(it.productId) as { price: number; name: string; sizes: string; colors: string } | undefined;
        if (!p || it.colorIndex >= JSON.parse(p.colors).length || it.sizeIndex >= JSON.parse(p.sizes).length) {
          throw new AppError(400, 'invalid_item', 'کالای انتخاب‌شده معتبر نیست');
        }
        const r = reserve.run(it.quantity, it.productId, it.colorIndex, it.sizeIndex, it.quantity);
        if (r.changes !== 1) {
          const left = (getQty.get(it.productId, it.colorIndex, it.sizeIndex) as { quantity: number } | undefined)?.quantity ?? 0;
          throw new AppError(409, 'out_of_stock', `موجودی «${p.name}» کافی نیست`, { ...it, available: Math.min(left, AVAILABLE_CAP) });
        }
        total += p.price * it.quantity;
        lines.push({ it, price: p.price });
      }
      if (total > MAX_ORDER_TOMAN) throw new AppError(400, 'order_too_large', 'مبلغ سفارش بیش از سقف مجاز است');
      const ins = this.db.prepare(
        `INSERT INTO orders (token,status,total,name,mobile,postal_code,address,gateway,created_at,expires_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
      ).run(token, 'pending', total, data.customer.name, data.customer.mobile, data.customer.postalCode,
        data.customer.address, this.gateway.name, now, now + this.opts.ttlMs);
      const orderId = Number(ins.lastInsertRowid);
      const insItem = this.db.prepare('INSERT INTO order_items VALUES (?,?,?,?,?,?)');
      for (const l of lines) insItem.run(orderId, l.it.productId, l.it.colorIndex, l.it.sizeIndex, l.it.quantity, l.price);
      return { orderId, total };
    })();

    try {
      const pay = await this.gateway.request({
        amountRial: placed.total * 10,
        description: `سفارش شماره ${placed.orderId}`,
        callbackUrl: `${this.opts.baseUrl}/api/payment/callback`,
        mobile: data.customer.mobile,
      });
      this.db.prepare('UPDATE orders SET authority = ? WHERE id = ?').run(pay.authority, placed.orderId);
      this.log('order_created', { orderId: placed.orderId, total: placed.total });
      return { token, paymentUrl: pay.payUrl };
    } catch (err) {
      this.release(placed.orderId, 'failed');
      this.log('gateway_request_failed', { orderId: placed.orderId, error: String(err) });
      throw new AppError(502, 'gateway_unavailable', 'اتصال به درگاه پرداخت برقرار نشد. لطفاً دوباره تلاش کنید.');
    }
  }

  /** Puts reserved stock back – only the first call for an open order has any effect. */
  release(orderId: number, status: 'failed' | 'expired' | 'cancelled'): boolean {
    return this.db.transaction(() => {
      const r = this.db.prepare("UPDATE orders SET status = ? WHERE id = ? AND status IN ('pending','verifying')").run(status, orderId);
      if (r.changes !== 1) return false;
      this.db.prepare(
        `UPDATE stock SET quantity = quantity + (
           SELECT COALESCE(SUM(quantity),0) FROM order_items oi
           WHERE oi.order_id = ? AND oi.product_id = stock.product_id AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index)
         WHERE EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = ? AND oi.product_id = stock.product_id
           AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index)`,
      ).run(orderId, orderId);
      return true;
    })();
  }

  /* ---------- gateway callback ---------- */
  async settle(authority: string, gatewayStatus: 'OK' | 'NOK'): Promise<SettleOutcome> {
    const order = this.db.prepare('SELECT id, token, status, total FROM orders WHERE authority = ?').get(authority) as OrderRow | undefined;
    if (!order) return { status: 'unknown' };
    if (order.status !== 'pending') return { status: order.status, token: order.token }; // replay / already handled
    if (gatewayStatus !== 'OK') {
      this.release(order.id, 'cancelled');
      return { status: 'cancelled', token: order.token };
    }
    const claim = this.db.prepare("UPDATE orders SET status = 'verifying' WHERE id = ? AND status = 'pending'").run(order.id);
    if (claim.changes !== 1) return { status: this.statusOf(order.id), token: order.token };
    try {
      // Amount comes from our own record, never from the browser.
      const v = await this.gateway.verify({ authority, amountRial: order.total * 10 });
      if (v.ok && v.refId) {
        this.db.prepare("UPDATE orders SET status = 'paid', ref_id = ?, paid_at = ? WHERE id = ? AND status = 'verifying'")
          .run(v.refId, Date.now(), order.id);
        this.log('payment_verified', { orderId: order.id });
        return { status: 'paid', token: order.token };
      }
      this.release(order.id, 'failed');
      this.log('payment_rejected', { orderId: order.id, code: v.code });
      return { status: 'failed', token: order.token };
    } catch (err) {
      this.db.prepare("UPDATE orders SET status = 'pending' WHERE id = ? AND status = 'verifying'").run(order.id);
      this.log('verify_error', { orderId: order.id, error: String(err) });
      return { status: 'pending', token: order.token };
    }
  }

  private statusOf(id: number): OrderStatus {
    return (this.db.prepare('SELECT status FROM orders WHERE id = ?').get(id) as { status: OrderStatus }).status;
  }

  publicOrder(token: string): PublicOrder | null {
    const r = this.db.prepare('SELECT status, total, ref_id FROM orders WHERE token = ?').get(token) as
      { status: OrderStatus; total: number; ref_id: string | null } | undefined;
    if (!r) return null;
    return { status: r.status === 'verifying' ? 'pending' : r.status, total: r.total, refId: r.status === 'paid' ? r.ref_id : null };
  }

  /* ---------- housekeeping ---------- */
  expireStale(now = Date.now()): number {
    const rows = this.db.prepare("SELECT id FROM orders WHERE status = 'pending' AND expires_at < ?").all(now) as { id: number }[];
    return rows.filter((r) => this.release(r.id, 'expired')).length;
  }

  /** After a crash an order can be left in 'verifying'; make it verifiable again. */
  recoverInterrupted() {
    this.db.prepare("UPDATE orders SET status = 'pending' WHERE status = 'verifying'").run();
  }
}

function mergeItems(items: OrderItemInput[]): OrderItemInput[] {
  const map = new Map<string, OrderItemInput>();
  for (const it of items) {
    const k = `${it.productId}:${it.colorIndex}:${it.sizeIndex}`;
    const cur = map.get(k);
    map.set(k, cur ? { ...cur, quantity: cur.quantity + it.quantity } : { ...it });
  }
  const out = [...map.values()];
  if (out.some((i) => i.quantity > 10)) throw new AppError(400, 'quantity_limit', 'حداکثر ۱۰ عدد از هر کالا قابل سفارش است');
  return out;
}
