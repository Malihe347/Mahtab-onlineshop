import { z } from 'zod';
import type { Gateway, PaymentRequest, VerifyResult } from './gateway.js';

const requestReply = z.object({
  data: z.union([z.object({ code: z.number(), authority: z.string().min(10) }), z.array(z.unknown())]),
  errors: z.unknown().optional(),
});
const verifyReply = z.object({
  data: z.union([z.object({ code: z.number(), ref_id: z.union([z.number(), z.string()]).optional() }), z.array(z.unknown())]),
  errors: z.unknown().optional(),
});

export class ZarinpalGateway implements Gateway {
  readonly name = 'zarinpal' as const;
  private readonly api: string;
  private readonly startPay: string;

  constructor(private readonly merchantId: string, sandbox: boolean) {
    const host = sandbox ? 'sandbox.zarinpal.com' : 'payment.zarinpal.com';
    this.api = `https://${host}/pg/v4/payment`;
    this.startPay = `https://${host}/pg/StartPay`;
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await fetch(`${this.api}/${path}.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    return res.json();
  }

  async request(req: PaymentRequest) {
    const raw = requestReply.parse(
      await this.post('request', {
        merchant_id: this.merchantId,
        amount: req.amountRial,
        currency: 'IRR',
        description: req.description,
        callback_url: req.callbackUrl,
        metadata: req.mobile ? { mobile: req.mobile } : {},
      }),
    );
    if (Array.isArray(raw.data) || raw.data.code !== 100) throw new Error('zarinpal request rejected');
    return { authority: raw.data.authority, payUrl: `${this.startPay}/${raw.data.authority}` };
  }

  async verify({ authority, amountRial }: { authority: string; amountRial: number }): Promise<VerifyResult> {
    const raw = verifyReply.parse(
      await this.post('verify', { merchant_id: this.merchantId, amount: amountRial, authority }),
    );
    if (Array.isArray(raw.data)) return { ok: false, code: -1, message: 'verification rejected' };
    // 100 = verified now, 101 = already verified earlier (same transaction)
    const ok = (raw.data.code === 100 || raw.data.code === 101) && raw.data.ref_id !== undefined;
    return { ok, code: raw.data.code, refId: raw.data.ref_id === undefined ? undefined : String(raw.data.ref_id) };
  }
}
