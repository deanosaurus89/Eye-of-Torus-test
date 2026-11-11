// Angle variants as inspection values (2026.0.56). The construction stores the acute
// angle. Supplement and explement are real characteristics, not a display overlay.
export type AngleVariant = 'acute' | 'supplement' | 'explement';

export function angleVariantOf(ang?: { variant?: AngleVariant; supplement?: boolean } | null): AngleVariant {
  if (ang?.variant === 'acute' || ang?.variant === 'supplement' || ang?.variant === 'explement') return ang.variant;
  return ang?.supplement ? 'supplement' : 'acute';
}

/** Degrees. Acute is the stored angle, supplement is 180−x, explement is 360−x. */
export function angleOfVariant(raw: number, variant: AngleVariant): number {
  if (variant === 'supplement') return 180 - raw;
  if (variant === 'explement') return 360 - raw;
  return raw;
}

export function angleVariantLabel(variant: AngleVariant): string {
  if (variant === 'supplement') return '180−x';
  if (variant === 'explement') return '360−x';
  return 'Acute';
}

/** Nominal and actual of one variant, and the deviation (actual − nominal). */
export function angleVariantResult(actualRaw: number, nominalRaw: number | null, variant: AngleVariant): { actual: number; nominal: number | null; deviation: number | null } {
  const actual = angleOfVariant(actualRaw, variant);
  const nominal = nominalRaw == null ? null : angleOfVariant(nominalRaw, variant);
  return { actual, nominal, deviation: nominal == null ? null : actual - nominal };
}
