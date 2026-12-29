"use client";

import { useParams } from "next/navigation";
import { ProfileReady } from "@/components/ReaderSession";
import PaperReader from "@/components/paper/PaperReader";

export default function PaperPage() {
  const { id } = useParams<{ id: string }>();
  return <ProfileReady><PaperReader key={id} id={id} /></ProfileReady>;
}
