import { useEffect, useCallback, useRef } from "react";
import { useAppSelector } from "@/store/hooks";
import { connectSocket, getSocket } from "@/services/socket";
import chatAPI from "@/services/api/chatAPI";
import { showChatToast } from "@/components/chat/chatToast";
import { isChatOnScreen } from "@/utils/openChat";
import { setUnreadChats, useShell } from "@/components/common/shell/shellStore";

// Play a clear, audible two-note "ti-tick" alert for incoming messages
const playNotificationSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;

    // Master gain keeps the overall level loud but safely below clipping
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.55, now);
    master.connect(ctx.destination);

    // Two quick rising notes so the alert cuts through and is easy to notice
    const notes = [
      { freq: 880, start: 0, dur: 0.12 }, // A5
      { freq: 1174.66, start: 0.11, dur: 0.2 }, // D6
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle"; // richer/brighter than a plain sine
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.6, now + start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });

    // Release the AudioContext so repeated messages never hit the browser's
    // concurrent-context limit and go silent.
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // AudioContext blocked or not supported
  }
};

export const useChatSocket = () => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const unreadCount = useShell("unreadChats");
  const seenMessagesRef = useRef(new Set());

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await chatAPI.getUnreadSummary();
      const count = res?.data?.unreadConversationsCount || 0;
      setUnreadChats(count);
    } catch {
      // Ignore background fetch failure
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const role = (user.role || user.accountType || "").toLowerCase().trim().replace(/_/g, "-");
    const userId = user.id || user._id;

    if (!userId) return;

    // Connect and register
    connectSocket({ userId, role });
    refreshUnreadCount();

    const socket = getSocket();

    let readTimer;
    const handleNewMessage = (payload) => {
      const msg = payload?.message;
      const convId = payload?.conversation?.id || msg?.conversationId;

      // The same message can arrive for the chat, the person and the department
      if (msg?.id) {
        const seen = seenMessagesRef.current;
        if (seen.has(msg.id)) return;
        seen.add(msg.id);
        if (seen.size > 500) seen.delete(seen.values().next().value);
      }

      // A chat that is on screen needs no sound, number or pop-up
      if (msg && msg.senderId !== userId && !isChatOnScreen(convId)) {
        const isMention = Array.isArray(msg.mentions) && msg.mentions.includes(userId);
        playNotificationSound();
        showChatToast({ message: msg, conversation: payload.conversation, isMention });
        // The number is of chats, not messages, so ask again instead of adding one
        handleChatRead();
      }

      // Dispatch global DOM event so active views can update seamlessly
      window.dispatchEvent(
        new CustomEvent("hms:chat-new-message", { detail: payload })
      );
    };

    const handleMessageEdited = (payload) => {
      window.dispatchEvent(
        new CustomEvent("hms:chat-message-edited", { detail: payload })
      );
    };

    const handleMessageDeleted = (payload) => {
      window.dispatchEvent(
        new CustomEvent("hms:chat-message-deleted", { detail: payload })
      );
    };

    const handleMessageReaction = (payload) => {
      window.dispatchEvent(
        new CustomEvent("hms:chat-message-reaction", { detail: payload })
      );
    };

    const handleMessagesRead = (payload) => {
      window.dispatchEvent(
        new CustomEvent("hms:chat-messages-read", { detail: payload })
      );
    };

    // Give the message or the read marks a moment to be saved, then correct the number
    const handleChatRead = () => {
      clearTimeout(readTimer);
      readTimer = setTimeout(refreshUnreadCount, 1500);
    };
    window.addEventListener("hms:chat-read", handleChatRead);

    socket.on("chat:new_message", handleNewMessage);
    socket.on("chat:message", handleNewMessage);
    socket.on("chat:message_edited", handleMessageEdited);
    socket.on("chat:message_deleted", handleMessageDeleted);
    socket.on("chat:message_reaction", handleMessageReaction);
    socket.on("chat:messages_read", handleMessagesRead);

    return () => {
      clearTimeout(readTimer);
      window.removeEventListener("hms:chat-read", handleChatRead);
      socket.off("chat:new_message", handleNewMessage);
      socket.off("chat:message", handleNewMessage);
      socket.off("chat:message_edited", handleMessageEdited);
      socket.off("chat:message_deleted", handleMessageDeleted);
      socket.off("chat:message_reaction", handleMessageReaction);
      socket.off("chat:messages_read", handleMessagesRead);
    };
  }, [isAuthenticated, user, refreshUnreadCount]);

  return {
    unreadCount,
    refreshUnreadCount,
  };
};

export default useChatSocket;
