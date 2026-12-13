// Phase C: DIN EN ISO 5817 (Quality levels B / C / D) + ISO 6520-1 + ISO 2553 evaluation & report builder.
// Surface-scan caveats (ISO 17637): evaluates external geometry only; internal pores/cracks require NDT.
// Unverifiable sections are marked 'not_evaluable', never 'pass'.
import { nominalAZ } from './sections';
import type {
  QualityLevel,
  SectionEval,
  WeldCharacteristic,
  WeldEvaluation,
  WeldPresence,
  WeldReportRow,
  WeldSection,
  WeldSpec,
  WeldStatus,
} from './types';

/** ISO 5817 limit formulas (t > 3 mm; smaller of formula and absolute cap applies). */
export interface Iso5817Limits {
  /** 5213: Max allowed throat deficit below nominal a (mm) for short imperfections. 0 = not permitted. */
  throatDeficitMax: number;
  /** 5214: Max allowed throat excess above nominal a (mm), Infinity when permitted without limit. */
  throatExcessMax: number;
  /** 503 (fillet) / 502 (butt): Max excess convexity / reinforcement h as a function of weld width b (mm). */
  convexityMax: (b: number) => number;
  convexityFormulaText: string;
  /** 5011/5012: Max undercut depth (mm) for plate thickness t. */
  undercutMax: number;
  undercutFormulaText: string;
  /** 505: Minimum weld toe transition angle alpha (deg). */
  toeAngleMin: number;
  /** 507: Max linear misalignment (butt weld, mm). */
  misalignmentMax: number;
  misalignmentFormulaText: string;
}

export function iso5817Limits(spec: WeldSpec, nominalA: number): Iso5817Limits {
  const q: QualityLevel = spec.qualityLevel;
  const t = Math.max(1, spec.plateThickness);
  const a = Math.max(0.5, nominalA);

  // 5213: Insufficient throat thickness (fillet, short imperfection only)
  const throatDeficitMax = q === 'B' ? 0
    : q === 'C' ? Math.min(0.1 * a + 0.3, 1.0)
    : Math.min(0.1 * a + 0.3, 2.0);

  // 5214: Excessive throat thickness (fillet; marked for verification against official standard text)
  const throatExcessMax = q === 'B' ? Math.min(0.15 * a + 1.0, 3.0)
    : q === 'C' ? Math.min(0.2 * a + 1.0, 4.0)
    : Infinity;

  // 503 (fillet) vs 502 (butt): excess convexity / excess weld metal
  const isButt = spec.type === 'butt';
  const convSlope = q === 'B' ? 0.1 : q === 'C' ? 0.15 : 0.25;
  const convCap = isButt ? (q === 'B' ? 5 : q === 'C' ? 7 : 10) : (q === 'B' ? 3 : q === 'C' ? 4 : 5);
  const convexityMax = (b: number) => Math.min(convSlope * Math.max(0, b) + 1.0, convCap);
  const convexityFormulaText = `<= 1 + ${convSlope} b, max ${convCap} mm`;

  // 5011/5012: Undercut
  const ucFrac = q === 'B' ? 0.05 : q === 'C' ? 0.1 : 0.2;
  const ucCap = q === 'D' ? 1.0 : 0.5;
  const undercutMax = Math.min(ucFrac * t, ucCap);
  const undercutFormulaText = `<= ${ucFrac} t, max ${ucCap} mm (${undercutMax.toFixed(2)} mm)`;

  // 505: Toe transition angle alpha
  const toeAngleMin = isButt
    ? (q === 'B' ? 150 : q === 'C' ? 110 : 90)
    : (q === 'B' ? 110 : q === 'C' ? 100 : 90);

  // 507: Linear misalignment (butt)
  const misFrac = q === 'B' ? 0.1 : q === 'C' ? 0.15 : 0.25;
  const misCap = q === 'B' ? 3 : q === 'C' ? 4 : 5;
  const misalignmentMax = Math.min(misFrac * t, misCap);
  const misalignmentFormulaText = `<= ${misFrac} t, max ${misCap} mm (${misalignmentMax.toFixed(2)} mm)`;

  return {
    throatDeficitMax,
    throatExcessMax,
    convexityMax,
    convexityFormulaText,
    undercutMax,
    undercutFormulaText,
    toeAngleMin,
    misalignmentMax,
    misalignmentFormulaText,
  };
}

function worstStatus(statuses: WeldStatus[]): WeldStatus {
  const rank: Record<WeldStatus, number> = {
    info: 0,
    pass: 1,
    near: 2,
    not_evaluable: 3,
    gap: 4,
    fail: 5,
  };
  let best: WeldStatus = 'pass';
  for (const s of statuses) if (rank[s] > rank[best]) best = s;
  return best;
}

/**
 * Evaluate every cross-section against DIN EN ISO 5817 quality level B, C, or D and build the summary report.
 */
export function evaluateWeldSeam(
  spec: WeldSpec,
  sections: WeldSection[],
  presence: WeldPresence | null,
  plateAngleDeg = 90,
): WeldEvaluation {
  const plateAngleRad = (plateAngleDeg * Math.PI) / 180;
  const { a: nominalA, z: nominalZ } = nominalAZ(spec, plateAngleRad);
  const lim = iso5817Limits(spec, nominalA);
  const isButt = spec.type === 'butt';

  // ISO 5817 short imperfection length rule: <= 25 mm and <= 25% of weld length.
  const totalLen = presence?.totalLength ?? spec.nominalLength;
  const shortImpMaxLen = Math.min(25, Math.max(1, totalLen * 0.25));

  // Track total cumulative length where throat a is below nominal (for short-imperfection rule).
  let deficitLength = 0;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (!s.present || !s.evaluable || isButt) continue;
    if (s.a < nominalA - 1e-6) {
      const ds = i + 1 < sections.length ? Math.abs(sections[i + 1].s - s.s) : spec.sectionSpacing;
      deficitLength += ds;
    }
  }
  const shortRuleExceeded = deficitLength > shortImpMaxLen;

  let passCount = 0, nearCount = 0, failCount = 0, gapCount = 0, notEvaluableCount = 0;

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    if (!sec.present) {
      gapCount++;
      sec.eval = {
        overall: 'gap',
        byChar: { a: 'gap', z1: 'gap', z2: 'gap', h: 'gap', undercut: 'gap', toeAngle: 'gap', misalignment: 'gap' },
      };
      continue;
    }
    if (!sec.evaluable) {
      notEvaluableCount++;
      sec.eval = {
        overall: 'not_evaluable',
        byChar: {
          a: 'not_evaluable', z1: 'not_evaluable', z2: 'not_evaluable',
          h: 'not_evaluable', undercut: 'not_evaluable', toeAngle: 'not_evaluable', misalignment: 'not_evaluable',
        },
      };
      continue;
    }

    // 1. Throat thickness a (5213 + 5214) — fillet only
    let aSt: WeldStatus = 'info';
    if (!isButt) {
      const aMin = shortRuleExceeded ? nominalA : nominalA - lim.throatDeficitMax;
      const aMax = nominalA + lim.throatExcessMax;
      const nearBand = Math.max(0.15, lim.throatDeficitMax * 0.25);
      if (sec.a < aMin - 1e-6 || sec.a > aMax + 1e-6) aSt = 'fail';
      else if (sec.a < aMin + nearBand || (Number.isFinite(aMax) && sec.a > aMax - 0.25)) aSt = 'near';
      else aSt = 'pass';
    }

    // 2. Convexity / Excess weld metal h (503 / 502)
    const hLim = lim.convexityMax(sec.b);
    const hSt: WeldStatus = sec.h > hLim + 1e-6 ? 'fail' : sec.h > hLim * 0.85 ? 'near' : 'pass';

    // 3. Undercut (5011 / 5012)
    const ucSt: WeldStatus = sec.undercut > lim.undercutMax + 1e-6 ? 'fail'
      : sec.undercut > lim.undercutMax * 0.8 ? 'near' : 'pass';

    // 4. Toe angle alpha (505)
    const taSt: WeldStatus = sec.toeAngle < lim.toeAngleMin - 1e-6 ? 'fail'
      : sec.toeAngle < lim.toeAngleMin + 8 ? 'near' : 'pass';

    // 5. Linear misalignment (507) — butt only
    const misSt: WeldStatus = !isButt ? 'info'
      : sec.misalignment > lim.misalignmentMax + 1e-6 ? 'fail'
      : sec.misalignment > lim.misalignmentMax * 0.85 ? 'near' : 'pass';

    const byChar: Record<WeldCharacteristic, WeldStatus> = {
      a: aSt,
      z1: 'info', // ISO 5817 defines limits on a, not directly on z1/z2
      z2: 'info',
      h: hSt,
      undercut: ucSt,
      toeAngle: taSt,
      misalignment: misSt,
    };

    const overall = worstStatus([aSt, hSt, ucSt, taSt, misSt]);
    sec.eval = { overall, byChar };
    if (overall === 'fail') failCount++;
    else if (overall === 'near') nearCount++;
    else passCount++;
  }

  // Trapezoidal volume integration across present sections (mm^3).
  let volumeMm3 = 0;
  for (let i = 0; i < sections.length - 1; i++) {
    const s0 = sections[i], s1 = sections[i + 1];
    if (s0.present && s1.present) {
      volumeMm3 += 0.5 * (s0.area + s1.area) * Math.abs(s1.s - s0.s);
    }
  }

  // Aggregate summary rows matching Mockup v0.1 report structure.
  const evalSecs = sections.filter((s) => s.present && s.evaluable);
  const fmt = (v: number, dec = 2) => (Number.isFinite(v) ? v.toFixed(dec) : '–');
  const minMax = (pick: (s: WeldSection) => number) => {
    if (!evalSecs.length) return { min: Number.NaN, max: Number.NaN };
    let mn = Infinity, mx = -Infinity;
    for (const s of evalSecs) { const v = pick(s); if (v < mn) mn = v; if (v > mx) mx = v; }
    return { min: mn, max: mx };
  };
  const failCountFor = (ch: WeldCharacteristic) => evalSecs.filter((s) => s.eval?.byChar[ch] === 'fail').length;
  const nearCountFor = (ch: WeldCharacteristic) => evalSecs.filter((s) => s.eval?.byChar[ch] === 'near').length;
  const rowStatus = (ch: WeldCharacteristic): { status: WeldStatus; text: string } => {
    if (!evalSecs.length) return { status: 'not_evaluable', text: 'Not evaluable (no valid sections)' };
    const f = failCountFor(ch);
    if (f > 0) return { status: 'fail', text: `Fail, ${f} section${f === 1 ? '' : 's'}` };
    const nr = nearCountFor(ch);
    if (nr > 0) return { status: 'near', text: `Pass (${nr} near limit)` };
    return { status: 'pass', text: 'Pass' };
  };

  const rows: WeldReportRow[] = [];

  if (!isButt) {
    const mmA = minMax((s) => s.a);
    const stA = rowStatus('a');
    const aMinLim = nominalA - lim.throatDeficitMax;
    const aLimText = spec.qualityLevel === 'B'
      ? `>= ${nominalA.toFixed(1)} mm (deficit not permitted)`
      : `>= ${aMinLim.toFixed(2)} mm (short imperfections <= ${shortImpMaxLen.toFixed(0)} mm)` +
        (Number.isFinite(lim.throatExcessMax) ? `; <= ${(nominalA + lim.throatExcessMax).toFixed(1)} mm` : '');
    rows.push({
      characteristic: 'a',
      label: 'Throat a (mm)',
      isoRef: 'ISO 6520-1: 5213 / 5214',
      nominal: `${nominalA.toFixed(1)}`,
      min: fmt(mmA.min),
      max: fmt(mmA.max),
      limit: aLimText,
      status: stA.status,
      resultText: stA.text,
      verifyLimit: Number.isFinite(lim.throatExcessMax),
    });

    const mmZ1 = minMax((s) => s.z1);
    rows.push({
      characteristic: 'z1',
      label: 'Leg z1 (mm)',
      isoRef: 'ISO 2553',
      nominal: `${nominalZ.toFixed(1)}`,
      min: fmt(mmZ1.min),
      max: fmt(mmZ1.max),
      limit: 'No direct limit in ISO 5817',
      status: evalSecs.length ? 'info' : 'not_evaluable',
      resultText: evalSecs.length ? 'Info' : 'Not evaluable',
    });

    const mmZ2 = minMax((s) => s.z2);
    rows.push({
      characteristic: 'z2',
      label: 'Leg z2 (mm)',
      isoRef: 'ISO 2553',
      nominal: `${nominalZ.toFixed(1)}`,
      min: fmt(mmZ2.min),
      max: fmt(mmZ2.max),
      limit: 'No direct limit in ISO 5817',
      status: evalSecs.length ? 'info' : 'not_evaluable',
      resultText: evalSecs.length ? 'Info' : 'Not evaluable',
    });
  }

  const mmH = minMax((s) => s.h);
  const stH = rowStatus('h');
  rows.push({
    characteristic: 'h',
    label: isButt ? 'Excess weld metal h (mm)' : 'Convexity h (mm)',
    isoRef: isButt ? 'ISO 6520-1: 502' : 'ISO 6520-1: 503',
    nominal: '–',
    min: fmt(mmH.min),
    max: fmt(mmH.max),
    limit: lim.convexityFormulaText,
    status: stH.status,
    resultText: stH.text,
  });

  const mmUc = minMax((s) => s.undercut);
  const stUc = rowStatus('undercut');
  rows.push({
    characteristic: 'undercut',
    label: 'Undercut (mm)',
    isoRef: 'ISO 6520-1: 5011 / 5012',
    nominal: '–',
    min: fmt(mmUc.min),
    max: fmt(mmUc.max),
    limit: lim.undercutFormulaText,
    status: stUc.status,
    resultText: stUc.text,
    verifyLimit: true,
  });

  const mmTa = minMax((s) => s.toeAngle);
  const stTa = rowStatus('toeAngle');
  rows.push({
    characteristic: 'toeAngle',
    label: 'Toe angle alpha (deg)',
    isoRef: 'ISO 6520-1: 505',
    nominal: '–',
    min: fmt(mmTa.min, 1),
    max: fmt(mmTa.max, 1),
    limit: `>= ${lim.toeAngleMin} deg`,
    status: stTa.status,
    resultText: stTa.text,
  });

  if (isButt) {
    const mmMis = minMax((s) => s.misalignment);
    const stMis = rowStatus('misalignment');
    rows.push({
      characteristic: 'misalignment',
      label: 'Linear misalignment (mm)',
      isoRef: 'ISO 6520-1: 507',
      nominal: '0.0',
      min: fmt(mmMis.min),
      max: fmt(mmMis.max),
      limit: lim.misalignmentFormulaText,
      status: stMis.status,
      resultText: stMis.text,
      verifyLimit: true,
    });
  }

  // Effective weld length & gaps
  const effLen = presence?.effectiveLength ?? 0;
  const gaps = presence?.gaps ?? [];
  const lenStatus: WeldStatus = gaps.length > 0 || (spec.nominalLength > 0 && effLen < spec.nominalLength - spec.gapThreshold)
    ? (gaps.length > 0 ? 'near' : 'fail')
    : 'pass';
  const lenText = gaps.length > 0
    ? `${gaps.length} gap${gaps.length === 1 ? '' : 's'} (max ${Math.max(...gaps.map((g) => g.length)).toFixed(1)} mm)`
    : `${effLen.toFixed(1)} mm continuous`;
  rows.push({
    characteristic: 'length',
    label: 'Effective length (mm)',
    isoRef: 'Project setting',
    nominal: spec.nominalLength > 0 ? `${spec.nominalLength.toFixed(1)}` : '–',
    min: `${effLen.toFixed(1)}`,
    max: '–',
    limit: `Gap threshold ${spec.gapThreshold.toFixed(1)} mm (user setting)`,
    status: lenStatus,
    resultText: lenText,
  });

  rows.push({
    characteristic: 'volume',
    label: 'Estimated volume (cm^3)',
    isoRef: 'Cross-section integral',
    nominal: '–',
    min: `${(volumeMm3 / 1000).toFixed(2)}`,
    max: '–',
    limit: 'Informational',
    status: 'info',
    resultText: `${volumeMm3.toFixed(0)} mm^3`,
  });

  const overall = worstStatus([
    ...rows.map((r) => r.status),
    ...(notEvaluableCount > 0 && evalSecs.length === 0 ? (['not_evaluable'] as WeldStatus[]) : []),
  ]);

  const notes = [
    `Evaluation standard: DIN EN ISO 5817 quality level ${spec.qualityLevel} (steel, t = ${spec.plateThickness.toFixed(1)} mm).`,
    '3D surface scan evaluates external weld geometry only (analogous to visual testing, ISO 17637). Internal imperfections (pores, cracks, lack of fusion) require NDT and cannot be judged by scan.',
    'Limits marked with (*) should be verified against your licensed DIN EN ISO 5817 edition.',
  ];
  if (notEvaluableCount > 0) {
    notes.push(`${notEvaluableCount} section(s) marked "Not evaluable" due to insufficient base-plate visibility or scan density.`);
  }

  return {
    qualityLevel: spec.qualityLevel,
    overall,
    passCount,
    nearCount,
    failCount,
    gapCount,
    notEvaluableCount,
    nominalA,
    nominalZ,
    volumeMm3,
    rows,
    notes,
  };
}

/** Export a weld evaluation table to CSV (semicolon-delimited for Excel compatibility). */
export function weldReportCSV(seamName: string, ev: WeldEvaluation): string {
  const header = ['Seam', 'Characteristic', 'ISO Reference', 'Nominal', 'Min', 'Max', `Limit (Group ${ev.qualityLevel})`, 'Result'];
  const escCsv = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [header.join(';')];
  for (const r of ev.rows) {
    lines.push([
      seamName,
      r.label,
      r.isoRef,
      r.nominal,
      r.min,
      r.max,
      r.limit + (r.verifyLimit ? ' (*)' : ''),
      r.resultText,
    ].map(escCsv).join(';'));
  }
  for (const note of ev.notes) {
    lines.push([seamName, 'Note', '', '', '', '', '', note].map(escCsv).join(';'));
  }
  return lines.join('\r\n');
}
