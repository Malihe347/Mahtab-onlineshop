import { useMemo } from 'react';
import { rand } from '../random';
import type { EventModule } from '../types';
import pomegranate from './assets/pomegranate.webp';
import strip from './assets/seeds-strip.webp';
import seed0 from './assets/seed-0.webp';
import seed1 from './assets/seed-1.webp';
import seed2 from './assets/seed-2.webp';
import seed3 from './assets/seed-3.webp';
import seed4 from './assets/seed-4.webp';
import seed5 from './assets/seed-5.webp';
import seed6 from './assets/seed-6.webp';
import seed7 from './assets/seed-7.webp';
import './yalda.css';

const SEEDS = [seed0, seed1, seed2, seed3, seed4, seed5, seed6, seed7];
const FACES = ['rotateY(0)', 'rotateY(90deg)', 'rotateY(180deg)', 'rotateY(-90deg)', 'rotateX(90deg)', 'rotateX(-90deg)'];

/** Gift box and pomegranates – stays until the visitor clicks. */
function Opening() {
  return (
    <>
      <img className="pm l" src={pomegranate} width={460} height={389} alt="" />
      <img className="pm r" src={pomegranate} width={460} height={389} alt="" />
      <div className="gx">
        <button className="box" tabIndex={-1} aria-label="باز کردن هدیه">
          <span className="g3">{FACES.map((f) => <i key={f} style={{ transform: `${f} translateZ(60px)` }} />)}</span>
        </button>
        <h2>هدیه شب یلدا</h2>
        <p>برای باز کردن هدیه کلیک کنید</p>
      </div>
    </>
  );
}

/** Pomegranate seeds pouring from the top of the screen, with single seeds among them. */
function Effects() {
  const strips = useMemo(() => [-3, 18, 40, 62, 83].map((x, i) => ({
    x, w: [24, 18, 26, 20, 25][i], duration: 3.2 + i * 0.3, delay: i * 0.12,
  })), []);
  const seeds = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    src: SEEDS[i % SEEDS.length], left: (i * 4.4 + rand(0, 3)) % 97, width: rand(20, 48), delay: rand(0, 0.9), duration: rand(2.2, 4.1),
  })), []);
  return (
    <>
      {strips.map((s) => <img key={s.x} className="fs" src={strip} width={291} height={900} alt="" style={{ left: `${s.x}%`, width: `${s.w}vw`, animationDuration: `${s.duration}s`, animationDelay: `${s.delay}s` }} />)}
      {seeds.map((s, i) => <img key={i} className="sd" src={s.src} alt="" style={{ left: `${s.left}%`, width: s.width, animationDelay: `${s.delay}s`, animationDuration: `${s.duration}s` }} />)}
    </>
  );
}

const yalda: EventModule = { id: 'yalda', enterDelayMs: 750, label: 'هدیه شب یلدا', Opening, Effects };
export default yalda;
