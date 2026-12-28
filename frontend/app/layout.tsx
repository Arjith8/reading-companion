import ReaderSession, { ProfileReady } from "@/components/ReaderSession";
import WelcomeBack from "@/components/WelcomeBack";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Reading Companion",
  description:
    "Open a book, ask questions about the text, and track your reading progress.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ReaderSession>
          {children}
          <ProfileReady><WelcomeBack /></ProfileReady>
        </ReaderSession>
      </body>
    </html>
  );
}
