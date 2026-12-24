const pillars = [
  {
    name: "Virtualization",
    description:
      "How the OS makes one machine look like many: processes, CPU scheduling, and memory management.",
  },
  {
    name: "Concurrency",
    description:
      "Threads, locks, and the subtle bugs that show up whenever two things happen at once.",
  },
  {
    name: "Persistence",
    description:
      "Files, disks, and crash safety — keeping your data intact even when the power fails.",
  },
];

export default function Pillars() {
  return (
    <section className="border-t border-zinc-200 bg-white px-6 py-16 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-center text-sm font-semibold uppercase tracking-widest text-zinc-400">
          Three easy pieces
        </h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {pillars.map((pillar) => (
            <div
              key={pillar.name}
              className="rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800"
            >
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                {pillar.name}
              </h3>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                {pillar.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
