import ReaderDialog from "@/components/ui/ReaderDialog";
import { useState } from "react";
import { TrashIcon } from "@/components/ui/icons";
import type { Conversation } from "@/lib/types";

interface Props {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const messageLabel = (count: number) => (count === 1 ? "1 message" : `${count} messages`);

export default function HistoryList({ conversations, activeId, onSelect, onDelete }: Props) {
  if (conversations.length === 0) {
    return (
      <p className="px-2 py-8 text-center text-sm text-zinc-500">No conversations yet.</p>
    );
  }

  return (
    <ul className="space-y-1">
      {conversations.map((conversation) => {
        const active = conversation.id === activeId;
        return (
          <li
            key={conversation.id}
            className={`group flex items-center rounded-lg transition-colors ${
              active
                ? "bg-zinc-100 dark:bg-zinc-800"
                : "hover:bg-zinc-50 dark:hover:bg-zinc-950"
            }`}
          >
            <button
              onClick={() => onSelect(conversation.id)}
              aria-current={active ? "true" : undefined}
              className="min-w-0 flex-1 rounded-lg py-2.5 pl-3 pr-1 text-left"
            >
              <span className="block truncate text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {conversation.title}
              </span>
              <span className="mt-0.5 block truncate text-xs text-zinc-500">
                {conversation.meta} · {messageLabel(conversation.messages.length)}
              </span>
            </button>
            <DeleteChat conversation={conversation} onDelete={onDelete} />
          </li>
        );
      })}
    </ul>
  );
}

function DeleteChat({ conversation, onDelete }: Pick<Props, "onDelete"> & { conversation: Conversation }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        aria-label={`Delete chat: ${conversation.title}`}
        title="Delete chat"
        onClick={() => setOpen(true)}
        className="mr-1 rounded-lg p-2.5 text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400"
      >
        <TrashIcon className="h-4 w-4" />
      </button>
      {open && (
        <ReaderDialog kind="delete" title="Delete chat?" close={() => setOpen(false)}>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            This will permanently delete “<span className="wrap-anywhere">{conversation.title}</span>”
            and all its messages from this browser.
          </p>
          <div className="mt-6 flex justify-end gap-2 text-sm font-medium">
            <button onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              Cancel
            </button>
            <button
              onClick={() => { setOpen(false); onDelete(conversation.id); }}
              className="rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700"
            >
              Delete chat
            </button>
          </div>
        </ReaderDialog>
      )}
    </>
  );
}
