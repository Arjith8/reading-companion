export type Role = "user" | "assistant";

export interface Message {
  id: string;
  role: Role;
  content: string;
  source?: string;
}

export interface Conversation {
  id: string;
  title: string;
  meta: string;
  messages: Message[];
}

export type ChapterStatus = "completed" | "in-progress" | "not-started";

export interface Chapter {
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
  chapter_title: string;
  chapter_slug: string;
  chapter_num: number;
  section: string | null;
  score: number;
}

export interface Reply {
  content: string;
  sources: ChunkSource[];
}
