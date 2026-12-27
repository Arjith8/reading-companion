import type { Position } from "./reading";

export const PAGE_GAP = 12;
export const DEFAULT_MARKER = 0.36;
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

// The stack stays pinned for the final stretch. Each additional pixel of
// scrolling moves the marker one pixel down the last visible page.
export function geometry(height: number, stack: number, stride: number, marker: number) {
  const pin = Math.max(0, stack - height);
  const bottom = Math.min(height, stack);
  const line = Math.min(bottom * 0.94, marker * height);
  const end = pin + bottom - line;
  // On tall screens the paper ends above the bottom of the viewport. Fill
  // that gap too so the scroll range can still reach the final line.
  const spacerHeight = height - line;
  return { height, stride, line, pin, end, spacerHeight };
}

type Geometry = ReturnType<typeof geometry>;

export function locate(layout: Geometry, top: number, count: number) {
  const scroll = clamp(top, layout.end);
  const y = layout.line + Math.max(0, scroll - layout.pin);
  const index = (Math.min(scroll, layout.pin) + y) / layout.stride;
  const page = Math.min(count, Math.floor(index) + 1);
  return {
    page,
    offset: index - (page - 1),
    markerY: y,
    end: scroll >= layout.end - 1,
  };
}

export function resume(layout: Geometry, saved: Position) {
  if (saved.end) return layout.end;
  // Positions saved before the marker was introduced were viewport-relative.
  const anchor = saved.marker == null ? 0 : layout.line;
  return clamp((saved.page - 1 + saved.offset) * layout.stride - anchor, layout.end);
}

// Divide each rendered page into 10 horizontal bands. Each second of active
// viewing is shared across the visible bands, with extra weight near the marker.
// A long pause on one screen can only count for the area actually visible.
const bandsPerPage = 10;
const secondsPerBand = 4;

export function creditReading(
  dwell: number[], layout: Geometry, top: number, loaded: Set<number>, seconds: number,
) {
  const firstY = Math.min(top, layout.pin);
  const marker = layout.line + top;
  const pageHeight = layout.stride - PAGE_GAP;
  const visible: [number, number][] = [];
  let total = 0;
  for (const page of loaded) {
    const start = (page - 1) * layout.stride;
    if (start > firstY + layout.height || start + pageHeight < firstY) continue;
    for (let band = 0; band < bandsPerPage; band++) {
      const y = start + (band + 0.5) * pageHeight / bandsPerPage;
      if (y < firstY || y > firstY + layout.height) continue;
      const weight = 1 - 0.5 * Math.abs(y - marker) / layout.height;
      visible.push([(page - 1) * bandsPerPage + band, weight]);
      total += weight;
    }
  }
  for (const [i, weight] of visible) {
    dwell[i] = Math.min(secondsPerBand, (dwell[i] ?? 0) + seconds * weight / total);
  }
}

export function sustainedReading(dwell: number[], count: number) {
  const bands = count * bandsPerPage;
  const covered = dwell.filter((time) => time >= secondsPerBand).length;
  if (covered < bands * 0.75) return false;
  for (let page = 0; page < count; page++) {
    const start = page * bandsPerPage;
    const read = dwell.slice(start, start + bandsPerPage).filter((time) => time >= secondsPerBand);
    if (read.length < bandsPerPage / 2) return false;
  }
  return true;
}
