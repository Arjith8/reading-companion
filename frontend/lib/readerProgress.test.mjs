import assert from "node:assert/strict";
import test from "node:test";
import {
  PAGE_GAP, geometry, locate, resume, creditReading, sustainedReading, readingCoverage,
} from "./readerProgress.ts";

const stride = 1000 + PAGE_GAP;
const layout = geometry(800, 4 * stride - PAGE_GAP, stride, 0.36);
const loaded = new Set([1, 2, 3, 4]);

test("review points to skipped pages first, then the least-read pages until practice unlocks", () => {
  const time = Array(40).fill(4);
  time.fill(0, 10, 20);
  assert.deepEqual(readingCoverage(time, 4).revisit, [{ page: 2, read: 0, offset: 0.05 }]);
  time.fill(4, 10, 15);
  time.fill(0, 26, 30);
  time.fill(0, 38);
  const partial = readingCoverage(time, 4);
  assert.equal(partial.covered, 29);
  assert.equal(partial.required, 30);
  assert.equal(partial.skipped, 0);
  assert.equal(partial.revisit[0].offset, 0.55);
  assert.deepEqual(partial.revisit.map(item => item.page), [2, 3, 4]);
  time[15] = 4;
  assert.equal(sustainedReading(time, 4), true);
  assert.deepEqual(readingCoverage(time, 4).revisit, []);
});

test("the final viewport pins before the next chapter unlocks", () => {
  const atPin = locate(layout, layout.pin, 4);
  assert.equal(atPin.markerY, 288);
  assert.equal(atPin.end, false);
  assert.equal(locate(layout, layout.pin + 80, 4).markerY, 368);
  const last = locate(layout, layout.end, 4);
  assert.equal(last.page, 4);
  assert.equal(last.markerY, 800);
  assert.equal(last.end, true);
});

test("reopening restores the line under a custom marker, including the final stretch", () => {
  for (const marker of [0.04, 0.36, 0.7, 0.94]) {
    const view = geometry(800, 4 * stride - PAGE_GAP, stride, marker);
    for (const top of [0, 1345, view.pin + 10, view.end]) {
      const saved = { ...locate(view, top, 4), marker, chapter: 1 };
      assert.ok(Math.abs(resume(view, saved) - top) < 0.01);
    }
  }
  const legacy = { chapter: 1, page: 2, offset: 0.25 };
  assert.equal(resume(layout, legacy), 1.25 * stride);
});

test("a fast scan or a long pause on the last page cannot earn read credit", () => {
  const time = [];
  for (let scroll = 0; scroll <= layout.end; scroll += 400) {
    creditReading(time, layout, scroll, loaded, 0.5);
  }
  for (let i = 0; i < 300; i++) creditReading(time, layout, layout.end, loaded, 0.5);
  assert.equal(sustainedReading(time, 4), false);

  // Even 75% coverage is insufficient if a whole page failed to load.
  const missing = new Set([1, 2, 4]);
  for (let i = 0; i < 500; i++) creditReading(time, layout, i / 499 * layout.end, missing, 0.5);
  assert.equal(sustainedReading(time, 4), false);
  for (let i = 0; i < 500; i++) creditReading(time, layout, i / 499 * layout.end, loaded, 0.5);
  assert.equal(sustainedReading(time, 4), true);
});

test("a short chapter fits on screen and still has enough scroll to reach the last line", () => {
  for (const height of [640, 800, 1024]) {
    const page = 640;
    const view = geometry(height, page, page + PAGE_GAP, 0.36);
    const maxScroll = page + Math.round(view.spacerHeight) - height;
    assert.equal(locate(view, 0, 1).end, false);
    assert.equal(locate(view, maxScroll, 1).end, true);
    assert.equal(resume(view, { chapter: 1, page: 1, offset: 0, end: true }), view.end);
  }
});
