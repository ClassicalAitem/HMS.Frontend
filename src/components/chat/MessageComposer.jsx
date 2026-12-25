import React, { useLayoutEffect } from "react";
import { FaPaperPlane, FaPencilAlt, FaReply, FaTimes } from "react-icons/fa";
import { readableRole } from "@/utils/chatView";
import PatientTagSelector from "./PatientTagSelector";

const Banner = ({ icon: Icon, title, text, onClose, closeLabel }) => (
  <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-primary bg-base-200 px-3 py-1.5 text-sm">
    <Icon className="shrink-0 text-xs text-primary" />
    <p className="min-w-0 flex-1 truncate text-base-content/70">
      <span className="font-semibold capitalize text-base-content">{title}</span> {text}
    </p>
    <button type="button" onClick={onClose} className="btn btn-ghost btn-circle btn-xs" aria-label={closeLabel}>
      <FaTimes />
    </button>
  </div>
);

const MessageComposer = ({
  readOnly,
  readOnlyText = "Only management can post here.",
  value,
  onChange,
  onKeyDown,
  onSubmit,
  sending,
  inputRef,
  replyingTo,
  onCancelReply,
  editingMessage,
  onCancelEdit,
  selectedPatient,
  onSelectPatient,
  members,
  mentionOpen,
  mentionQuery,
  onSelectMention,
}) => {
  // Grows with the text, also when the text is set by "Edit" or cleared after sending
  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 128)}px`;
  }, [value, inputRef]);

  if (readOnly) {
    return (
      <p className="shrink-0 border-t border-base-300 bg-base-100 px-4 py-4 text-center text-sm text-base-content/60">
        {readOnlyText}
      </p>
    );
  }

  const matches = mentionOpen
    ? members
        .filter(
          (m) =>
            !mentionQuery ||
            m.name?.toLowerCase().includes(mentionQuery) ||
            m.username?.toLowerCase().includes(mentionQuery)
        )
        .slice(0, 8)
    : [];

  return (
    <form onSubmit={onSubmit} className="relative shrink-0 border-t border-base-300 bg-base-100 p-3">
      {matches.length > 0 && (
        <div className="absolute inset-x-3 bottom-full z-20 mb-2 max-h-56 overflow-y-auto rounded-xl border border-base-300 bg-base-100 p-1.5 shadow-lg">
          {matches.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMention(m)}
              className="flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-base-200"
            >
              <span className="truncate font-medium capitalize">{m.name}</span>
              <span className="shrink-0 text-xs text-base-content/60">{readableRole(m.role)}</span>
            </button>
          ))}
        </div>
      )}

      {replyingTo && (
        <Banner
          icon={FaReply}
          title={replyingTo.senderName}
          text={replyingTo.content}
          onClose={onCancelReply}
          closeLabel="Cancel reply"
        />
      )}
      {editingMessage && (
        <Banner
          icon={FaPencilAlt}
          title="Editing"
          text={editingMessage.content}
          onClose={onCancelEdit}
          closeLabel="Cancel edit"
        />
      )}

      <div className="rounded-xl border border-base-300 bg-base-100 focus-within:border-primary">
        <textarea
          ref={inputRef}
          rows={1}
          placeholder="Write a message"
          aria-label="Write a message"
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          className="block max-h-32 w-full resize-none bg-transparent px-3.5 pb-1 pt-2.5 text-sm outline-none focus-visible:outline-none"
        />
        <div className="flex items-center justify-between gap-2 p-1.5">
          <PatientTagSelector selectedPatient={selectedPatient} onSelectPatient={onSelectPatient} />
          <button type="submit" disabled={!value.trim() || sending} className="btn btn-primary btn-sm shrink-0">
            {sending ? (
              <span className="loading loading-spinner loading-xs" />
            ) : editingMessage ? (
              "Save"
            ) : (
              <>
                <FaPaperPlane className="text-xs" /> Send
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};

export default MessageComposer;
