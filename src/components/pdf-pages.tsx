"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Draws every page of a PDF onto canvases, like sheets of paper, so the page view looks the same in
 * any browser (the built-in PDF viewers differ a lot, and phones often show only page one).
 * `src` should change whenever the document does, so the pages are redrawn.
 */
export function PdfPages({ src, label }: { src: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; pages: number; message?: string }>({ status: "loading", pages: 0 });

  useEffect(() => {
    let cancelled = false;
    const el = box.current;
    if (!el) return;
    (async () => {
      setState((s) => ({ ...s, status: "loading" }));
      try {
        const r = await fetch(src, { cache: "no-store" });
        if (!r.ok) throw new Error((await r.text()) || `Couldn't load the PDF (${r.status})`);
        const data = new Uint8Array(await r.arrayBuffer());
        const { getDocumentProxy } = await import("unpdf");
        const pdf = await getDocumentProxy(data);
        const width = el.clientWidth || 600;
        const canvases: HTMLCanvasElement[] = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const scale = width / base.width;
          const ratio = window.devicePixelRatio || 1;
          const viewport = page.getViewport({ scale: scale * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${label}, page ${n} of ${pdf.numPages}`);
          canvas.dataset.testid = "pdf-page";
          canvas.className = "block rounded-sm bg-white shadow-md ring-1 ring-black/5";
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport, canvas }).promise;
          canvases.push(canvas);
          if (cancelled) return;
        }
        if (cancelled) return;
        el.replaceChildren(...canvases);
        setState({ status: "ready", pages: pdf.numPages });
      } catch (e) {
        if (!cancelled) setState({ status: "error", pages: 0, message: (e as Error).message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, label]);

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted-foreground" aria-live="polite">
        {state.status === "loading" && "Drawing pages…"}
        {state.status === "ready" && `${state.pages} ${state.pages === 1 ? "page" : "pages"}`}
        {state.status === "error" && <span className="text-red-700">{state.message}</span>}
      </div>
      <div ref={box} className="space-y-4" aria-label={label} />
    </div>
  );
}
