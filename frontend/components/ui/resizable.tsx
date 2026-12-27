"use client";

import type { ComponentProps } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";

export function ResizablePanelGroup(props: ComponentProps<typeof Group>) {
  return <Group data-slot="resizable-panel-group" {...props} />;
}

export function ResizablePanel(props: ComponentProps<typeof Panel>) {
  return <Panel data-slot="resizable-panel" {...props} />;
}

export function ResizableHandle({ withHandle, ...props }: ComponentProps<typeof Separator> & { withHandle?: boolean }) {
  return (
    <Separator
      data-slot="resizable-handle"
      className="group relative z-30 flex w-px items-center justify-center bg-zinc-300 outline-none aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full focus-visible:bg-zinc-600 dark:bg-zinc-700 dark:focus-visible:bg-zinc-300"
      {...props}
    >
      {withHandle && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-10 w-1.5 rounded-full bg-zinc-400 transition-colors group-aria-[orientation=horizontal]:rotate-90 group-hover:bg-zinc-600 group-focus-visible:ring-2 group-focus-visible:ring-zinc-500 group-data-[separator=active]:bg-zinc-700 dark:bg-zinc-500 dark:group-hover:bg-zinc-300"
        />
      )}
    </Separator>
  );
}
