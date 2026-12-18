import type { Catalog, PublicOrder } from '../../shared/types';
import type { CreateOrderInput } from '../../shared/validation';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'error', body.message ?? 'خطایی رخ داد. دوباره تلاش کنید.', body.details);
  return body as T;
}

export const fetchCatalog = () => call<Catalog>('/api/catalog');
export const getOrder = (token: string) => call<PublicOrder>(`/api/orders/${encodeURIComponent(token)}`);
export const createOrder = (data: CreateOrderInput) =>
  call<{ token: string; paymentUrl: string }>('/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
