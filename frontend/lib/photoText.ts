// Keep images in the browser. Both heavy decoders are lazy and released after a scan.
import { isbnNumber } from "./paper";

export async function scanPhoto(file: File, barcode: boolean, signal: AbortSignal) {
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose a photo under 20 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, (barcode ? 1600 : 2000) / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Camera images aren’t supported here. Type the text instead.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (barcode) {
      const { BinaryBitmap, RGBLuminanceSource, HybridBinarizer, EAN13Reader } = await import("@zxing/library");
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const gray = new Uint8ClampedArray(canvas.width * canvas.height);
      for (let i = 0; i < gray.length; i++) {
        gray[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) >> 2;
      }
      const source = new RGBLuminanceSource(gray, canvas.width, canvas.height);
      const result = new EAN13Reader().decode(new BinaryBitmap(new HybridBinarizer(source)));
      const code = isbnNumber(result.getText());
      if (!code) throw new Error("No valid ISBN found.");
      return code;
    }
    const { createWorker, OEM } = await import("tesseract.js");
    signal.throwIfAborted();
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: "/paper-ocr/worker.min.js",
      corePath: "/paper-ocr/tesseract-core-lstm.wasm.js",
      langPath: "/paper-ocr",
    });
    const stop = () => { void worker.terminate(); };
    signal.addEventListener("abort", stop);
    try {
      signal.throwIfAborted();
      const { data } = await worker.recognize(canvas);
      const text = data.text.trim().replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1");
      if (!text) throw new Error("No readable words found.");
      return text;
    } finally {
      signal.removeEventListener("abort", stop);
      await worker.terminate();
    }
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}
