/* Prints the effective payment configuration so it can be compared with the Zarinpal panel. */
import { loadConfig } from '../config.js';

try {
  const c = loadConfig();
  console.log(`gateway:      ${c.gateway}${c.gateway === 'zarinpal' ? (c.sandbox ? ' (SANDBOX)' : ' (LIVE)') : ''}`);
  console.log(`callback URL: ${c.baseUrl}/api/payment/callback`);
  console.log(`site domain:  ${new URL(c.baseUrl).host}   <- must match the domain registered in the gateway panel`);
  console.log(`order expiry: ${c.orderTtlMs / 60000} minutes`);
  console.log(c.env === 'production' && c.baseUrl.startsWith('https://') ? 'OK: production settings look valid' : 'note: not a production configuration');
} catch (e) {
  console.error('CONFIG ERROR:', e instanceof Error ? e.message : e);
  process.exit(1);
}
