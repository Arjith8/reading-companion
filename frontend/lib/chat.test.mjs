import test from "node:test";
import assert from "node:assert/strict";
import { searchableInChat, orderCitations } from "./chat.ts";

test("chat permits completed and quick-scan chapters only", () => {
  const chapters = ["in-progress", "quick-scan", "completed", "not-started"].map(status => ({ status }));
  assert.deepEqual(chapters.filter(searchableInChat), [chapters[1], chapters[2]]);
});

test("book order preserves the target of every inline citation, including repeated links", () => {
  const original = [
    { chapter_num: 10, page: 1, word_start: 0 },
    { chapter_num: 2, page: 12, word_start: 4 },
    { chapter_num: 2, page: 2, word_start: 50 },
    { chapter_num: 2, page: 2, word_start: 0 },
    { chapter_num: 2, section: "Section 10" },
    { chapter_num: 2, section: "Section 2" },
  ];
  const stored = structuredClone(original);
  const answer = "Later [1], earlier [4][3], again [1], unknown [99].";
  const { content, sources } = orderCitations(answer, original);
  assert.deepEqual(sources, [stored[3], stored[2], stored[1], stored[5], stored[4], stored[0]]);
  assert.equal(content, "Later [6], earlier [1][2], again [6], unknown [99].");
  assert.deepEqual(original, stored);
  assert.deepEqual(orderCitations(content, sources), { content, sources });
  assert.equal(orderCitations("Part [1] and [", original).content, "Part [6] and [");
});
