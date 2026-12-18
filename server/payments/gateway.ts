export interface PaymentRequest {
  amountRial: number;
  description: string;
  callbackUrl: string;
  mobile?: string;
}

export interface VerifyResult {
  ok: boolean;
  refId?: string;
  code: number;
  message?: string;
}

/** Anything that can start a payment and later confirm it server-to-server. */
export interface Gateway {
  readonly name: 'zarinpal' | 'mock';
  request(req: PaymentRequest): Promise<{ authority: string; payUrl: string }>;
  verify(args: { authority: string; amountRial: number }): Promise<VerifyResult>;
}
