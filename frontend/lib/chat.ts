import type { Chapter, ChunkSource } from "./types";

export function searchableInChat(chapter: Chapter) {
  return chapter.status === "completed" || chapter.status === "quick-scan";
}

// The model numbers passages by relevance. Renumber the display only, so streaming
// answers and older saved chats keep their original links even after a reload.
export function orderCitations(content: string, sources: ChunkSource[]) {
  if (sources.length < 2) return { content, sources };
  const ordered = sources.map((source, index) => ({ source, index }));
  ordered.sort(({ source: a }, { source: b }) =>
    a.chapter_num - b.chapter_num ||
    (a.page ?? Infinity) - (b.page ?? Infinity) ||
    (a.word_start ?? Infinity) - (b.word_start ?? Infinity) ||
    (a.word_end ?? Infinity) - (b.word_end ?? Infinity) ||
    (a.section ?? "").localeCompare(b.section ?? "", "en", { numeric: true })
  );

  const numbers: number[] = [];
  ordered.forEach(({ index }, position) => { numbers[index + 1] = position + 1; });
  return {
    content: content.replace(/\[(\d+)\]/g, (match, number) =>
      numbers[Number(number)] ? `[${numbers[Number(number)]}]` : match),
    sources: ordered.map(({ source }) => source),
  };
}
