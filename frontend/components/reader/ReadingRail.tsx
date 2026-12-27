"use client";

import type { PointerEvent } from "react";

interface Props {
  y: number;
  onMove: (value: number) => void;
}

const min = 0.04;
const max = 0.94;

export default function ReadingRail({ y, onMove }: Props) {
  function move(value: number) {
    onMove(Math.max(min, Math.min(max, value)));
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    move((event.clientY - rect.top) / rect.height);
  }

  return (
    <div
      role="slider"
      aria-label="Reading line"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(y * 100)}
      aria-valuetext={`${Math.round(y * 100)}% down the reading area`}
      title="Drag the red marker to the line where you usually read. Use ↑ or ↓ to adjust."
      tabIndex={0}
      className="absolute inset-y-2 right-0 z-10 w-9 touch-none cursor-ns-resize select-none rounded-sm outline-offset-[-3px] focus-visible:outline-2 focus-visible:outline-red-500"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });
        drag(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) drag(event);
      }}
      onKeyDown={(event) => {
        const keys: Record<string, number> = {
          ArrowUp: y - 0.01, ArrowDown: y + 0.01, Home: min, End: max,
        };
        if (event.key in keys) {
          event.preventDefault();
          move(keys[event.key]);
        }
      }}
    >
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-zinc-400/80 dark:bg-zinc-500" />
      <div className="pointer-events-none absolute left-1/2 top-0 w-px bg-red-500/70" style={{ height: y * 100 + "%" }} />
      <div
        className="pointer-events-none absolute inset-x-1 -translate-y-1/2 rounded-full bg-red-600 py-0.5 shadow-sm dark:bg-red-500"
        style={{ top: y * 100 + "%" }}
      />
    </div>
  );
}
