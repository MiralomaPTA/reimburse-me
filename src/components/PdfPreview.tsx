"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";

/**
 * Shows a PDF by drawing its pages with pdf.js, in a box that scrolls.
 *
 * A PDF in an <iframe> only works where the browser has a viewer it will put
 * inside a page. Phones mostly don't: Firefox for Android offers a download,
 * Chrome for Android shows nothing, and Safari on iOS shows the first page
 * only. People check a packet here before they sign it, so every browser has
 * to show all of it.
 *
 * The worker and the fonts pdf.js fetches are in public/pdfjs, put there by
 * scripts/copy-pdfjs.mjs.
 */
export function PdfPreview({ src, title, short = false }: { src: string; title: string; short?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const current = loaded?.src === src ? loaded : null;
  const pdf = current?.pdf;

  useEffect(() => {
    let stopped = false;
    let task: PDFDocumentLoadingTask | undefined;
    (async () => {
      try {
        // The legacy build runs on the older phones the current one leaves out.
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (stopped) return;
        const base = `/pdfjs/${pdfjs.version}/`;
        pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
        task = pdfjs.getDocument({
          url: src,
          cMapUrl: `${base}cmaps/`,
          standardFontDataUrl: `${base}standard_fonts/`,
          wasmUrl: `${base}wasm/`,
          iccUrl: `${base}iccs/`,
        });
        const pdf = await task.promise;
        const sizes: PageSize[] = [];
        for (let number = 1; number <= pdf.numPages; number++) {
          const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 });
          sizes.push({ width, height });
        }
        if (!stopped) setLoaded({ src, pdf, sizes });
      } catch (error) {
        if (stopped) return;
        console.error("[pdf preview]", error);
        setLoaded({ src, pdf: null, sizes: [] });
      }
    })();
    return () => {
      stopped = true;
      void task?.destroy();
    };
  }, [src]);

  return (
    <div
      ref={scroller}
      role="region"
      aria-label={title}
      tabIndex={0}
      data-pdf-preview={current ? (current.pdf ? "ready" : "failed") : "loading"}
      className={`${short ? "h-[60vh]" : "h-[70vh]"} w-full space-y-2 overflow-y-auto rounded bg-neutral-200 p-2`}
    >
      {!current && <p className="p-4 text-center text-sm text-neutral-600">Loading the preview…</p>}
      {current && !current.pdf && (
        <p className="p-4 text-center text-sm text-neutral-800">
          The preview can&apos;t be shown here.{" "}
          <a href={src} target="_blank" rel="noopener noreferrer" className="underline">
            Open the file
          </a>{" "}
          to read it.
        </p>
      )}
      {pdf && current.sizes.map((size, index) => <Page key={index} pdf={pdf} number={index + 1} of={current.sizes.length} size={size} scroller={scroller} />)}
    </div>
  );
}

type PageSize = { width: number; height: number };
/** What came of loading `src`; `pdf` is null when it couldn't be read. */
type Loaded = { src: string; pdf: PDFDocumentProxy | null; sizes: PageSize[] };

/** Wide enough that a receipt's small print stays sharp when a phone zooms in on it. */
const MIN_PIXEL_WIDTH = 1600;
/** Per page. Phones give a tab only so much canvas memory. */
const MAX_PIXELS = 5_000_000;

/**
 * One page, holding its place at the page's shape. It is drawn when it comes
 * near the visible part of the box and let go when it leaves, so a packet with
 * many receipts doesn't hold every page in memory at once.
 */
function Page({ pdf, number, of, size, scroller }: { pdf: PDFDocumentProxy; number: number; of: number; size: PageSize; scroller: RefObject<HTMLDivElement | null> }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { root: scroller.current, rootMargin: "100% 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scroller]);

  useEffect(() => {
    const el = canvas.current;
    if (!near || !el) return;
    let stopped = false;
    let task: RenderTask | undefined;
    (async () => {
      try {
        const page = await pdf.getPage(number);
        if (stopped) return;
        const shown = (holder.current?.clientWidth || size.width) * (window.devicePixelRatio || 1);
        const scale = Math.min(Math.max(shown, MIN_PIXEL_WIDTH) / size.width, Math.sqrt(MAX_PIXELS / (size.width * size.height)));
        const viewport = page.getViewport({ scale });
        el.width = Math.floor(viewport.width);
        el.height = Math.floor(viewport.height);
        task = page.render({ canvas: el, viewport });
        await task.promise;
        if (stopped) return;
        el.dataset.drawn = "true";
        page.cleanup();
      } catch (error) {
        if (stopped) return;
        console.error(`[pdf preview] page ${number}`, error);
        setFailed(true);
      }
    })();
    return () => {
      stopped = true;
      task?.cancel();
      // A canvas with no area holds no memory.
      el.width = 0;
      el.height = 0;
      delete el.dataset.drawn;
    };
  }, [near, pdf, number, size]);

  return (
    <div ref={holder} className="relative mx-auto bg-white shadow" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      <canvas ref={canvas} role="img" aria-label={`Page ${number} of ${of}`} className="block h-full w-full" />
      {failed && <p className="absolute inset-0 p-4 text-center text-sm text-neutral-800">Page {number} can&apos;t be shown here. Use the link below to open the file.</p>}
    </div>
  );
}
