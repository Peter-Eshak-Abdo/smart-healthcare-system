// WCAG contrast rules shared by `ui-tokens` (lint/test) and `web-admin` (npm run tokens:contrast).

export function relativeLuminance(hex) {
  const num = Number.parseInt(hex.replace('#', ''), 16);
  const srgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(fg, bg) {
  const [hi, lo] = [relativeLuminance(fg), relativeLuminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Emergency / Sunlight demand AAA (7:1). Stitch's Emergency Neon (#FF1E42) is an accent for large
 * text and graphics only, so destructive pairs use the AA floor (4.5:1) in every mode.
 */
export function contrastPairs(modes) {
  const pairs = [];
  for (const [mode, v] of Object.entries(modes)) {
    const strict = mode === 'emergency' || mode === 'sunlight' ? 7 : 4.5;
    pairs.push(
      [`${mode}-fg-bg`, v.foreground, v.background, strict],
      [`${mode}-card-fg`, v['card-foreground'], v.card, strict],
      [`${mode}-primary-btn`, v['primary-foreground'], v.primary, strict],
      [`${mode}-muted-fg`, v['muted-foreground'], v.background, strict],
      [`${mode}-destructive-btn`, v['destructive-foreground'], v.destructive, 4.5],
    );
  }
  return pairs;
}

/** Returns one result per pair: { name, ratio, min, ok }. */
export function checkContrast(modes) {
  return contrastPairs(modes).map(([name, fg, bg, min]) => {
    const ratio = contrastRatio(fg, bg);
    return { name, ratio, min, ok: ratio >= min };
  });
}
