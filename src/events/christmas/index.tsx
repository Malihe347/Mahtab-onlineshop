import { useMemo } from 'react';
import { isNarrow, rand, vars } from '../random';
import type { EventModule } from '../types';
import cane from './assets/candy-cane.webp';
import santa from './assets/santa.webp';
import './christmas.css';

/** Proportions of the Santa artwork: width/height, and where the rope sits horizontally (0–1). */
const SANTA = { ar: 0.771, rx: 0.5283, width: 478, height: 620 };

function Santa({ height, left }: { height: string; left: string }) {
  return (
    <img className="santa" src={santa} alt="" width={SANTA.width} height={SANTA.height}
      style={{ height, width: `calc(${height} * ${SANTA.ar})`, left, marginLeft: `calc(${height} * ${SANTA.ar} * -${SANTA.rx})`, transformOrigin: `${(SANTA.rx * 100).toFixed(1)}% 0` }} />
  );
}

/** Santa hanging from the top of the screen – stays until the visitor clicks. */
function Opening() {
  return (
    <>
      <img className="cn l" src={cane} width={241} height={520} alt="" />
      <img className="cn r" src={cane} width={241} height={520} alt="" />
      <Santa height="min(62vh, 520px)" left="50%" />
      <div className="gx xg">
        <h2>کریسمس مبارک</h2>
        <p>برای ورود به فروشگاه کلیک کنید</p>
      </div>
    </>
  );
}

function Effects() {
  const canes = useMemo(() => Array.from({ length: 9 }, (_, i) => ({
    left: (i * 11 + rand(0, 6)) % 94, height: rand(60, 130), r0: rand(-40, 40), r1: rand(-360, 360), dx: rand(-60, 60), duration: rand(2.8, 4.4), delay: rand(0, 0.9),
  })), []);
  const flakes = useMemo(() => Array.from({ length: 34 }, () => ({
    left: rand(0, 100), size: rand(2, 7), dx: rand(-40, 40), duration: rand(3, 5), delay: rand(0, 0.9),
  })), []);
  return (
    <>
      <Santa height="min(44vh, 360px)" left={isNarrow() ? '76%' : '82%'} />
      {canes.map((c, i) => <img key={i} className="cf" src={cane} alt="" style={{ ...vars({ '--r0': `${c.r0}deg`, '--r1': `${c.r1}deg`, '--dx': `${c.dx}px` }), left: `${c.left}%`, height: c.height, animationDuration: `${c.duration}s`, animationDelay: `${c.delay}s` }} />)}
      {flakes.map((f, i) => <i key={i} className="flake" style={{ ...vars({ '--dx': `${f.dx}px` }), left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` }} />)}
    </>
  );
}

const christmas: EventModule = { id: 'christmas', enterDelayMs: 750, label: 'کریسمس مبارک', Opening, Effects };
export default christmas;
