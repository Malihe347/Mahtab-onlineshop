import type { CSSProperties } from 'react';

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const isNarrow = () => window.innerWidth < 760;
/** Lets inline styles carry CSS custom properties without losing type checking. */
export const vars = (v: Record<string, string | number>) => v as unknown as CSSProperties;
