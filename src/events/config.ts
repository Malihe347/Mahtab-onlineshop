/**
 * Seasonal event calendar.
 * Dates are month/day in the visitor's local time. A range whose end is earlier than its start
 * (Christmas: Dec 22 → Jan 2) continues into the next calendar year.
 */
export type EventId = 'yalda' | 'christmas' | 'nowruz';

export interface EventWindow {
  id: EventId;
  from: readonly [month: number, day: number];
  to: readonly [month: number, day: number];
}

export const EVENT_WINDOWS: readonly EventWindow[] = [
  { id: 'yalda', from: [12, 12], to: [12, 21] },
  { id: 'christmas', from: [12, 22], to: [1, 2] },
  { id: 'nowruz', from: [3, 16], to: [3, 25] },
];

const dayKey = (month: number, day: number) => month * 100 + day;

export function isInWindow(w: EventWindow, date: Date): boolean {
  const today = dayKey(date.getMonth() + 1, date.getDate());
  const start = dayKey(...w.from);
  const end = dayKey(...w.to);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

export function detectEvent(date: Date = new Date()): EventId | null {
  return EVENT_WINDOWS.find((w) => isInWindow(w, date))?.id ?? null;
}
