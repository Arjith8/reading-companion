"use client";

import { profileStorage } from "@/lib/profile";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { addReadingTime, localDay } from "@/lib/returnVisit";
import type { Book } from "@/lib/book";
import { readingData, saveReading, type Position } from "@/lib/reading";
import { creditReading, DEFAULT_MARKER, PAGE_GAP, geometry, locate, resume, sustainedReading } from "@/lib/readerProgress";
import { loadProgress, markChapterStatus } from "@/lib/storage";
import type { ChapterStatus } from "@/lib/types";

export function useReadingTracker(book: Book, start: Position, count: number | undefined, positionRef: RefObject<Position>, preview: boolean) {
  const pane = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const previousStart = useRef<Position | undefined>(undefined);
  const [zoom, setZoom] = useState(start.zoom ?? 100);
  const [marker, setMarker] = useState(start.marker ?? DEFAULT_MARKER);
  const [location, setLocation] = useState({ page: start.page, end: false, y: marker });
  const [status, setStatus] = useState<ChapterStatus>(() =>
    loadProgress(book.id, book.parts).flatMap((part) => part.chapters)
      .find((chapter) => chapter.id === start.chapter)?.status ?? "not-started"
  );
  const [warning, setWarning] = useState(false);
  const chapter = start.chapter;

  useLayoutEffect(() => {
    const viewport = pane.current;
    const stack = pages.current;
    const spacer = tail.current;
    if (!viewport || !stack || !spacer || !count) return;
    const pageCount = count;

    const key = `pace:${chapter}` as const;
    const dwell = readingData<number[]>(book, key, []);
    let dirty = false;
    const cached = readingData<Position | null>(book, "position", null);
    let moved = !cached || (previousStart.current !== start && (
      cached.chapter !== chapter || cached.page !== start.page || Math.abs(cached.offset - start.offset) > 0.0005
    ));
    const pending = new Map<number, number>();
    let readingDate = new Date();
    let lastInput = performance.now();
    let lastTick = lastInput;
    let timer: ReturnType<typeof setTimeout>;
    let layout: ReturnType<typeof geometry>;
    let measuredWidth = 0;
    let resizeFrame = 0;
    // Returning to a missed page after a scan still counts as having reached the end.
    let reachedEnd = loadProgress(book.id, book.parts).flatMap((part) => part.chapters)
      .some((item) => item.id === chapter && item.status === "quick-scan");
    let lastWrite = 0;
    let read = sustainedReading(dwell, pageCount);

    function flushPages() {
      if (!pending.size) return;
      try {
        let changed = false;
        for (const [page, seconds] of pending) {
          const id = [book.id, chapter, page].join(":");
          if (addReadingTime(profileStorage, readingDate, seconds, id)) changed = true;
        }
        if (changed) window.dispatchEvent(new Event("reading-goal"));
      } catch {
        setWarning(true);
      }
      pending.clear();
    }

    const persist = () => {
      if (preview) return;
      flushPages();
      lastWrite = performance.now();
      if (moved && !saveReading(book, "position", positionRef.current)) setWarning(true);
      moved = false;
      if (dirty) {
        if (!saveReading(book, key, dwell)) setWarning(true);
        dirty = false;
      }
      const result = !reachedEnd ? "in-progress" : read ? "completed" : "quick-scan";
      markChapterStatus(book.id, chapter, result, true);
      setStatus((previous) => {
        if (previous === "completed" || (previous === "quick-scan" && !reachedEnd)) return previous;
        return result;
      });
    };

    function move() {
      if (!viewport?.clientHeight || !layout) return;
      const { page, offset, markerY, end } = locate(layout, viewport.scrollTop, pageCount);
      reachedEnd ||= end;
      const previous = positionRef.current;
      moved ||= previous.chapter !== chapter || previous.page !== page ||
        Math.abs(previous.offset - offset) > 0.0005 || previous.zoom !== zoom || previous.marker !== marker || !!previous.end !== end;
      positionRef.current = { chapter, page, offset, marker, end, zoom };
      const y = markerY / layout.height;
      setLocation((prev) => prev.page === page && prev.end === end && prev.y === y ? prev : { page, end, y });
      clearTimeout(timer);
      if (end) persist();
      else timer = setTimeout(persist, 150);
    }

    function measure() {
      if (!viewport?.clientHeight || !stack || !spacer) return;
      const height = stack.firstElementChild?.getBoundingClientRect().height;
      if (!height) return;
      const resizeAtEnd = positionRef.current.end && measuredWidth > 0
        && (viewport.clientWidth !== measuredWidth || viewport.clientHeight !== layout.height);
      measuredWidth = viewport.clientWidth;
      layout = geometry(viewport.clientHeight, stack.getBoundingClientRect().height, height + PAGE_GAP, marker);
      stack.style.top = -layout.pin + "px";
      spacer.style.height = layout.spacerHeight + "px";
      // Dragging changes which line is tracked, without moving the paper.
      if (positionRef.current.marker == null || positionRef.current.marker === marker) {
        viewport.scrollTop = resume(layout, positionRef.current);
      } else if (viewport.scrollTop > layout.pin) {
        viewport.scrollTop = layout.pin;
      }
      move();
      // Split panels can settle over multiple frames. Keep the final marker
      // pinned until both the new width and scroll range have settled.
      if (resizeAtEnd) {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          viewport.scrollTop = layout.end;
          move();
        });
      }
    }

    const activity = () => { lastInput = performance.now(); };
    const scroll = () => {
      // When opening chat narrows the paper, the browser can clamp scrollTop
      // before ResizeObserver runs. Resume from the last measured line first.
      if (resizeFrame || viewport.clientWidth !== measuredWidth || viewport.clientHeight !== layout.height) return;
      activity();
      move();
    };
    const resetClock = () => {
      lastTick = performance.now();
      if (document.hidden) persist();
      else activity();
    };
    function tick() {
      if (preview) return;
      const now = performance.now();
      const seconds = Math.min(1, (now - lastTick) / 1000);
      lastTick = now;
      if (!layout || !stack || !viewport?.clientHeight || document.hidden || !document.hasFocus()
        || now - lastInput > 120000 || document.querySelector("dialog[open], #reader-chat:focus-within")) return;
      const loaded = new Set(Array.from(
        stack.querySelectorAll<HTMLElement>("[data-page][data-loaded]"),
        (page) => Number(page.dataset.page),
      ));
      if (!loaded.size) return;
      const today = new Date();
      if (localDay(today) !== localDay(readingDate)) {
        flushPages();
        readingDate = today;
      }
      const page = positionRef.current.page;
      if (loaded.has(page)) pending.set(page, (pending.get(page) ?? 0) + seconds);
      if (read) {
        if (now - lastWrite >= 5000) persist();
        return;
      }
      creditReading(dwell, layout, viewport.scrollTop, loaded, seconds);
      dirty = true;
      read = sustainedReading(dwell, pageCount);
      if (read || now - lastWrite >= 5000) persist();
    }

    if (previousStart.current !== start) {
      previousStart.current = start;
      positionRef.current = start;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stack);
    observer.observe(viewport);
    const interval = setInterval(tick, 500);
    viewport.addEventListener("scroll", scroll);
    viewport.addEventListener("pointerdown", activity);
    document.addEventListener("visibilitychange", resetClock);
    window.addEventListener("pagehide", persist);
    return () => {
      cancelAnimationFrame(resizeFrame);
      clearInterval(interval);
      clearTimeout(timer);
      persist();
      observer.disconnect();
      viewport.removeEventListener("scroll", scroll);
      viewport.removeEventListener("pointerdown", activity);
      document.removeEventListener("visibilitychange", resetClock);
      window.removeEventListener("pagehide", persist);
    };
  }, [count, book, chapter, start, marker, zoom, positionRef, preview]);

  return { pane, pages, tail, location, status, warning, zoom, setZoom, marker, setMarker };
}
