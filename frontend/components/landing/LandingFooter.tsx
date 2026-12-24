export default function LandingFooter() {
  return (
    <footer className="border-t border-zinc-200 px-6 py-10 dark:border-zinc-800">
      <div className="mx-auto max-w-4xl space-y-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
        <p className="font-medium text-zinc-700 dark:text-zinc-300">
          Based on{" "}
          <a
            href="https://pages.cs.wisc.edu/~remzi/OSTEP/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 dark:decoration-zinc-700 dark:hover:text-zinc-100"
          >
            Operating Systems: Three Easy Pieces
          </a>{" "}
          by Remzi H. Arpaci-Dusseau and Andrea C. Arpaci-Dusseau (Arpaci-Dusseau Books, v1.10)
        </p>
        <p>
          This is an independent fan project and is not affiliated with, endorsed by, or sponsored
          by the authors or the University of Wisconsin–Madison. It does not intend to make any
          money from this work. All content rights belong to the original authors.
        </p>
        <p>
          The book is free to read at{" "}
          <a
            href="https://pages.cs.wisc.edu/~remzi/OSTEP/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 dark:decoration-zinc-700 dark:hover:text-zinc-100"
          >
            pages.cs.wisc.edu/~remzi/OSTEP
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
