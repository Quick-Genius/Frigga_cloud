/** Shimmering placeholder block. Size it with `width`/`height` or a className. */
export default function Skeleton({ width, height = 14, radius, className = '', style }) {
  return (
    <span
      className={`skeleton ${className}`}
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}
