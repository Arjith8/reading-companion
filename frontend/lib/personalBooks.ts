import { profileKey, profileStorage } from "./profile";
import type { Book } from "./book";
import type { BookPage } from "./types";
import { BACKEND_URL } from "./api";

export type Summary = Pick<Book, "id" | "title" | "author" | "description">;

interface Parsed extends Summary {
  chapters: { title: string; text?: string; pages?: BookPage[] }[];
}

// Use a fixed grid for text files so highlights keep their offsets across devices and zooms.
function textPages(text: string) {
  const pages: BookPage[] = [];
  let row = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let column = 0;
    for (const word of line.match(/\S{1,68}/gu) ?? []) {
      const length = Array.from(word).length;
      if (column + length > 68) {
        row++;
        column = 0;
      }
      if (row >= 44) row = 0;
      if (!row && !column) pages.push({ number: pages.length + 1, ratio: 0.75, words: [] });
      pages[pages.length - 1].words.push([word, 6 + column * 1.28, 6 + row * 2, length * 1.28, 1.6]);
      column += length + 1;
    }
    row++;
  }
  return pages;
}

async function transaction<T>(mode: IDBTransactionMode, action: (tx: IDBTransaction) => IDBRequest<T>, name = profileKey("reading-companion")) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("library", { keyPath: "id" });
      request.result.createObjectStore("books", { keyPath: "id" });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(["library", "books"], mode);
      tx.onabort = () => reject(tx.error);
      const request = action(tx);
      tx.oncomplete = () => resolve(request.result);
    });
  } finally {
    database.close();
  }
}

export function library(): Promise<Summary[]> {
  return transaction("readonly", tx => tx.objectStore("library").getAll());
}

export function openBook(id: string): Promise<Book | undefined> {
  return transaction("readonly", tx => tx.objectStore("books").get(id));
}

export async function importBook(file: File) {
  if (!/\.(pdf|txt)$/i.test(file.name)) throw new Error("Choose a PDF or TXT file.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose a file up to 20 MB.");
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${BACKEND_URL}/books/parse`, { method: "POST", body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Couldn’t read this file.");
  const { chapters, ...summary } = data as Parsed;
  let pageCount = 0;
  const book: Book = {
    ...summary,
    pdf: /\.pdf$/i.test(file.name) ? file : undefined,
    parts: [{
      name: summary.title, id: "personal",
      chapters: chapters.map(({ title, pages, text }, index) => {
        const local = pages ?? textPages(text ?? "");
        pageCount += local.length;
        if (!local.length || pageCount > 1000) throw new Error("Choose a book with 1 to 1,000 pages.");
        return {
          title, id: index + 1, slug: `personal-${index + 1}`, status: "not-started",
          pages: local,
        };
      }),
    }],
  };
  try {
    await transaction("readwrite", tx => {
      tx.objectStore("library").add(summary);
      return tx.objectStore("books").add(book);
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "ConstraintError") {
      throw new Error("This book is already in your library.");
    }
    throw new Error("Couldn’t save this book. Check available browser storage and try again.");
  }
  return summary;
}

export async function removeBook(id: string) {
  await transaction("readwrite", tx => {
    tx.objectStore("library").delete(id);
    return tx.objectStore("books").delete(id);
  });
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(profileKey(`reading:${id}:`))) continue;
    const name = key.slice(profileKey("").length);
    // An empty collection propagates deleted notes and highlights to the other devices.
    if (name.endsWith(":highlights") && profileKey("") !== "") profileStorage.setItem(name, "[]");
    else localStorage.removeItem(key);
  }
}

// Copy one book at a time. Keep the guest database and any existing account copy.
export async function copyGuestBooks(accountId: string) {
  const source = "reading-companion";
  const destination = `account:${accountId}:${source}`;
  const summaries: Summary[] = await transaction("readonly", tx => tx.objectStore("library").getAll(), source);
  for (const summary of summaries) {
    const key = `account:${accountId}:imported:${summary.id}`;
    if (localStorage.getItem(key)) continue;
    const book: Book | undefined = await transaction("readonly", tx => tx.objectStore("books").get(summary.id), source);
    if (!book) continue;
    await transaction("readwrite", tx => {
      const library = tx.objectStore("library");
      const check = library.getKey(summary.id);
      check.onsuccess = () => {
        if (check.result !== undefined) return;
        library.add(summary);
        tx.objectStore("books").add(book);
      };
      return check;
    }, destination);
    localStorage.setItem(key, "1");
  }
}
