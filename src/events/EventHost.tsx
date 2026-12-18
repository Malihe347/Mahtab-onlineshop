import { useCallback, useEffect, useState } from 'react';
import { detectEvent, type EventId } from './config';
import { EVENT_LOADERS, type EventModule } from './types';
import './events.css';

/** How long the seasonal effects run after the visitor enters the shop. */
const EFFECTS_MS = 5000;
const STOP_EVENTS = ['click', 'scroll', 'wheel', 'touchmove'] as const;
type Phase = 'idle' | 'opening' | 'entering' | 'effects' | 'leaving';

function activeEvent(): EventId | null {
  if (import.meta.env.DEV) {
    const forced = new URLSearchParams(window.location.search).get('event');
    if (forced && forced in EVENT_LOADERS) return forced as EventId; // development helper, stripped from production builds
  }
  return detectEvent();
}

function setTheme(id: EventId | null, previous?: EventId) {
  const body = document.body.classList;
  body.add('tt');
  if (previous) body.remove(previous);
  if (id) body.add(id);
  window.setTimeout(() => body.remove('tt'), 1200);
}

export default function EventHost() {
  const [mod, setMod] = useState<EventModule | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [overlay, setOverlay] = useState(false);

  useEffect(() => {
    const id = activeEvent();
    if (!id || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let alive = true;
    EVENT_LOADERS[id]().then((m) => {
      if (!alive) return;
      setMod(m.default);
      setOverlay(true);
      setPhase('opening');
    });
    return () => { alive = false; };
  }, []);

  const enter = useCallback(() => setPhase((p) => (p === 'opening' ? 'entering' : p)), []);

  useEffect(() => {
    if (phase !== 'entering' || !mod) return;
    const t = window.setTimeout(() => { setTheme(mod.id); setPhase('effects'); }, mod.enterDelayMs);
    return () => window.clearTimeout(t);
  }, [phase, mod]);

  useEffect(() => {
    if (phase !== 'effects') return;
    const t = window.setTimeout(() => setOverlay(false), 450);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'effects') return;
    const stop = () => setPhase('leaving');
    const end = window.setTimeout(stop, EFFECTS_MS);
    // listeners start slightly late so the click that opened the shop does not end the effects at once
    const arm = window.setTimeout(() => STOP_EVENTS.forEach((e) => window.addEventListener(e, stop, { passive: true })), 500);
    return () => { window.clearTimeout(end); window.clearTimeout(arm); STOP_EVENTS.forEach((e) => window.removeEventListener(e, stop)); };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'leaving' || !mod) return;
    const t = window.setTimeout(() => { setTheme(null, mod.id); setPhase('idle'); }, 400);
    return () => window.clearTimeout(t);
  }, [phase, mod]);

  if (!mod || phase === 'idle') return null;
  const { Opening, Effects } = mod;
  return (
    <>
      {overlay && (
        <div
          className={`evo on x-${mod.id}${phase !== 'opening' ? ' open' : ''}${phase === 'effects' ? ' out' : ''}`}
          role="dialog" aria-modal="true" aria-label={mod.label} tabIndex={0}
          ref={(el) => { if (el && phase === 'opening') el.focus(); }}
          onClick={enter}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } }}
        >
          <Opening />
        </div>
      )}
      {(phase === 'effects' || phase === 'leaving') && (
        <div className={`evfx${phase === 'leaving' ? ' off' : ''}`} aria-hidden="true"><Effects /></div>
      )}
    </>
  );
}
