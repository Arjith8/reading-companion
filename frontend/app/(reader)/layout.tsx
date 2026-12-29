import ReaderSession, { ProfileReady } from "@/components/ReaderSession";
import WelcomeBack from "@/components/WelcomeBack";
import type { ReactNode } from "react";

export default function ReaderLayout({ children }: { children: ReactNode }) {
  return (
    <ReaderSession>
      {children}
      <ProfileReady>
        <WelcomeBack />
      </ProfileReady>
    </ReaderSession>
  );
}
