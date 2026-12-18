import crypto from 'node:crypto';
import { createOrderSchema, type OrderItemInput } from '../shared/validation.js';
import type { Catalog, CatalogProduct, OrderStatus, PublicOrder } from '../shared/types.js';
import type { Db, DbStatement, SqliteTx } from './db.js';
import { AppError } from './errors.js';
import type { Gateway } from './payments/gateway.js';

const MAX_ORDER_TOMAN = 200_000_000;
const AVAILABLE_CAP = 5;

interface OrderRow {
  id: number; token: string; status: OrderStatus; total: number; authority: string | null; ref_id: string | null; mobile: string;
}
export type SettleOutcome = { status: OrderStatus | 'unknown'; token?: string };
interface OrderLine { it: OrderItemInput; price: number; name: string }

export class OrderService {
  constructor(
    private readonly db: Db,
    private readonly gateway: Gateway,
    private readonly opts: { baseUrl: string; ttlMs: number; log?: (event: string, data: object) => void },
  ) {}

  private log(event: string, data: object) { this.opts.log?.(event, data); }

  /* ---------- catalog (read model) ---------- */
  async catalog(): Promise<Catalog> {
    const cats = await this.db.query<Catalog['categories'][number]>('SELECT slug, title FROM categories ORDER BY sort');
    const rows = await this.db.query<{
      id: number; category: string; name: string; price: number; description: string; sizes: string; colors: string;
    }>('SELECT * FROM products ORDER BY id');
    const stock = await this.db.query<{
      product_id: number; color_index: number; size_index: number; quantity: number;
    }>('SELECT product_id, color_index, size_index, quantity FROM stock');
    const byProduct = new Map<number, number[][]>();
    for (const s of stock) {
      const grid = byProduct.get(s.product_id) ?? [];
      (grid[s.color_index] ??= [])[s.size_index] = Math.min(s.quantity, AVAILABLE_CAP);
      byProduct.set(s.product_id, grid);
    }
    const soldRows = await this.db.query<{ id: number; n: number }>(
      "SELECT oi.product_id AS id, SUM(oi.quantity) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status = 'paid' GROUP BY oi.product_id",
    );
    const sold = new Map(soldRows.map((r) => [r.id, Number(r.n)]));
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
    const lines: OrderLine[] = [];
    let total = 0;

    for (const it of items) {
      const product = (await this.db.query<{ price: number; name: string; sizes: string; colors: string }>(
        'SELECT price, name, sizes, colors FROM products WHERE id = ?',
        [it.productId],
      ))[0];
      if (!product || it.colorIndex >= JSON.parse(product.colors).length || it.sizeIndex >= JSON.parse(product.sizes).length) {
        throw new AppError(400, 'invalid_item', 'کالای انتخاب‌شده معتبر نیست');
      }
      total += product.price * it.quantity;
      lines.push({ it, price: product.price, name: product.name });
    }
    if (total > MAX_ORDER_TOMAN) throw new AppError(400, 'order_too_large', 'مبلغ سفارش بیش از سقف مجاز است');

    let placed: { orderId: number; total: number };
    if (this.db.kind === 'sqlite') {
      placed = await this.db.transaction((tx) => createSqliteOrder(tx, lines, data, token, now, total, this.opts.ttlMs, this.gateway.name));
    } else {
      placed = await createPostgresOrder(this.db, lines, data, token, now, total, this.opts.ttlMs, this.gateway.name);
    }

    try {
      const pay = await this.gateway.request({
        amountRial: placed.total * 10,
        description: `سفارش شماره ${placed.orderId}`,
        callbackUrl: `${this.opts.baseUrl}/api/payment/callback`,
        mobile: data.customer.mobile,
      });
      await this.db.execute('UPDATE orders SET authority = ? WHERE id = ?', [pay.authority, placed.orderId]);
      this.log('order_created', { orderId: placed.orderId, total: placed.total });
      return { token, paymentUrl: pay.payUrl };
    } catch (err) {
      await this.release(placed.orderId, 'failed');
      this.log('gateway_request_failed', { orderId: placed.orderId, error: String(err) });
      throw new AppError(502, 'gateway_unavailable', 'اتصال به درگاه پرداخت برقرار نشد. لطفاً دوباره تلاش کنید.');
    }
  }

  /** Puts reserved stock back – only the first call for an open order has any effect. */
  async release(orderId: number, status: 'failed' | 'expired' | 'cancelled'): Promise<boolean> {
    if (this.db.kind === 'sqlite') {
      return await this.db.transaction((tx) => releaseSqliteOrder(tx, orderId, status));
    }
    const result = await this.db.execute('SELECT release_order(?, ?) AS released', [orderId, status]);
    return Boolean((result.rows[0] as { released?: boolean } | undefined)?.released);
  }

  /* ---------- gateway callback ---------- */
  async settle(authority: string, gatewayStatus: 'OK' | 'NOK'): Promise<SettleOutcome> {
    const order = (await this.db.query<OrderRow>(
      'SELECT id, token, status, total FROM orders WHERE authority = ?',
      [authority],
    ))[0];
    if (!order) return { status: 'unknown' };
    if (order.status !== 'pending') return { status: order.status, token: order.token };
    if (gatewayStatus !== 'OK') {
      await this.release(order.id, 'cancelled');
      return { status: 'cancelled', token: order.token };
    }
    const claim = await this.db.execute(
      "UPDATE orders SET status = 'verifying' WHERE id = ? AND status = 'pending'",
      [order.id],
    );
    if (claim.changes !== 1) return { status: await this.statusOf(order.id), token: order.token };
    try {
      const v = await this.gateway.verify({ authority, amountRial: order.total * 10 });
      if (v.ok && v.refId) {
        await this.db.execute(
          "UPDATE orders SET status = 'paid', ref_id = ?, paid_at = ? WHERE id = ? AND status = 'verifying'",
          [v.refId, Date.now(), order.id],
        );
        this.log('payment_verified', { orderId: order.id });
        return { status: 'paid', token: order.token };
      }
      await this.release(order.id, 'failed');
      this.log('payment_rejected', { orderId: order.id, code: v.code });
      return { status: 'failed', token: order.token };
    } catch (err) {
      await this.db.execute("UPDATE orders SET status = 'pending' WHERE id = ? AND status = 'verifying'", [order.id]);
      this.log('verify_error', { orderId: order.id, error: String(err) });
      return { status: 'pending', token: order.token };
    }
  }

  private async statusOf(id: number): Promise<OrderStatus> {
    return (await this.db.query<{ status: OrderStatus }>('SELECT status FROM orders WHERE id = ?', [id]))[0].status;
  }

  async publicOrder(token: string): Promise<PublicOrder | null> {
    const r = (await this.db.query<{ status: OrderStatus; total: number; ref_id: string | null }>(
      'SELECT status, total, ref_id FROM orders WHERE token = ?',
      [token],
    ))[0];
    if (!r) return null;
    return { status: r.status === 'verifying' ? 'pending' : r.status, total: r.total, refId: r.status === 'paid' ? r.ref_id : null };
  }

  /* ---------- housekeeping ---------- */
  async expireStale(now = Date.now()): Promise<number> {
    const rows = await this.db.query<{ id: number }>(
      "SELECT id FROM orders WHERE status = 'pending' AND expires_at < ?",
      [now],
    );
    let released = 0;
    for (const row of rows) if (await this.release(row.id, 'expired')) released++;
    return released;
  }

  /** After a crash an order can be left in 'verifying'; make it verifiable again. */
  async recoverInterrupted(): Promise<void> {
    await this.db.execute("UPDATE orders SET status = 'pending' WHERE status = 'verifying'");
  }
}

function createSqliteOrder(
  tx: SqliteTx,
  lines: OrderLine[],
  data: ReturnType<typeof createOrderSchema.parse>,
  token: string,
  now: number,
  total: number,
  ttlMs: number,
  gatewayName: string,
): { orderId: number; total: number } {
  for (const line of lines) {
    const result = tx.execute(
      'UPDATE stock SET quantity = quantity - ? WHERE product_id = ? AND color_index = ? AND size_index = ? AND quantity >= ?',
      [line.it.quantity, line.it.productId, line.it.colorIndex, line.it.sizeIndex, line.it.quantity],
    );
    if (result.changes !== 1) {
      const left = (tx.query<{ quantity: number }>(
        'SELECT quantity FROM stock WHERE product_id = ? AND color_index = ? AND size_index = ?',
        [line.it.productId, line.it.colorIndex, line.it.sizeIndex],
      ))[0]?.quantity ?? 0;
      throw new AppError(409, 'out_of_stock', `موجودی «${line.name}» کافی نیست`, { ...line.it, available: Math.min(left, AVAILABLE_CAP) });
    }
  }
  const order = tx.execute(
    `INSERT INTO orders (token,status,total,name,mobile,postal_code,address,gateway,created_at,expires_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [token, 'pending', total, data.customer.name, data.customer.mobile, data.customer.postalCode,
      data.customer.address, gatewayName, now, now + ttlMs],
  );
  const orderId = Number(order.lastInsertRowid);
  for (const line of lines) {
    tx.execute('INSERT INTO order_items VALUES (?,?,?,?,?,?)', [
      orderId, line.it.productId, line.it.colorIndex, line.it.sizeIndex, line.it.quantity, line.price,
    ]);
  }
  return { orderId, total };
}

async function createPostgresOrder(
  db: Extract<Db, { kind: 'postgres' }>,
  lines: OrderLine[],
  data: ReturnType<typeof createOrderSchema.parse>,
  token: string,
  now: number,
  total: number,
  ttlMs: number,
  gatewayName: string,
): Promise<{ orderId: number; total: number }> {
  const statements: DbStatement[] = lines.map((line) => ({
    sql: 'SELECT reserve_stock(?,?,?,?)',
    params: [line.it.productId, line.it.colorIndex, line.it.sizeIndex, line.it.quantity],
  }));
  statements.push({
    sql: `INSERT INTO orders (token,status,total,name,mobile,postal_code,address,gateway,created_at,expires_at)
          VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    params: [token, 'pending', total, data.customer.name, data.customer.mobile, data.customer.postalCode,
      data.customer.address, gatewayName, now, now + ttlMs],
  });
  const orderStatementIndex = statements.length - 1;
  for (const line of lines) {
    statements.push({
      sql: `INSERT INTO order_items
            VALUES (currval(pg_get_serial_sequence('orders','id')),?,?,?,?,?)`,
      params: [line.it.productId, line.it.colorIndex, line.it.sizeIndex, line.it.quantity, line.price],
    });
  }
  try {
    const results = await db.transaction(statements);
    return { orderId: Number(results[orderStatementIndex]?.lastInsertRowid), total };
  } catch (error) {
    if (isOutOfStock(error)) {
      for (const line of lines) {
        const quantity = (await db.query<{ quantity: number }>(
          'SELECT quantity FROM stock WHERE product_id = ? AND color_index = ? AND size_index = ?',
          [line.it.productId, line.it.colorIndex, line.it.sizeIndex],
        ))[0]?.quantity ?? 0;
        if (quantity < line.it.quantity) {
          throw new AppError(409, 'out_of_stock', `موجودی «${line.name}» کافی نیست`, {
            ...line.it,
            available: Math.min(quantity, AVAILABLE_CAP),
          });
        }
      }
      throw error;
    }
    throw error;
  }
}

function releaseSqliteOrder(tx: SqliteTx, orderId: number, status: 'failed' | 'expired' | 'cancelled'): boolean {
  const result = tx.execute(
    "UPDATE orders SET status = ? WHERE id = ? AND status IN ('pending','verifying')",
    [status, orderId],
  );
  if (result.changes !== 1) return false;
  tx.execute(
    `UPDATE stock SET quantity = quantity + (
       SELECT COALESCE(SUM(quantity),0) FROM order_items oi
       WHERE oi.order_id = ? AND oi.product_id = stock.product_id AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index)
     WHERE EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = ? AND oi.product_id = stock.product_id
       AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index)`,
    [orderId, orderId],
  );
  return true;
}

function isOutOfStock(error: unknown): boolean {
  return error instanceof Error && error.message.includes('out_of_stock');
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
