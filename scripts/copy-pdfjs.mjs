// Copies the parts of pdf.js that the browser fetches while it draws a PDF
// (the worker, and the fonts, character maps, colour profiles and image
// decoders a PDF may need) into public/pdfjs/<version>/, where
// src/components/PdfPreview.tsx looks for them. Runs after `npm install` and
// before `next build`. The version is in the path so a browser never pairs one
// release's page code with another's worker.

import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const from = path.join(root, "node_modules/pdfjs-dist");
const { version } = JSON.parse(await readFile(path.join(from, "package.json"), "utf8"));
const out = path.join(root, "public/pdfjs");
const to = path.join(out, version);

await rm(out, { recursive: true, force: true });
await mkdir(to, { recursive: true });
await cp(path.join(from, "legacy/build/pdf.worker.min.mjs"), path.join(to, "pdf.worker.min.mjs"));
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(path.join(from, dir), path.join(to, dir), { recursive: true });
}
console.log(`pdf.js ${version} copied to public/pdfjs/${version}`);
