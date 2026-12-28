import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export function localPdf(file: Blob) {
  const url = URL.createObjectURL(file);
  const task = getDocument({ url, isEvalSupported: false });
  return {
    async render(number: number, signal: AbortSignal) {
      const pdf = await task.promise;
      const page = await pdf.getPage(number);
      signal.throwIfAborted();
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1800 / Math.max(size.width, size.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const render = page.render({ canvas, viewport });
      const cancel = () => render.cancel();
      signal.addEventListener("abort", cancel);
      try {
        await render.promise;
        return canvas.toDataURL("image/webp", 0.89);
      } finally {
        signal.removeEventListener("abort", cancel);
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    },
    destroy() {
      URL.revokeObjectURL(url);
      void task.destroy();
    },
  };
}
