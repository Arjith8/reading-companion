import { ProfileReady } from "@/components/ReaderSession";
import ChatShell from "@/components/chat/ChatShell";
import { sample } from "@/lib/book";

export const metadata = { title: sample.title, description: sample.description };

export default function BookChat() {
  return <ProfileReady><ChatShell book={sample} /></ProfileReady>;
}
