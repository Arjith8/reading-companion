import test from "node:test";
import assert from "node:assert/strict";
import { passageText, selectionActions, splitPassage } from "./pdfText.ts";

test("chat and notes use the complete word range or ask for a smaller selection", () => {
  const passage = { text: "a".repeat(1850), page: 2, from: 10, to: 310 };
  assert.equal(selectionActions([passage]).chat, passage);
  const long = selectionActions([{ ...passage, text: passage.text + "b" }]);
  assert.equal(long.chat, undefined);
  assert.equal(long.note.text.length, 1851);
  assert.match(long.hint, /1,850/);
  const multiple = selectionActions([passage, { ...passage, page: 3 }]);
  assert.equal(multiple.note, undefined);
  assert.equal(multiple.chat, undefined);
  assert.match(multiple.hint, /one page/);
});

test("the reader joins wrapped words and separates paragraphs", () => {
  const words = [
    ["Sorting", 8, 4, 10, 2], ["re-", 20, 4, 8, 2],
    ["cords.", 8, 6.5, 8, 2], ["Next", 9, 12, 11, 2],
  ];
  assert.equal(passageText(words), "Sorting records.\n\nNext");
  assert.equal(passageText([]), "");
});

test("long pages fit the translation API even across scripts", () => {
  const text = "First part of the explanation. ".repeat(99) + "Same example. ".repeat(200);
  const pieces = splitPassage(text);
  assert.ok(pieces.length >= 3);
  assert.ok(pieces.every((piece) => piece.length <= 1500));
  assert.equal(pieces.join(" "), text.trim());
  assert.equal(splitPassage("a".repeat(1499) + "📚B").join(""), "a".repeat(1499) + "📚B");
});
