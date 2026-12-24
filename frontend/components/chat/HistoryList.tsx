import type { Conversation } from "@/lib/types";

interface Props {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
}

const messageLabel = (count: number) => (count === 1 ? "1 message" : `${count} messages`);

export default function HistoryList({ conversations, activeId, onSelect }: Props) {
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
          <li key={conversation.id}>
            <button
              onClick={() => onSelect(conversation.id)}
              className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                active
                  ? "bg-zinc-100 dark:bg-zinc-800"
                  : "hover:bg-zinc-50 dark:hover:bg-zinc-950"
              }`}
            >
              <span className="block truncate text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {conversation.title}
              </span>
              <span className="mt-0.5 block truncate text-xs text-zinc-500">
                {conversation.meta} · {messageLabel(conversation.messages.length)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
