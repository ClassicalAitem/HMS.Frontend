import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MESSAGES_PER_LOAD } from "@/utils/chatMessages";
import {
  FaBan,
  FaBullhorn,
  FaCheck,
  FaCheckDouble,
  FaExclamationTriangle,
  FaHospitalUser,
  FaInfoCircle,
  FaPencilAlt,
  FaReply,
  FaSearch,
  FaSmile,
  FaTimes,
  FaTrashAlt,
} from "react-icons/fa";
import {
  continuesPrevious,
  formatDay,
  formatTime,
  isDifferentDay,
  matchesChatSearch,
  readableRole,
  wasReadByOthers,
} from "@/utils/chatView";
import { MessageReactionBadges, MessageReactionPicker } from "./MessageReactions";

const EDIT_LIMIT_MINUTES = 10;

const renderText = (content, highlight, onPrimary) => {
  const query = highlight.trim();
  const escaped = query.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
  return (content || "").split(/(@[a-zA-Z0-9_-]+)/g).map((part, index) => {
    if (part.startsWith("@")) {
      return (
        <span key={index} className={`font-semibold ${onPrimary ? "underline underline-offset-2" : "text-primary"}`}>
          {part}
        </span>
      );
    }
    if (!query) return part;
    return part.split(new RegExp(`(${escaped})`, "gi")).map((piece, pieceIndex) =>
      piece.toLowerCase() === query.toLowerCase() ? (
        <mark key={pieceIndex} className="rounded-sm bg-warning px-0.5 text-warning-content">
          {piece}
        </mark>
      ) : (
        piece
      )
    );
  });
};

const ActionButton = ({ label, icon: Icon, onClick, danger }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className={`flex h-9 w-9 items-center justify-center rounded-full text-base-content/70 transition-colors hover:bg-base-200 ${
      danger ? "hover:text-error" : "hover:text-base-content"
    }`}
  >
    <Icon className="text-sm" />
  </button>
);

const MessageBubble = ({
  msg,
  isMe,
  showName,
  isFollowUp,
  canChange,
  canDelete,
  viewOnly,
  highlight,
  currentUserId,
  actionsOpen,
  onToggleActions,
  pickerOpen,
  onPickerChange,
  onReact,
  onReply,
  onReplyPrivately,
  onEdit,
  onDelete,
  onInfo,
  onRetry,
}) => {
  const isUrgent = msg.messageType === "urgent" && !msg.isDeleted;
  const isAnnouncement = msg.messageType === "announcement" && !msg.isDeleted;
  const onPrimary = isMe && !msg.isDeleted && !isUrgent && !isAnnouncement;
  const isRead = wasReadByOthers(msg, currentUserId);
  const hasActions = !msg.isDeleted && !msg.clientState;
  const act = (action) => () => {
    onToggleActions(false);
    action();
  };

  const look = msg.isDeleted
    ? "border border-base-300 bg-base-200 text-base-content/60"
    : isUrgent
      ? "border border-warning bg-warning/15 text-base-content"
      : isAnnouncement
        ? "border border-info/50 bg-info/10 text-base-content"
        : isMe
          ? "bg-primary text-primary-content"
          : "border border-base-300 bg-base-100 text-base-content";

  return (
    <div className={`flex flex-col ${isMe ? "items-end" : "items-start"} ${isFollowUp ? "mt-1" : "mt-4"}`}>
      {showName && (
        <p className="mb-1 px-1 text-xs text-base-content/60">
          <span className="font-semibold capitalize text-base-content/80">{msg.senderName}</span>
          {msg.senderRole ? `, ${readableRole(msg.senderRole)}` : ""}
        </p>
      )}

      {/* The action buttons float over the thread, so they take no width from the message */}
      <div className="group/msg relative max-w-[85%] sm:max-w-[75%]">
        {hasActions && !pickerOpen && (
          <div
            className={`absolute bottom-full z-10 pb-1 transition-opacity focus-within:visible focus-within:opacity-100 group-hover/msg:visible group-hover/msg:opacity-100 ${
              isMe ? "right-0" : "left-0"
            } ${actionsOpen ? "visible opacity-100" : "invisible opacity-0"}`}
          >
            <div className="flex rounded-full border border-base-300 bg-base-100 p-0.5 shadow-md">
              {!viewOnly && <ActionButton label="React" icon={FaSmile} onClick={act(() => onPickerChange(true))} />}
              {!viewOnly && onReply && <ActionButton label="Reply" icon={FaReply} onClick={act(onReply)} />}
              {isMe && canChange && <ActionButton label="Edit" icon={FaPencilAlt} onClick={act(onEdit)} />}
              <ActionButton label="Seen by" icon={FaInfoCircle} onClick={act(onInfo)} />
              {canDelete && <ActionButton label="Delete" icon={FaTrashAlt} onClick={act(onDelete)} danger />}
            </div>
          </div>
        )}

        <MessageReactionPicker
          isOpen={pickerOpen}
          onClose={() => onPickerChange(false)}
          onSelectEmoji={onReact}
          align={isMe ? "end" : "start"}
        />

        <div
          onClick={() => {
            // Phones have no hover, so a tap shows the buttons there
            if (hasActions && !window.matchMedia("(hover: hover)").matches) onToggleActions(!actionsOpen);
          }}
          className={`rounded-2xl px-3.5 py-2.5 text-sm ${look} ${isMe ? "rounded-br-md" : "rounded-bl-md"}`}
        >
          {isUrgent && (
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <FaExclamationTriangle className="text-warning" /> Urgent
            </p>
          )}
          {isAnnouncement && (
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <FaBullhorn className="text-info" /> Announcement
            </p>
          )}

          {msg.replyToContent && !msg.isDeleted && (
            <div
              className={`mb-2 rounded-lg border-l-2 px-2.5 py-1.5 text-xs ${
                onPrimary ? "border-primary-content bg-primary-content/15" : "border-primary bg-base-content/5"
              }`}
            >
              <p className="font-semibold capitalize">{msg.replyToSenderName || "Staff"}</p>
              <p className="line-clamp-2 break-words opacity-80">{msg.replyToContent}</p>
            </div>
          )}

          {msg.patientRefId && !msg.isDeleted && (
            <p
              className={`mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${
                onPrimary ? "bg-primary-content/15" : "bg-primary/10 text-primary"
              }`}
            >
              <FaHospitalUser className="shrink-0" />
              <span className="break-words">{msg.patientRefId}</span>
            </p>
          )}

          {msg.isDeleted ? (
            <p className="flex items-center gap-1.5 italic">
              <FaBan className="text-xs" /> This message was deleted
            </p>
          ) : (
            <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
              {renderText(msg.content, highlight, onPrimary)}
            </p>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-xs ${
              onPrimary ? "text-primary-content/80" : "text-base-content/60"
            }`}
          >
            {onReplyPrivately && hasActions && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onReplyPrivately();
                }}
                className="mr-auto inline-flex items-center gap-1.5 py-0.5 pr-3 font-medium text-primary hover:underline"
              >
                <FaReply /> Reply privately
              </button>
            )}
            {msg.isEdited && !msg.isDeleted && <span>Edited</span>}
            <span>{formatTime(msg.createdAt)}</span>
            {msg.clientState === "sending" && <span>Sending</span>}
            {isMe && hasActions && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onInfo();
                }}
                title={isRead ? "Read. Click to see who" : "Sent, not read yet"}
                aria-label={isRead ? "Read. Click to see who" : "Sent, not read yet"}
              >
                {isRead ? <FaCheckDouble /> : <FaCheck className="opacity-70" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {msg.clientState === "failed" && (
        <p className="mt-1 px-1 text-xs text-error">
          Not sent.{" "}
          <button type="button" onClick={onRetry} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      <MessageReactionBadges
        reactions={msg.reactions}
        currentUserId={currentUserId}
        onToggleReaction={viewOnly ? () => {} : onReact}
        onOpenPicker={() => !viewOnly && onPickerChange(true)}
        align={isMe ? "end" : "start"}
      />
    </div>
  );
};

export const ChatSearchBar = ({ value, onChange, onClose, messages }) => {
  const found = messages.filter((m) => matchesChatSearch(m, value)).length;
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-base-300 bg-base-100 px-3 py-2">
      <label className="input input-sm flex-1">
        <FaSearch className="text-xs text-base-content/50" />
        <input
          type="search"
          placeholder="Search this chat"
          aria-label="Search this chat"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoFocus
        />
      </label>
      {value.trim() && <span className="shrink-0 text-sm text-base-content/60">{found} found</span>}
      <button type="button" onClick={onClose} className="btn btn-ghost btn-circle btn-sm" aria-label="Close search">
        <FaTimes />
      </button>
    </div>
  );
};

const MessageThread = ({
  conversation,
  messages,
  loading,
  currentUserId,
  isPrivileged,
  canDeleteAny = false,
  onLoadEarlier,
  highlight = "",
  typingUser,
  endRef,
  pickerMessageId,
  onPickerChange,
  onReact,
  onReply,
  onReplyPrivately,
  onEdit,
  onDelete,
  onInfo,
  onRetry,
}) => {
  const [openActionsId, setOpenActionsId] = useState(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [firstEverId, setFirstEverId] = useState(null); // known once the start of the chat is reached
  const [openedFull, setOpenedFull] = useState(false); // stays true when messages are deleted
  const threadRef = useRef(null);
  const fromBottomRef = useRef(null);
  const firstId = messages[0]?.id;
  const isAnnouncements = conversation.type === "broadcast";

  // Stay on the message that was being read when earlier ones are added above it
  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (fromBottomRef.current !== null) thread.scrollTop = thread.scrollHeight - fromBottomRef.current;
    fromBottomRef.current = null;
  }, [firstId]);

  useEffect(() => {
    if (messages.length >= MESSAGES_PER_LOAD) setOpenedFull(true);
  }, [messages.length]);

  const showEarlier = async () => {
    const thread = threadRef.current;
    fromBottomRef.current = thread.scrollHeight - thread.scrollTop;
    setLoadingEarlier(true);
    setFirstEverId(await onLoadEarlier());
    setLoadingEarlier(false);
  };

  return (
    <div ref={threadRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-base-200/60 px-3 pb-4 sm:px-5">
      {loading ? (
        <div className="space-y-4 pt-8" aria-label="Loading messages">
          <div className="skeleton h-14 w-3/5 rounded-2xl" />
          <div className="skeleton ml-auto h-10 w-2/5 rounded-2xl" />
          <div className="skeleton h-20 w-1/2 rounded-2xl" />
        </div>
      ) : messages.length === 0 ? (
        <p className="py-16 text-center text-sm text-base-content/60">No messages yet.</p>
      ) : (
        <>
          {openedFull && firstId !== firstEverId && (
            <div className="pt-4 text-center">
              <button type="button" className="btn btn-outline btn-xs" onClick={showEarlier} disabled={loadingEarlier}>
                {loadingEarlier ? "Loading..." : "Show earlier messages"}
              </button>
            </div>
          )}
          {messages.map((msg, index) => {
            const previous = messages[index - 1];
            const isMe = msg.senderId === currentUserId;
            const newDay = isDifferentDay(previous?.createdAt, msg.createdAt);
            const isFollowUp = !newDay && continuesPrevious(previous, msg);
            const age = (Date.now() - new Date(msg.createdAt).getTime()) / 60000;
            const canChange = age <= EDIT_LIMIT_MINUTES && (isMe || isPrivileged);
            return (
              <React.Fragment key={msg.clientId || msg.id}>
                {newDay && (
                  <p className="pb-2 pt-5 text-center text-xs font-medium text-base-content/60">
                    {formatDay(msg.createdAt)}
                  </p>
                )}
                <MessageBubble
                  msg={msg}
                  isMe={isMe}
                  showName={!isMe && !isFollowUp && (conversation.type !== "direct" || conversation.isObserving)}
                  viewOnly={conversation.isObserving}
                  isFollowUp={isFollowUp}
                  canChange={canChange}
                  canDelete={canDeleteAny || (canChange && !conversation.isObserving)}
                  highlight={highlight}
                  currentUserId={currentUserId}
                  actionsOpen={openActionsId === msg.id}
                  onToggleActions={(open) => setOpenActionsId(open ? msg.id : null)}
                  pickerOpen={pickerMessageId === msg.id}
                  onPickerChange={(open) => onPickerChange(open ? msg.id : null)}
                  onReact={(emoji) => onReact(msg.id, emoji)}
                  // Only management can post under an announcement; everyone else answers the sender in private
                  onReply={isAnnouncements && !isPrivileged ? null : () => onReply(msg)}
                  onReplyPrivately={isAnnouncements && !isMe && !conversation.isObserving ? () => onReplyPrivately(msg) : null}
                  onEdit={() => onEdit(msg)}
                  onDelete={() => onDelete(msg.id)}
                  onInfo={() => onInfo(msg)}
                  onRetry={() => onRetry(msg)}
                />
              </React.Fragment>
            );
          })}
        </>
      )}
      {typingUser && <p className="mt-3 px-1 text-sm text-base-content/60">{typingUser} is typing...</p>}
      <div ref={endRef} />
    </div>
  );
};

export default MessageThread;
