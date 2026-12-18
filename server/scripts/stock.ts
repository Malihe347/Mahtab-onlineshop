/* Usage:  npm run stock -- list
           npm run stock -- set <productId> <colorIndex> <sizeIndex> <quantity> */
import { loadConfig } from '../config.js';
import { openDb } from '../db.js';

const db = openDb(loadConfig().dbPath);
const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'list') {
  console.table(db.prepare(`SELECT p.id, p.name, s.color_index AS color, s.size_index AS size, s.quantity
    FROM stock s JOIN products p ON p.id = s.product_id ORDER BY p.id, s.color_index, s.size_index`).all());
} else if (cmd === 'set' && a.length === 4 && a.every((x) => /^\d+$/.test(x))) {
  const r = db.prepare('UPDATE stock SET quantity = ? WHERE product_id = ? AND color_index = ? AND size_index = ?').run(+a[3], +a[0], +a[1], +a[2]);
  console.log(r.changes ? 'updated' : 'no such product/color/size');
} else {
  console.log('usage: npm run stock -- list | set <productId> <colorIndex> <sizeIndex> <quantity>');
}
