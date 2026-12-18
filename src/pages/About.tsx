import { useSeo } from '../lib/useSeo';

export default function About() {
  useSeo({ title: 'درباره ما | مَهتاب', description: 'مَهتاب، برندی ایرانی برای زنانی که ساده‌پوشی و کیفیت را دوست دارند.', path: '/about' });
  return (
    <section className="sec">
      <h1>درباره ما</h1>
      <p className="sub">برندی ایرانی برای زنانی که ساده‌پوشی را دوست دارند.</p>
    </section>
  );
}
