import toast from "react-hot-toast";
import { FiMessageSquare, FiX } from "react-icons/fi";
import { openChat } from "@/utils/openChat";

const SHOW_MS = 7000;

/** Says who wrote and what. A chat keeps one pop-up, so a busy group never fills the screen. */
export const showChatToast = ({ message, conversation, isMention }) => {
  const conversationId = conversation?.id || message.conversationId;
  const id = `chat-${conversationId}`;
  const isGroup = conversation?.type && conversation.type !== "direct";
  const sender = message.senderName || "New message";

  toast.custom(
    (t) => (
      <div
        role="status"
        className={`flex w-80 max-w-[calc(100vw-2rem)] items-start gap-1 rounded-xl border border-base-300 bg-base-100 p-2 text-base-content shadow-lg transition-opacity ${t.visible ? "opacity-100" : "opacity-0"}`}
      >
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg p-1.5 text-left hover:bg-base-200"
          onClick={() => {
            toast.dismiss(id);
            openChat(conversationId);
          }}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <FiMessageSquare />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold">
              <span className="capitalize">{sender}</span>{isMention && " mentioned you"}
            </span>
            {isGroup && conversation.title && (
              <span className="block truncate text-xs text-base-content/60">{conversation.title}</span>
            )}
            <span className="line-clamp-2 break-words text-sm text-base-content/80">{message.content}</span>
          </span>
        </button>
        <button type="button" className="btn btn-ghost btn-xs btn-circle" aria-label="Close" onClick={() => toast.dismiss(id)}>
          <FiX />
        </button>
      </div>
    ),
    { id, duration: SHOW_MS }
  );
};
