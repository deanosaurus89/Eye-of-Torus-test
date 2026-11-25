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

/** Degrees drawn on the arc. Flip on 360−x is 360−(180−x); the stored 360−x control stays 360−x. */
export function displayedAngle(raw: number, variant: AngleVariant, flip = false): number {
  if (variant === 'explement' && flip) return 180 + raw;
  return angleOfVariant(raw, variant);
}

export function angleVariantLabel(variant: AngleVariant): string {
  if (variant === 'supplement') return '180−x';
  if (variant === 'explement') return '360−x';
  return 'Acute';
}

export type AngleControlKind = 'Winkelwert' | 'Winkel 180' | 'Winkel 360' | 'Winkel 360s';

/** The one check feature that stores the wedge on screen. Flip on 360−x is 360−(180−x). */
export function angleControlOf(variant: AngleVariant, flip = false): AngleControlKind {
  if (variant === 'supplement') return 'Winkel 180';
  if (variant === 'explement') return flip ? 'Winkel 360s' : 'Winkel 360';
  return 'Winkelwert';
}

/** The wedge a ticked angle control draws. Null for every other control. */
export function angleVariantOfControl(kind: string): AngleVariant | null {
  if (kind === 'Winkelwert') return 'acute';
  if (kind === 'Winkel 180') return 'supplement';
  if (kind === 'Winkel 360' || kind === 'Winkel 360s') return 'explement';
  return null;
}

/** True when the ticked control is 360−(180−x), the reflex of the supplement. */
export function angleReflexOfControl(kind: string): boolean {
  return kind === 'Winkel 360s';
}

/** Nominal and actual of one variant, and the deviation (actual − nominal). */
export function angleVariantResult(actualRaw: number, nominalRaw: number | null, variant: AngleVariant): { actual: number; nominal: number | null; deviation: number | null } {
  const actual = angleOfVariant(actualRaw, variant);
  const nominal = nominalRaw == null ? null : angleOfVariant(nominalRaw, variant);
  return { actual, nominal, deviation: nominal == null ? null : actual - nominal };
}
