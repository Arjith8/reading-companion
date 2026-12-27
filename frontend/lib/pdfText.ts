// The coordinates in the selectable layer are percentages of the PDF page.
export type Word = [text: string, left: number, top: number, width: number, height: number];

export function passageText(words: Word[]) {
  let text = "";
  let previous: Word | undefined;
  for (const word of words) {
    if (previous) {
      const step = word[2] - previous[2];
      const newLine = step > previous[4] * 0.65;
      const newBlock = step > previous[4] * 1.85 || step < -previous[4] * 2;
      if (newLine && /[a-z]-$/i.test(text) && /^[a-z]/.test(word[0])) {
        text = text.slice(0, -1);
      } else if (newBlock || (newLine && word[1] > previous[1] + 2.5 && /[.!?:]$/.test(text))) {
        text += "\n\n";
      } else {
        text += " ";
      }
    }
    text += word[0];
    previous = word;
  }
  return text.trim();
}

// Keep paragraphs together, then prefer a complete sentence to a hard cut.
export function splitPassage(text: string, limit = 1500) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const prefix = rest.slice(0, limit);
    const boundary = [prefix.lastIndexOf("\n\n"), prefix.search(/[.!?।]\s+[^.!?।]*$/), prefix.lastIndexOf(" ")]
      .find((at) => at >= limit / 2);
    let end = boundary == null ? limit : boundary + 1;
    if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
    chunks.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}
