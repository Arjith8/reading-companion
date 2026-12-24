import Hero from "@/components/landing/Hero";
import Pillars from "@/components/landing/Pillars";
import LandingFooter from "@/components/landing/LandingFooter";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
      <Hero />
      <Pillars />
      <LandingFooter />
    </div>
  );
}
