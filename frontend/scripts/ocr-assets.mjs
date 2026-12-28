// Self-host the worker so a photo never needs a third-party script or upload.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const resolve = createRequire(import.meta.url).resolve;
const output = "public/paper-ocr";
mkdirSync(output, { recursive: true });

function asset(packageName, file) {
  const root = dirname(resolve(packageName + "/package.json"));
  copyFileSync(join(root, file), join(output, file.split("/").pop()));
}

asset("tesseract.js", "dist/worker.min.js");
asset("tesseract.js-core", "tesseract-core-lstm.wasm.js");
asset("@tesseract.js-data/eng", "4.0.0_best_int/eng.traineddata.gz");
