import { useMemo } from 'react';
import { isNarrow, rand, vars } from '../random';
import type { EventModule } from '../types';
import welcome from './assets/welcome.webp';
import './nowruz.css';

/** The welcome picture fills the screen until the visitor clicks. */
function Opening() {
  return (
    <>
      <img className="welcome" src={welcome} width={736} height={1308} alt="نوروز، بمانید که ایام شمایید" />
      <div className="hint">برای ورود کلیک کنید</div>
    </>
  );
}

/** A heavy rain of blossoms from the top of the page. */
function Effects() {
  const blossoms = useMemo(() => Array.from({ length: isNarrow() ? 85 : 160 }, () => ({
    left: rand(-2, 100), size: rand(16, 46), r0: rand(0, 360), r1: rand(-200, 560), dx: rand(-90, 90), duration: rand(1.9, 3.6), delay: rand(0, 2),
  })), []);
  return (
    <>
      {blossoms.map((b, i) => (
        <i key={i} className="blossom" style={{ ...vars({ '--r0': `${b.r0}deg`, '--r1': `${b.r1}deg`, '--dx': `${b.dx}px` }), left: `${b.left}%`, width: b.size, height: b.size, animationDuration: `${b.duration}s`, animationDelay: `${b.delay}s` }} />
      ))}
    </>
  );
}

const nowruz: EventModule = { id: 'nowruz', enterDelayMs: 0, label: 'نوروز', Opening, Effects };
export default nowruz;
