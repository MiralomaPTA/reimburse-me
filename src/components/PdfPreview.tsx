"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, PDFWorker, RenderTask, TextLayer } from "pdfjs-dist";

/**
 * Shows a PDF by drawing its pages with pdf.js, in a box that scrolls.
 *
 * A PDF in an <iframe> only works where the browser has a viewer it will put
 * inside a page. Phones mostly don't: Firefox for Android offers a download,
 * Chrome for Android shows nothing, and Safari on iOS shows the first page
 * only. People check a packet here before they sign it, so every browser has
 * to show all of it.
 *
 * Each page is a picture with its text laid over it, invisible, in the same
 * places (pdf.js's text layer). That text is what screen readers read, what
 * find-in-page finds, and what a long press selects.
 *
 * The worker and the fonts pdf.js fetches are in public/pdfjs, put there by
 * scripts/copy-pdfjs.mjs. The text layer's styles are in globals.css.
 */
export function PdfPreview({ src, title, short = false }: { src: string; title: string; short?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const current = loaded?.src === src ? loaded : null;
  const pdf = current?.pdf;

  useEffect(() => {
    let stopped = false;
    let task: PDFDocumentLoadingTask | undefined;
    let worker: PDFWorker | undefined;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        if (stopped) return;
        const base = `/pdfjs/${pdfjs.version}/`;
        worker = takeWorker(pdfjs);
        task = pdfjs.getDocument({
          url: src,
          worker,
          cMapUrl: `${base}cmaps/`,
          standardFontDataUrl: `${base}standard_fonts/`,
          wasmUrl: `${base}wasm/`,
          iccUrl: `${base}iccs/`,
        });
        const pdf = await task.promise;
        // A page that can't be read gets a Letter-size place, and says so itself when it comes to be drawn.
        const sizes = await Promise.all(
          Array.from({ length: pdf.numPages }, (_, i) =>
            pdf.getPage(i + 1).then(
              (page) => {
                const { width, height } = page.getViewport({ scale: 1 });
                return { width, height };
              },
              () => LETTER,
            ),
          ),
        );
        if (!stopped) setLoaded({ src, pdf, sizes });
      } catch (error) {
        if (stopped) return;
        console.error("[pdf preview]", error);
        setLoaded({ src, pdf: null, sizes: [] });
      }
    })();
    return () => {
      stopped = true;
      // The shared worker goes only once this document has let go of it.
      const done = task ? task.destroy() : Promise.resolve();
      done.catch(() => {}).finally(() => worker && releaseWorker(worker));
    };
  }, [src]);

  return (
    <div
      ref={scroller}
      role="region"
      aria-label={title}
      aria-busy={!current}
      tabIndex={0}
      data-pdf-preview={current ? (current.pdf ? "ready" : "failed") : "loading"}
      className={`${short ? "h-[60vh]" : "h-[70vh]"} w-full space-y-2 overflow-y-auto rounded bg-neutral-200 p-2`}
    >
      {!current && (
        <p role="status" className="p-4 text-center text-sm text-neutral-600">
          Loading the preview…
        </p>
      )}
      {current && !current.pdf && (
        <p role="status" className="p-4 text-center text-sm text-neutral-800">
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
type Pdfjs = Awaited<ReturnType<typeof loadPdfjs>>;

/** US Letter in PDF points. */
const LETTER: PageSize = { width: 612, height: 792 };
/** Wide enough that a receipt's small print stays sharp when a phone zooms in on it. */
const MIN_PIXEL_WIDTH = 1600;
/** Per page. Phones give a tab only so much canvas memory. */
const MAX_PIXELS = 5_000_000;

/** The legacy build runs on the older phones the current one leaves out. */
async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = `/pdfjs/${pdfjs.version}/pdf.worker.min.mjs`;
  return pdfjs;
}

/**
 * One pdf.js worker for every preview on the page (the check signers' page
 * shows two), so a phone parses the worker's script and keeps its memory once.
 * It is stopped when the last preview using it goes away.
 */
let shared: { worker: PDFWorker; users: number } | null = null;

function takeWorker(pdfjs: Pdfjs): PDFWorker {
  shared ??= { worker: new pdfjs.PDFWorker(), users: 0 };
  shared.users++;
  return shared.worker;
}

function releaseWorker(worker: PDFWorker) {
  if (shared?.worker !== worker) return;
  shared.users--;
  if (shared.users > 0) return;
  shared.worker.destroy();
  shared = null;
}

/**
 * One page, holding its place at the page's shape. The picture is drawn when
 * the page comes near the visible part of the box and let go when it leaves,
 * so a packet with many receipts doesn't hold every picture in memory at once.
 * The text is laid out once and kept, so find-in-page and screen readers reach
 * every page.
 */
function Page({ pdf, number, of, size, scroller }: { pdf: PDFDocumentProxy; number: number; of: number; size: PageSize; scroller: RefObject<HTMLDivElement | null> }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { root: scroller.current, rootMargin: "100% 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scroller]);

  // The text layer's sizes follow --total-scale-factor: CSS pixels per PDF point at the page's width on screen.
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new ResizeObserver(() => el.style.setProperty("--total-scale-factor", String(el.clientWidth / size.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [size]);

  useEffect(() => {
    const el = text.current;
    if (!el) return;
    let stopped = false;
    let layer: TextLayer | undefined;
    (async () => {
      try {
        const [pdfjs, page] = await Promise.all([loadPdfjs(), pdf.getPage(number)]);
        if (stopped) return;
        layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: el, viewport: page.getViewport({ scale: 1 }) });
        await layer.render();
      } catch (error) {
        // The picture still shows; only its text is missing.
        if (!stopped) console.error(`[pdf preview] text of page ${number}`, error);
      }
    })();
    return () => {
      stopped = true;
      layer?.cancel();
      el.replaceChildren();
    };
  }, [pdf, number]);

  useEffect(() => {
    const el = canvas.current;
    if (!near || !el) return;
    let stopped = false;
    let page: PDFPageProxy | undefined;
    let task: RenderTask | undefined;
    (async () => {
      try {
        page = await pdf.getPage(number);
        if (stopped) return;
        setFailed(false);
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
      // A render cancelled partway keeps the page's decoded images until asked to let them go.
      page?.cleanup();
      // A canvas with no area holds no memory. Resizing it here is safe because pages are drawn on
      // this thread: setting GlobalWorkerOptions.rendererSrc would hand the canvas to a worker, and
      // then resizing it would throw.
      el.width = 0;
      el.height = 0;
      delete el.dataset.drawn;
    };
  }, [near, pdf, number, size]);

  return (
    <div ref={holder} role="group" aria-label={`Page ${number} of ${of}`} className="relative mx-auto bg-white shadow" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      <canvas ref={canvas} aria-hidden="true" className="block h-full w-full" />
      <div ref={text} className="textLayer" />
      {failed && (
        <p role="status" className="absolute inset-0 z-10 bg-white p-4 text-center text-sm text-neutral-800">
          Page {number} can&apos;t be shown here. Use the link below to open the file.
        </p>
      )}
    </div>
  );
}
