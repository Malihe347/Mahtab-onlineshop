import type { CatalogProduct } from '../../shared/types';

/** Product photo for a given colour; falls back to a neutral tile while a photo is not available. */
export function Pic({ product, colorIndex, label, priority = false }: { product: CatalogProduct; colorIndex: number; label: string; priority?: boolean }) {
  const color = product.colors[colorIndex];
  const img = color?.image;
  if (!img) {
    return <div className="ph" style={{ background: `linear-gradient(160deg, ${color?.hex ?? '#e9dfd3'}, #ffffffaa)` }}><span>{label}</span></div>;
  }
  return (
    <img
      src={img.src}
      srcSet={`${img.small} 360w, ${img.src} 640w`}
      sizes="(max-width: 600px) 50vw, 260px"
      width={img.width}
      height={img.height}
      alt={`${product.name} - ${color.name}`}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}
