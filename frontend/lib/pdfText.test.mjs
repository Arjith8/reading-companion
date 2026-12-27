import test from "node:test";
import assert from "node:assert/strict";
import { passageText, splitPassage } from "./pdfText.ts";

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
