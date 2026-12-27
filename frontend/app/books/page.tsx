import type { Metadata } from "next";
import Library from "@/components/Library";

export const metadata: Metadata = { title: "Your books" };

export default function BooksPage() {
  return <Library />;
}
