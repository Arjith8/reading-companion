import type { Conversation } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

export const newConversation = (): Conversation => ({
  id: uid(),
  title: "New chat",
  meta: "Just now",
  messages: [],
});
