/** Page and tile geometry for the Yamato-ratio flip-book sheet, and the golden-ratio guide lines. Pure functions, no DOM. */
export const PHI = (1 + Math.sqrt(5)) / 2;   // golden ratio, 1.6180339887...
export const YAMATO = Math.SQRT2;            // the 1 : sqrt(2) page ratio (A-series paper)

export interface Rect { x: number; y: number; w: number; h: number }

export function sheetSize(width = 1240): { w: number; h: number } {
  return { w: width, h: Math.round(width * YAMATO) };
}

/** cols x rows tiles under a header and above a footer, with a margin and gap; row-major, frame 0 top-left. */
export function tiles(w: number, h: number, cols = 3, rows = 4, margin = 60, header = 110, footer = 90, gap = 20): Rect[] {
  const tw = (w - 2 * margin - (cols - 1) * gap) / cols;
  const th = (h - 2 * margin - header - footer - (rows - 1) * gap) / rows;
  const out: Rect[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: margin + c * (tw + gap), y: margin + header + r * (th + gap), w: tw, h: th });
  return out;
}

/** Source rectangle that fills a tile (cover fit): crops the long side, never stretches. */
export function coverCrop(srcW: number, srcH: number, dst: Rect): Rect {
  const s = Math.max(dst.w / srcW, dst.h / srcH), w = dst.w / s, h = dst.h / s;
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h };
}

/** Golden-ratio guide positions as fractions of a side: 0.382 and 0.618. */
export const GOLDEN_LINES: readonly [number, number] = [1 - 1 / PHI, 1 / PHI];
