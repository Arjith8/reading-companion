import type { Word } from "./pdfText";

export type Role = "user" | "assistant";

export interface Message {
  id: string;
  role: Role;
  content: string;
  source?: string;
  sources?: ChunkSource[];
  scanQuestion?: string;
}

export interface Conversation {
  id: string;
  title: string;
  meta: string;
  messages: Message[];
}

export type ChapterStatus = "completed" | "quick-scan" | "in-progress" | "not-started";

export interface BookPage {
  number: number;
  ratio: number;
  words: Word[];
}

export interface Chapter {
  pages?: BookPage[];
  slug?: string;
  id: number;
  title: string;
  status: ChapterStatus;
}

export interface Part {
  id: string;
  name: string;
  chapters: Chapter[];
}

export interface ChunkSource {
  page?: number;
  word_start?: number;
  word_end?: number;
  chapter_title: string;
  chapter_slug: string;
  chapter_num: number;
  section: string | null;
  score: number;
}

export interface Reply {
  needsPermission?: boolean;
  content: string;
  sources: ChunkSource[];
}

export type StudyMode = "quiz" | "revise";

export interface StudyCard {
  source?: ChunkSource;
  chapter: number;
  title: string;
  question: string;
  answer: string;
  options: string[];
  explanation: string;
}
