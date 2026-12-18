import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export interface DbStatement {
  sql: string;
  params?: unknown[];
}

export interface RunResult {
  changes: number;
  lastInsertRowid?: number;
  rows: unknown[];
}

export interface SqliteTx {
  query<T>(sql: string, params?: unknown[]): T[];
  execute(sql: string, params?: unknown[]): RunResult;
}

export interface SqliteDb {
  kind: 'sqlite';
  prepare(sql: string): Database.Statement;
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<RunResult>;
  transaction<T>(fn: (tx: SqliteTx) => T): Promise<T>;
}

export interface PostgresDb {
  kind: 'postgres';
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<RunResult>;
  transaction(statements: DbStatement[]): Promise<RunResult[]>;
}

export type Db = SqliteDb | PostgresDb;

const catalogSource = path.resolve(process.cwd(), 'server', 'data', 'catalog.json');

const sqliteSchema = `
CREATE TABLE IF NOT EXISTS categories (slug TEXT PRIMARY KEY, title TEXT NOT NULL, sort INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0),
  description TEXT NOT NULL, sizes TEXT NOT NULL, colors TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  product_id INTEGER NOT NULL REFERENCES products(id), color_index INTEGER NOT NULL, size_index INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (product_id, color_index, size_index)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending','verifying','paid','failed','expired','cancelled')),
  total INTEGER NOT NULL, name TEXT NOT NULL, mobile TEXT NOT NULL, postal_code TEXT NOT NULL, address TEXT NOT NULL,
  gateway TEXT NOT NULL, authority TEXT UNIQUE, ref_id TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE TABLE IF NOT EXISTS order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL, color_index INTEGER NOT NULL,
  size_index INTEGER NOT NULL, quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, mobile TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, expires_at);
`;

const postgresSchema = [
  `CREATE TABLE IF NOT EXISTS categories (slug TEXT PRIMARY KEY, title TEXT NOT NULL, sort INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0),
    description TEXT NOT NULL, sizes TEXT NOT NULL, colors TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS stock (
    product_id INTEGER NOT NULL REFERENCES products(id), color_index INTEGER NOT NULL, size_index INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    PRIMARY KEY (product_id, color_index, size_index)
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY, token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL CHECK (status IN ('pending','verifying','paid','failed','expired','cancelled')),
    total INTEGER NOT NULL, name TEXT NOT NULL, mobile TEXT NOT NULL, postal_code TEXT NOT NULL, address TEXT NOT NULL,
    gateway TEXT NOT NULL, authority TEXT UNIQUE, ref_id TEXT,
    created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, paid_at BIGINT
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL, color_index INTEGER NOT NULL,
    size_index INTEGER NOT NULL, quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, name TEXT NOT NULL, mobile TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at BIGINT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at BIGINT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, expires_at)`,
  `CREATE OR REPLACE FUNCTION reserve_stock(p_product_id INTEGER, p_color_index INTEGER, p_size_index INTEGER, p_quantity INTEGER)
   RETURNS INTEGER AS $$
   DECLARE updated INTEGER;
   BEGIN
     UPDATE stock SET quantity = quantity - p_quantity
     WHERE product_id = p_product_id AND color_index = p_color_index AND size_index = p_size_index AND quantity >= p_quantity;
     GET DIAGNOSTICS updated = ROW_COUNT;
     IF updated <> 1 THEN RAISE EXCEPTION 'out_of_stock'; END IF;
     RETURN updated;
   END;
   $$ LANGUAGE plpgsql`,
  `CREATE OR REPLACE FUNCTION release_order(p_order_id INTEGER, p_status TEXT)
   RETURNS BOOLEAN AS $$
   DECLARE updated INTEGER;
   BEGIN
     UPDATE orders SET status = p_status WHERE id = p_order_id AND status IN ('pending','verifying');
     GET DIAGNOSTICS updated = ROW_COUNT;
     IF updated <> 1 THEN RETURN FALSE; END IF;
     UPDATE stock SET quantity = quantity + (
       SELECT COALESCE(SUM(quantity),0) FROM order_items oi
       WHERE oi.order_id = p_order_id AND oi.product_id = stock.product_id
         AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index)
     WHERE EXISTS (
       SELECT 1 FROM order_items oi WHERE oi.order_id = p_order_id
         AND oi.product_id = stock.product_id AND oi.color_index = stock.color_index AND oi.size_index = stock.size_index);
     RETURN TRUE;
   END;
   $$ LANGUAGE plpgsql`,
];

interface SeedProduct {
  id: number; category: string; name: string; price: number; description: string; sizes: string[];
  colors: unknown[]; stock: number[][];
}

interface CatalogData {
  categories: { slug: string; title: string }[];
  products: SeedProduct[];
}

function catalogData(): CatalogData {
  return JSON.parse(fs.readFileSync(catalogSource, 'utf8')) as CatalogData;
}

function seedStatements(data: CatalogData): DbStatement[] {
  const statements: DbStatement[] = [];
  data.categories.forEach((category, index) => statements.push({
    sql: 'INSERT INTO categories VALUES (?,?,?)',
    params: [category.slug, category.title, index],
  }));
  for (const product of data.products) {
    statements.push({
      sql: 'INSERT INTO products VALUES (?,?,?,?,?,?,?)',
      params: [product.id, product.category, product.name, product.price, product.description, JSON.stringify(product.sizes), JSON.stringify(product.colors)],
    });
    product.stock.forEach((row, colorIndex) => row.forEach((quantity, sizeIndex) => statements.push({
      sql: 'INSERT INTO stock VALUES (?,?,?,?)',
      params: [product.id, colorIndex, sizeIndex, quantity],
    })));
  }
  return statements;
}

function seedSqlite(db: Database.Database) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number };
  if (n > 0) return;
  const statements = seedStatements(catalogData());
  db.transaction(() => {
    for (const statement of statements) db.prepare(statement.sql).run(...(statement.params ?? []));
  })();
}

class SqliteDatabase implements SqliteDb {
  readonly kind = 'sqlite' as const;
  constructor(private readonly db: Database.Database) {}

  prepare(sql: string): Database.Statement {
    return this.db.prepare(sql);
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }

  async execute(sql: string, params: unknown[] = []): Promise<RunResult> {
    const result = this.db.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid), rows: [] };
  }

  async transaction<T>(fn: (tx: SqliteTx) => T): Promise<T> {
    const tx: SqliteTx = {
      query: <R>(sql: string, params: unknown[] = []) => this.db.prepare(sql).all(...params) as R[],
      execute: (sql: string, params: unknown[] = []) => {
        const result = this.db.prepare(sql).run(...params);
        return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid), rows: [] };
      },
    };
    return this.db.transaction(() => fn(tx))();
  }
}

function postgresSql(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

class NeonDatabase implements PostgresDb {
  readonly kind = 'postgres' as const;
  private readonly sql: NeonQueryFunction<false, true>;

  constructor(connectionString: string) {
    this.sql = neon(connectionString, { fullResults: true });
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.sql.query(postgresSql(sql), params) as { rows: T[] };
    return result.rows;
  }

  async execute(sql: string, params: unknown[] = []): Promise<RunResult> {
    const result = await this.sql.query(postgresSql(sql), params) as { rows: unknown[]; rowCount: number };
    const rows = result.rows;
    return {
      changes: result.rowCount,
      lastInsertRowid: typeof rows[0] === 'object' && rows[0] !== null && 'id' in rows[0] ? Number((rows[0] as { id: unknown }).id) : undefined,
      rows,
    };
  }

  async transaction(statements: DbStatement[]): Promise<RunResult[]> {
    const queries = statements.map((statement) => this.sql.query(postgresSql(statement.sql), statement.params ?? []));
    const results = await this.sql.transaction(queries) as { rows: unknown[]; rowCount: number }[];
    return results.map((result) => ({
      changes: result.rowCount,
      lastInsertRowid: typeof result.rows[0] === 'object' && result.rows[0] !== null && 'id' in result.rows[0]
        ? Number((result.rows[0] as { id: unknown }).id)
        : undefined,
      rows: result.rows,
    }));
  }
}

export function openDb(file: string): SqliteDb {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const database = new Database(file);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  database.exec(sqliteSchema);
  seedSqlite(database);
  return new SqliteDatabase(database);
}

export async function openDatabase(file: string, databaseUrl?: string): Promise<Db> {
  if (!databaseUrl) return openDb(file);
  const db = new NeonDatabase(databaseUrl);
  for (const statement of postgresSchema) await db.execute(statement);
  const count = await db.query<{ n: string | number }>('SELECT COUNT(*) AS n FROM products');
  if (Number(count[0]?.n ?? 0) === 0) await db.transaction(seedStatements(catalogData()));
  return db;
}
