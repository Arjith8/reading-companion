import test from "node:test";
import assert from "node:assert/strict";
import { isbnNumber, mergePaper, nextRecall } from "./paper.ts";

test("normalize valid ISBNs and reject unrelated barcodes and typos", () => {
  assert.equal(isbnNumber("978-0-306-40615-7"), "9780306406157");
  assert.equal(isbnNumber("0 8044 2957 x"), "080442957X");
  for (const bad of ["9780306406158", "0804429573", "4006381333931", ""]) {
    assert.equal(isbnNumber(bad), "");
  }
});

test("carry over independent notes and reviews without reviving removed passages", () => {
  const first = { id: "a", page: 1, note: "Thought", quote: "", question: "", at: 10, reviewed: 0 };
  const second = { ...first, id: "b", at: 20, note: "", quote: "A line." };
  const older = { savedAt: 10, page: 1, notes: [{ ...first, reviewed: 30 }] };
  const recent = { savedAt: 25, page: 3, notes: [first, second] };
  const merged = mergePaper(older, recent);
  assert.deepEqual(merged, mergePaper(recent, older));
  assert.equal(merged.page, 3);
  assert.equal(merged.notes.length, 2);
  assert.equal(nextRecall(merged.notes).id, "b");
  const erased = { ...second, quote: "", at: 15 };
  const updated = mergePaper(merged, { ...recent, notes: [erased] });
  assert.equal(nextRecall(updated.notes).reviewed, 30);
  assert.equal(nextRecall([erased]), undefined);
  const removed = { ...older, notes: [], deleted: true };
  assert.deepEqual(mergePaper(removed, merged), removed);
});
