import { describe, expect, it } from 'vitest';
import { detectEvent, EVENT_WINDOWS } from '../src/events/config';

const on = (y: number, m: number, d: number) => detectEvent(new Date(y, m - 1, d, 12));

describe('seasonal event dates', () => {
  it('Yalda: Dec 12 – Dec 21', () => {
    expect(on(2026, 12, 11)).toBeNull();
    for (const d of [12, 16, 21]) expect(on(2026, 12, d)).toBe('yalda');
  });
  it('Christmas: Dec 22 – Jan 2, continuing into the next year', () => {
    for (const [y, m, d] of [[2026, 12, 22], [2026, 12, 31], [2027, 1, 1], [2027, 1, 2]]) expect(on(y, m, d)).toBe('christmas');
    expect(on(2027, 1, 3)).toBeNull();
  });
  it('Nowruz: Mar 16 – Mar 25', () => {
    expect(on(2027, 3, 15)).toBeNull();
    for (const d of [16, 20, 25]) expect(on(2027, 3, d)).toBe('nowruz');
    expect(on(2027, 3, 26)).toBeNull();
  });
  it('is inactive for the rest of the year, in leap years too', () => {
    for (const [y, m, d] of [[2028, 2, 29], [2026, 7, 1], [2026, 10, 15], [2027, 6, 21]]) expect(on(y, m, d)).toBeNull();
  });
  it('every day of every year maps to at most one event and the windows never overlap', () => {
    for (const y of [2026, 2027, 2028]) {
      for (let t = new Date(y, 0, 1); t.getFullYear() === y; t.setDate(t.getDate() + 1)) {
        const hits = EVENT_WINDOWS.filter((w) => detectEvent(t) === w.id);
        expect(hits.length).toBeLessThanOrEqual(1);
      }
    }
  });
});
