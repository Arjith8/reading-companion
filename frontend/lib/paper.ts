export interface PaperNote {
  id: string;
  page: number;
  at: number;
  quote: string;
  note: string;
  question: string;
  reviewed: number;
}

export interface PaperBook {
  title: string;
  author: string;
  isbn: string;
  pages: number | null;
  page: number;
  savedAt: number;
  notes: PaperNote[];
  deleted?: boolean;
}

export function paperId() {
  return crypto.randomUUID().replaceAll("-", "");
}

// A scanned barcode may be an ordinary product code. Accept book prefixes and valid checksums only.
export function isbnNumber(input: string) {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (/^97[89][0-9]{10}$/.test(code)) {
    const sum = Array.from(code).reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
    if (sum % 10 === 0) return code;
  }
  if (/^[0-9]{9}[0-9X]$/.test(code)) {
    const sum = Array.from(code).reduce((total, digit, i) => total + (digit === "X" ? 10 : Number(digit)) * (10 - i), 0);
    if (sum % 11 === 0) return code;
  }
  return "";
}

export function nextRecall(notes: PaperNote[]) {
  // Keep the answer hidden on return. Prefer an unreviewed thought from the latest session.
  return notes.filter(n => n.note || n.quote)
    .sort((a, b) => a.reviewed - b.reviewed || b.at - a.at)[0];
}

export function mergePaper(first: PaperBook, second: PaperBook): PaperBook {
  const recent = first.savedAt > second.savedAt ? first : second;
  if (first.deleted || second.deleted) return first.deleted ? first : second;
  const notes = new Map<string, PaperNote>();
  for (const entry of [...first.notes, ...second.notes]) {
    const previous = notes.get(entry.id);
    if (previous) {
      // A removal wins over a stale review even when the device clocks disagree.
      const latest = !entry.note && !entry.quote ? entry :
        !previous.note && !previous.quote ? previous :
        entry.at > previous.at ? entry : previous;
      notes.set(entry.id, { ...latest, reviewed: Math.max(previous.reviewed, entry.reviewed) });
    } else notes.set(entry.id, entry);
  }
  return { ...recent, notes: [...notes.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)) };
}
