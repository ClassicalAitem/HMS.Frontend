import React, { useRef, useEffect } from "react";
import { FaPlus } from "react-icons/fa";

export const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏"];

/**
 * Floating Emoji Reaction Picker Popup
 */
export const MessageReactionPicker = ({
  isOpen,
  onClose,
  onSelectEmoji,
  position = "top",
  align = "start",
}) => {
  const pickerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={pickerRef}
      className={`absolute z-20 flex rounded-full border border-base-300 bg-base-100 p-1 shadow-lg ${
        position === "top" ? "bottom-full mb-1" : "top-full mt-1"
      } ${align === "end" ? "right-0" : "left-0"}`}
    >
      {QUICK_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectEmoji(emoji);
            onClose();
          }}
          aria-label={`React with ${emoji}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl transition-colors hover:bg-base-200"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
};

/**
 * Reaction Badges Display under Message Bubble
 */
export const MessageReactionBadges = ({
  reactions = [],
  currentUserId,
  onToggleReaction,
  onOpenPicker,
  align = "start",
}) => {
  if (!Array.isArray(reactions) || reactions.length === 0) return null;

  // Strict one reaction per user deduplication: if a user reacted multiple times, only their latest reaction counts
  const userLatestMap = new Map();
  reactions.forEach((r) => {
    if (!r || !r.emoji) return;
    const uid = r.userId || r.userName || "anonymous";
    userLatestMap.set(uid, r);
  });
  const uniqueReactions = Array.from(userLatestMap.values());

  // Group deduplicated reactions by emoji
  const grouped = {};
  uniqueReactions.forEach((r) => {
    if (!r.emoji) return;
    if (!grouped[r.emoji]) {
      grouped[r.emoji] = {
        emoji: r.emoji,
        count: 0,
        userNames: [],
        hasReacted: false,
      };
    }
    grouped[r.emoji].count += 1;
    if (r.userName) grouped[r.emoji].userNames.push(r.userName);
    if (r.userId === currentUserId) {
      grouped[r.emoji].hasReacted = true;
    }
  });

  const list = Object.values(grouped);
  if (list.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-1 mt-1 ${
        align === "end" ? "justify-end" : "justify-start"
      }`}
    >
      {list.map((group) => {
        const tooltip = group.userNames.join(", ");
        return (
          <button
            key={group.emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleReaction(group.emoji);
            }}
            title={tooltip}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm transition-colors ${
              group.hasReacted
                ? "border-primary bg-primary/10 text-primary"
                : "border-base-300 bg-base-100 text-base-content hover:bg-base-200"
            }`}
          >
            <span>{group.emoji}</span>
            <span className="text-xs font-semibold">{group.count}</span>
          </button>
        );
      })}
      {onOpenPicker && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPicker();
          }}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-base-300 bg-base-100 text-base-content/60 transition-colors hover:bg-base-200"
          title="Add reaction"
          aria-label="Add reaction"
        >
          <FaPlus className="text-xs" />
        </button>
      )}
    </div>
  );
};

export default {
  QUICK_EMOJIS,
  MessageReactionPicker,
  MessageReactionBadges,
};
