import { z } from 'zod';

const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
const arabicDigits = '٠١٢٣٤٥٦٧٨٩';

/** Converts Persian/Arabic-Indic digits to ASCII so form input can be validated uniformly. */
export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (d) => {
    const i = persianDigits.indexOf(d);
    return String(i >= 0 ? i : arabicDigits.indexOf(d));
  });
}

const digits = (re: RegExp, message: string) =>
  z.preprocess((v) => (typeof v === 'string' ? normalizeDigits(v.trim()) : v), z.string().regex(re, message));

export const customerSchema = z.object({
  name: z.string().trim().min(3, 'نام و نام خانوادگی را کامل وارد کنید').max(80),
  mobile: digits(/^09\d{9}$/, 'شماره موبایل معتبر نیست'),
  postalCode: digits(/^\d{10}$/, 'کد پستی باید ۱۰ رقم باشد'),
  address: z.string().trim().min(10, 'آدرس را کامل‌تر وارد کنید').max(300),
});

export const orderItemSchema = z.object({
  productId: z.number().int().positive(),
  colorIndex: z.number().int().min(0).max(20),
  sizeIndex: z.number().int().min(0).max(20),
  quantity: z.number().int().min(1).max(10),
});

export const createOrderSchema = z.object({
  items: z.array(orderItemSchema).min(1).max(30),
  customer: customerSchema,
});

export type Customer = z.infer<typeof customerSchema>;
export type OrderItemInput = z.infer<typeof orderItemSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
