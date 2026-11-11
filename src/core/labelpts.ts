// Whether a 3D label shows a point count (2026.0.59).
// Measured features keep it. A construction fitted from several points keeps it.
// Every other constructed or derived feature (angle, distance, axis, intersection, …) does not,
// and a count of zero is never shown.

const POINT_FIT_KEYS = new Set(['pl-fit', 'ln-fit', 'ci-fit', 'sp-fit', 'bc-pattern']);

export function annotationPointCount(f: {
  type?: string;
  method?: string;
  pointCount?: number;
  derived?: unknown;
  cons?: { key?: string } | null;
  anchor?: { pts?: unknown[] } | null;
  measured?: { n?: number } | null;
  soll?: { fit?: { n?: number } } | null;
}): number | null {
  if (f.derived) return null;
  if (f.type === 'Abstand' || f.type === 'Winkel') return null;
  if (f.cons) {
    if (!f.cons.key || !POINT_FIT_KEYS.has(f.cons.key)) return null;
    const n = f.measured?.n ?? f.soll?.fit?.n ?? 0;
    return n > 0 ? n : null;
  }
  if (f.method === 'Konstruiert' || f.method === 'Abgeleitet') return null;
  if (f.method === 'Anker') {
    const n = f.anchor?.pts?.length ?? 0;
    return n > 0 ? n : null;
  }
  const n = f.pointCount ?? 0;
  return n > 0 ? n : null;
}
