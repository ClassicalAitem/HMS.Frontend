import React from "react";
import { FaBullhorn, FaPlus, FaUserPlus, FaUsers } from "react-icons/fa";
import { formatListTime, getConvTitle, isGroupChat } from "@/utils/chatView";

export const ChatAvatar = ({ conv, className = "h-10 w-10" }) => (
  <span
    className={`flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary ${className}`}
    aria-hidden="true"
  >
    {conv?.type === "broadcast" ? (
      <FaBullhorn />
    ) : isGroupChat(conv) ? (
      <FaUsers />
    ) : (
      getConvTitle(conv).charAt(0).toUpperCase()
    )}
  </span>
);

/** "New chat" for staff; a short menu for people who can also make groups and broadcasts. */
export const NewChatButton = ({ canDirect, canManage, onNewChat, onNewGroup, onBroadcast }) => {
  const pick = (action) => () => {
    document.activeElement?.blur();
    action();
  };
  // Every staff member can start a group chat. Direct chats are hidden for roles
  // that cannot DM, and broadcasts stay limited to privileged roles.
  return (
    <div className="dropdown dropdown-end">
      <button type="button" tabIndex={0} className="btn btn-primary btn-sm" aria-haspopup="menu">
        <FaPlus className="text-xs" /> New
      </button>
      <ul
        tabIndex={0}
        className="menu dropdown-content z-20 mt-1 w-52 rounded-xl border border-base-300 bg-base-100 p-1.5 text-sm shadow-lg"
      >
        {canDirect && (
          <li>
            <button type="button" onClick={pick(onNewChat)}>
              <FaUserPlus className="text-base-content/60" /> Direct chat
            </button>
          </li>
        )}
        <li>
          <button type="button" onClick={pick(onNewGroup)}>
            <FaUsers className="text-base-content/60" /> Group chat
          </button>
        </li>
        {canManage && (
          <li>
            <button type="button" onClick={pick(onBroadcast)}>
              <FaBullhorn className="text-base-content/60" /> Broadcast
            </button>
          </li>
        )}
      </ul>
    </div>
  );
};

const TABS = [
  { id: "all", label: "All" },
  { id: "roles", label: "Groups" },
  { id: "direct", label: "Direct" },
  { id: "broadcast", label: "Broadcasts" },
];

const ConversationRow = ({ conv, isSelected, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(conv)}
    aria-current={isSelected || undefined}
    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
      isSelected ? "bg-primary/10" : "hover:bg-base-200"
    }`}
  >
    <ChatAvatar conv={conv} />
    <span className="min-w-0 flex-1">
      <span className="flex items-baseline justify-between gap-2">
        <span className={`truncate text-sm text-base-content ${conv.isUnread ? "font-semibold" : "font-medium"} ${
            conv.type === "direct" ? "capitalize" : ""
          }`}>
          {getConvTitle(conv)}
        </span>
        <span className={`shrink-0 text-xs ${conv.isUnread ? "font-medium text-primary" : "text-base-content/60"}`}>
          {formatListTime(conv.lastMessageAt)}
        </span>
      </span>
      <span className="mt-0.5 flex items-center justify-between gap-2">
        <span className={`truncate text-sm ${conv.isUnread ? "text-base-content" : "text-base-content/60"}`}>
          {conv.lastSenderName && conv.type !== "direct" && (
            <span className="capitalize">{conv.lastSenderName}: </span>
          )}
          {conv.lastMessageText || "No messages yet"}
        </span>
        {conv.isUnread && (
          <span className="relative h-2.5 w-2.5 shrink-0 rounded-full bg-primary">
            <span className="sr-only">Unread</span>
          </span>
        )}
      </span>
    </span>
  </button>
);

const ConversationList = ({
  conversations,
  selectedId,
  loading,
  activeTab,
  onTabChange,
  onSelect,
  canDirect,
  hasDirect = false,
  onNewChat,
  isSearching = false,
}) => (
  <>
    <div className="flex shrink-0 border-b border-base-300 px-2" role="tablist" aria-label="Chat types">
      {TABS.filter((tab) => canDirect || hasDirect || tab.id !== "direct").map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`-mb-px flex-1 whitespace-nowrap border-b-2 px-1 py-2.5 text-sm transition-colors ${
            activeTab === tab.id
              ? "border-primary font-semibold text-primary"
              : "border-transparent text-base-content/60 hover:text-base-content"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>

    <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
      {loading ? (
        <div className="space-y-1" aria-label="Loading chats">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="flex items-center gap-3 px-3 py-2.5">
              <div className="skeleton h-10 w-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 w-1/2" />
                <div className="skeleton h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-base-content/60">
          <p>{isSearching ? "No chats match your search." : "No chats here yet."}</p>
          {canDirect && (
            <button type="button" onClick={onNewChat} className="mt-2 font-medium text-primary hover:underline">
              Start a new chat
            </button>
          )}
        </div>
      ) : (
        conversations.map((conv) => (
          <ConversationRow key={conv.id} conv={conv} isSelected={conv.id === selectedId} onSelect={onSelect} />
        ))
      )}
    </div>
  </>
);

export default ConversationList;
