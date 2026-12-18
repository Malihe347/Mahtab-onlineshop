import type { ComponentType } from 'react';
import type { EventId } from './config';

/** What every seasonal event provides. The host owns timing, click/scroll handling and the theme. */
export interface EventModule {
  id: EventId;
  /** how long the opening screen plays its "open" animation after the visitor clicks */
  enterDelayMs: number;
  /** accessible name of the welcome screen */
  label: string;
  Opening: ComponentType;
  Effects: ComponentType;
}

export const EVENT_LOADERS: Record<EventId, () => Promise<{ default: EventModule }>> = {
  yalda: () => import('./yalda'),
  christmas: () => import('./christmas'),
  nowruz: () => import('./nowruz'),
};
