import { ProfileReady } from "@/components/ReaderSession";
import type { Metadata } from "next";
import Library from "@/components/Library";

export const metadata: Metadata = { title: "Your books" };

export default function BooksPage() {
  return <ProfileReady><Library /></ProfileReady>;
}
