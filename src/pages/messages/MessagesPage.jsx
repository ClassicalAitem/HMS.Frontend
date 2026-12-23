import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useAppSelector } from "@/store/hooks";
import chatAPI from "@/services/api/chatAPI";
import {
  announceChatRead,
  cacheConversations,
  cacheMessages,
  createPendingMessage,
  getCachedConversations,
  getCachedMessages,
  mergeLoadedMessages,
  mergeMessage,
} from "@/utils/chatMessages";
import { getSocket } from "@/services/socket";
import { setOpenChat } from "@/utils/openChat";
import StaffDirectoryModal from "@/components/chat/StaffDirectoryModal";
import BroadcastModal from "@/components/chat/BroadcastModal";
import CreateGroupModal from "@/components/chat/CreateGroupModal";
import PatientTagSelector from "@/components/chat/PatientTagSelector";
import MessageInfoModal from "@/components/chat/MessageInfoModal";
import AlertModal from "@/components/modals/AlertModal";
import { MessageReactionPicker, MessageReactionBadges } from "@/components/chat/MessageReactions";
import toast from "react-hot-toast";
import {
  FaPaperPlane,
  FaComments,
  FaUsers,
  FaBullhorn,
  FaUserPlus,
  FaSpinner,
  FaExclamationCircle,
  FaSearch,
  FaReply,
  FaTimes,
  FaAt,
  FaHospitalUser,
  FaPencilAlt,
  FaTrashAlt,
  FaBan,
  FaSmile,
  FaCheckDouble,
  FaInfoCircle,
  FaLifeRing,
} from "react-icons/fa";

const renderMessageContent = (content, highlight = "") => {
  if (!content) return "";
  const parts = content.split(/(@[a-zA-Z0-9_-]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@")) {
      return (
        <span
          key={idx}
          className="font-bold underline text-primary bg-primary/10 px-1 py-0.5 rounded-sm mx-0.5 inline-block"
        >
          {part}
        </span>
      );
    }
    if (highlight && highlight.trim()) {
      const q = highlight.trim().toLowerCase();
      const escaped = q.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
      const subParts = part.split(new RegExp(`(${escaped})`, "gi"));
      return subParts.map((sub, sIdx) => {
        if (sub.toLowerCase() === q) {
          return (
            <mark key={sIdx} className="bg-warning text-black px-0.5 rounded-xs font-semibold">
              {sub}
            </mark>
          );
        }
        return sub;
      });
    }
    return part;
  });
};

const PRIVILEGED_ROLES = new Set([
  "super-admin",
  "superadmin",
  "super_admin",
  "super admin",
  "admin",
  "hr",
  "human-resource",
  "human_resource",
  "human resources",
  "human-resources",
  "medical-director",
  "medical_director",
  "medical director",
]);

const MANAGEMENT_ROLES = new Set([
  "admin",
  "hr",
  "human-resource",
  "human_resource",
  "human resources",
  "human-resources",
]);

const formatTime = (dateStr) => {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
};

const formatDateDivider = (dateStr) => {
  if (!dateStr) return "";
  try {
    const msgDate = new Date(dateStr);
    if (isNaN(msgDate.getTime())) return "";

    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const isSameDay = (d1, d2) =>
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate();

    if (isSameDay(msgDate, today)) {
      return "Today";
    }
    if (isSameDay(msgDate, yesterday)) {
      return "Yesterday";
    }

    return msgDate.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: msgDate.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return "";
  }
};

const isDifferentDay = (dateStr1, dateStr2) => {
  if (!dateStr1 || !dateStr2) return true;
  try {
    const d1 = new Date(dateStr1);
    const d2 = new Date(dateStr2);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return true;
    return (
      d1.getFullYear() !== d2.getFullYear() ||
      d1.getMonth() !== d2.getMonth() ||
      d1.getDate() !== d2.getDate()
    );
  } catch {
    return true;
  }
};

const getConvTitle = (conv) => conv?.title || conv?.otherUser?.name || "Direct Chat";
const getConvInitial = (conv) => {
  const title = getConvTitle(conv);
  return title ? title.charAt(0).toUpperCase() : "C";
};

export const MessagesPage = () => {
  const [searchParams] = useSearchParams();
  const { key: visitKey } = useLocation();
  const requestedConversationId = searchParams.get("conversationId");
  const { user } = useAppSelector((state) => state.auth);
  const currentUserId = user?.id || user?._id;
  const rawUserRole = String(user?.role || user?.accountType || "").toLowerCase().trim();
  const userRole = rawUserRole.replace(/[\s_]+/g, "-");
  const isPrivileged = PRIVILEGED_ROLES.has(userRole) || PRIVILEGED_ROLES.has(rawUserRole);
  const isManagementRole = MANAGEMENT_ROLES.has(userRole) || MANAGEMENT_ROLES.has(rawUserRole);

  const [activeTab, setActiveTab] = useState("all");
  const [searchFilter, setSearchFilter] = useState("");
  const [conversations, setConversations] = useState(() => getCachedConversations(currentUserId) || []);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConv, setLoadingConv] = useState(() => !getCachedConversations(currentUserId));
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputText, setInputText] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState(null);

  // Reply and Mentions state
  const [replyingTo, setReplyingTo] = useState(null);
  const [conversationMembers, setConversationMembers] = useState([]);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");

  // Edit & In-Chat Search state
  const [editingMessage, setEditingMessage] = useState(null);
  const [showSearchChat, setShowSearchChat] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");

  // Modals
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [openingSupportChat, setOpeningSupportChat] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState(null);
  const [selectedInfoMsg, setSelectedInfoMsg] = useState(null);
  const [alertMessage, setAlertMessage] = useState("");

  const messagesEndRef = useRef(null);
  const messageInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const openConversationRef = useRef(null);
  const handledVisitRef = useRef(null);

  const loadConversations = async () => {
    try {
      const res = await chatAPI.getConversations();
      const list = res?.data || [];
      const sanitized = isManagementRole ? list.filter((c) => c.type !== "direct") : list;
      setConversations(sanitized);
      cacheConversations(currentUserId, sanitized);
    } catch (err) {
      console.error("Failed to load conversations:", err);
    } finally {
      setLoadingConv(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  const loadMessages = useCallback(async (convId) => {
    openConversationRef.current = convId;
    const cached = getCachedMessages(currentUserId, convId);
    setMessages(cached || []);
    setLoadingMessages(!cached);
    getSocket().emit("chat:join", { conversationId: convId });
    try {
      const res = await chatAPI.getMessages(convId);
      // Another chat was opened while this one was loading
      if (openConversationRef.current !== convId) return;
      setMessages((prev) => mergeLoadedMessages(res?.data?.messages || [], prev));
      announceChatRead();

      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, isUnread: false } : c))
      );
    } catch (err) {
      console.error("Failed to load messages:", err);
    } finally {
      if (openConversationRef.current === convId) setLoadingMessages(false);
    }
  }, [currentUserId]);

  const handleSelectConversation = useCallback((conv) => {
    setSelectedConv(conv);
    setReplyingTo(null);
    setEditingMessage(null);
    setShowMentionMenu(false);
    setShowSearchChat(false);
    setChatSearchQuery("");
    loadMessages(conv.id);
  }, [loadMessages]);

  useEffect(() => {
    if (conversations.length === 0) return;
    const requestedConversation = conversations.find(
      (conversation) => conversation.id === requestedConversationId
    );
    // Each click on a message pop-up is a new visit, also when this page is already open
    if (requestedConversation && handledVisitRef.current !== visitKey) {
      handledVisitRef.current = visitKey;
      if (selectedConv?.id !== requestedConversation.id) handleSelectConversation(requestedConversation);
      return;
    }
    if (!selectedConv) handleSelectConversation(conversations[0]);
  }, [conversations, selectedConv, requestedConversationId, visitKey, handleSelectConversation]);

  useEffect(() => {
    setOpenChat("page", selectedConv?.id);
    return () => setOpenChat("page", null);
  }, [selectedConv?.id]);

  useEffect(() => {
    if (selectedConv && !loadingMessages && openConversationRef.current === selectedConv.id) {
      cacheMessages(currentUserId, selectedConv.id, messages);
    }
  }, [messages, loadingMessages, selectedConv, currentUserId]);

  useEffect(() => {
    if (selectedConv) {
      chatAPI.getConversationMembers(selectedConv.id)
        .then((res) => setConversationMembers(res?.data || []))
        .catch(() => setConversationMembers([]));
    } else {
      setConversationMembers([]);
    }
  }, [selectedConv?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const handleGlobalMessage = (e) => {
      const payload = e.detail;
      const newMsg = payload?.message;
      const convId = payload?.conversation?.id || newMsg?.conversationId;

      if (!newMsg) return;

      if (selectedConv && selectedConv.id === convId) {
        setMessages((prev) => mergeMessage(prev, newMsg));
        if (newMsg.senderId !== currentUserId && document.visibilityState === "visible") {
          chatAPI.markAsRead(convId).then(announceChatRead).catch(() => {});
        }
      }

      let needsReload = false;
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convId);
        if (exists) {
          return prev.map((c) =>
            c.id === convId
              ? {
                ...c,
                lastMessageText: newMsg.content,
                lastMessageAt: newMsg.createdAt,
                lastSenderName: newMsg.senderName,
                isUnread: selectedConv?.id === convId ? false : true,
              }
              : c
          );
        } else {
          needsReload = true;
          return prev;
        }
      });
      if (needsReload) {
        loadConversations();
      }
    };

    window.addEventListener("hms:chat-new-message", handleGlobalMessage);

    const handleRemoteEdit = (e) => {
      const updatedMsg = e.detail?.message;
      if (!updatedMsg) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === updatedMsg.id ? { ...m, ...updatedMsg } : m))
      );
    };

    const handleRemoteDelete = (e) => {
      const { messageId } = e.detail || {};
      if (!messageId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, isDeleted: true, content: "This message was deleted" }
            : m
        )
      );
    };

    const handleRemoteReaction = (e) => {
      const { messageId, reactions } = e.detail || {};
      if (!messageId) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
      );
    };

    const handleRemoteMessagesRead = (e) => {
      const { conversationId, userId, userName, userRole, readAt, messageIds } = e.detail || {};
      if (!conversationId || !messageIds || !Array.isArray(messageIds)) return;
      if (selectedConv && selectedConv.id === conversationId) {
        setMessages((prev) =>
          prev.map((m) => {
            if (!messageIds.includes(m.id)) return m;
            let currentReadBy = Array.isArray(m.readBy) ? [...m.readBy] : [];
            if (!currentReadBy.some((r) => r.userId === userId)) {
              currentReadBy.push({ userId, userName, userRole, readAt });
            }
            return { ...m, readBy: currentReadBy };
          })
        );
      }
    };

    window.addEventListener("hms:chat-message-edited", handleRemoteEdit);
    window.addEventListener("hms:chat-message-deleted", handleRemoteDelete);
    window.addEventListener("hms:chat-message-reaction", handleRemoteReaction);
    window.addEventListener("hms:chat-messages-read", handleRemoteMessagesRead);

    const socket = getSocket();
    const handleTyping = ({ conversationId, userName, userId }) => {
      if (selectedConv?.id === conversationId && userId !== currentUserId) {
        setTypingUser(userName);
      }
    };
    const handleStopTyping = ({ conversationId, userId }) => {
      if (selectedConv?.id === conversationId && userId !== currentUserId) {
        setTypingUser(null);
      }
    };

    socket.on("chat:typing", handleTyping);
    socket.on("chat:stop_typing", handleStopTyping);

    return () => {
      window.removeEventListener("hms:chat-new-message", handleGlobalMessage);
      window.removeEventListener("hms:chat-message-edited", handleRemoteEdit);
      window.removeEventListener("hms:chat-message-deleted", handleRemoteDelete);
      window.removeEventListener("hms:chat-message-reaction", handleRemoteReaction);
      window.removeEventListener("hms:chat-messages-read", handleRemoteMessagesRead);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:stop_typing", handleStopTyping);
    };
  }, [selectedConv, currentUserId]);

  const handleToggleReaction = async (messageId, emoji) => {
    try {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          let currentReactions = Array.isArray(m.reactions) ? [...m.reactions] : [];
          const userIdx = currentReactions.findIndex((r) => r.userId === currentUserId);
          if (userIdx > -1) {
            if (currentReactions[userIdx].emoji === emoji) {
              currentReactions.splice(userIdx, 1);
            } else {
              currentReactions[userIdx] = {
                emoji,
                userId: currentUserId,
                userName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Staff",
              };
            }
          } else {
            currentReactions.push({
              emoji,
              userId: currentUserId,
              userName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Staff",
            });
          }
          return { ...m, reactions: currentReactions };
        })
      );
      await chatAPI.toggleReaction(messageId, emoji);
    } catch (err) {
      console.error("Failed to toggle reaction:", err);
    }
  };

  const handleStartEdit = async (msg) => {
    const diffMins = (Date.now() - new Date(msg.createdAt).getTime()) / (1000 * 60);
    if (diffMins > 10) {
      setAlertMessage("Messages can only be edited within the first 10 minutes of sending.");
      return;
    }
    setReplyingTo(null);
    setEditingMessage(msg);
    setInputText(msg.content);
    messageInputRef.current?.focus();
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setInputText("");
  };

  const handleDeleteMessage = async (msgId) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    if (targetMsg) {
      const diffMins = (Date.now() - new Date(targetMsg.createdAt).getTime()) / (1000 * 60);
      if (diffMins > 10) {
        setAlertMessage("Messages can only be deleted within the first 10 minutes of sending.");
        return;
      }
    }
    if (!window.confirm("Are you sure you want to delete this message?")) return;
    try {
      await chatAPI.deleteMessage(msgId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, isDeleted: true, content: "This message was deleted" }
            : m
        )
      );
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to delete message";
      setAlertMessage(errorMsg);
      console.error("Failed to delete message:", err);
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!inputText.trim() || sending || !selectedConv) return;

    if (editingMessage) {
      const newText = inputText.trim();
      setSending(true);
      try {
        const res = await chatAPI.editMessage(editingMessage.id, newText);
        const updated = res?.data?.message;
        if (updated) {
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          );
        }
        setEditingMessage(null);
        setInputText("");
      } catch (err) {
        const errorMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to edit message";
        setAlertMessage(errorMsg);
        console.error("Failed to edit message:", err);
      } finally {
        setSending(false);
      }
      return;
    }

    const content = inputText.trim();
    const patientTag = selectedPatient?.tag || selectedPatient?.name;
    const currentReply = replyingTo;

    setInputText("");
    setSelectedPatient(null);
    setReplyingTo(null);
    setShowMentionMenu(false);

    if (messageInputRef.current) {
      messageInputRef.current.style.height = "auto";
    }

    getSocket().emit("chat:stop_typing", {
      conversationId: selectedConv.id,
      userId: currentUserId,
    });

    // Extract @mentions
    const mentionMatches = content.match(/@([a-zA-Z0-9_-]+)/g);
    let mentionedUserIds = [];
    if (mentionMatches && conversationMembers.length > 0) {
      const tags = mentionMatches.map((m) => m.slice(1).toLowerCase());
      mentionedUserIds = conversationMembers
        .filter(
          (m) =>
            tags.includes(m.username?.toLowerCase()) ||
            tags.includes(m.name?.toLowerCase().split(" ")[0])
        )
        .map((m) => m.id);
    }

    // Show it straight away; it is marked if the server does not accept it.
    const pending = createPendingMessage({
      user,
      userId: currentUserId,
      userRole,
      payload: {
        conversationId: selectedConv.id,
        content,
        patientRefId: patientTag || undefined,
        replyToMessageId: currentReply?.id || undefined,
        replyToSenderName: currentReply?.senderName || undefined,
        replyToContent: currentReply?.content || undefined,
        mentions: mentionedUserIds.length > 0 ? mentionedUserIds : undefined,
      },
    });
    setMessages((prev) => [...prev, pending]);
    deliverMessage(pending);
  };

  const deliverMessage = async (pending) => {
    const updateOpenChat = (message) => {
      if (openConversationRef.current === pending.conversationId) {
        setMessages((prev) => mergeMessage(prev, message));
        return;
      }
      const cached = getCachedMessages(currentUserId, pending.conversationId);
      if (cached) cacheMessages(currentUserId, pending.conversationId, mergeMessage(cached, message));
    };

    updateOpenChat({ ...pending, clientState: "sending" });
    try {
      const res = await chatAPI.sendMessage({
        conversationId: pending.conversationId,
        content: pending.content,
        clientId: pending.clientId,
        patientRefId: pending.patientRefId,
        replyToMessageId: pending.replyToMessageId,
        replyToSenderName: pending.replyToSenderName,
        replyToContent: pending.replyToContent,
        mentions: pending.mentions,
      });
      if (res?.data?.message) updateOpenChat(res.data.message);
    } catch (err) {
      console.error("Failed to send message:", err);
      updateOpenChat({ ...pending, clientState: "failed" });
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputText(val);

    // Auto-adjust height up to max 120px
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;

    // Detect @mention trigger in group chat
    const cursor = e.target.selectionStart || val.length;
    const textBeforeCursor = val.slice(0, cursor);
    const mentionMatch = textBeforeCursor.match(/@([a-zA-Z0-9_-]*)$/);

    if (mentionMatch && conversationMembers.length > 0) {
      setShowMentionMenu(true);
      setMentionQuery(mentionMatch[1].toLowerCase());
    } else {
      setShowMentionMenu(false);
    }

    if (!selectedConv) return;

    const socket = getSocket();
    socket.emit("chat:typing", {
      conversationId: selectedConv.id,
      userId: currentUserId,
      userName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Staff",
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("chat:stop_typing", {
        conversationId: selectedConv.id,
        userId: currentUserId,
      });
    }, 1500);
  };

  const handleKeyDown = (e) => {
    // Shift + Enter: Allow natural newline in textarea
    if (e.key === "Enter" && e.shiftKey) {
      return;
    }
    // Enter without Shift: Send message
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if ((inputText.trim() || selectedPatient) && !sending) {
        handleSendMessage(e);
      }
    }
  };

  const handleSelectMention = (member) => {
    const usernameTag = `@${member.username || member.name.toLowerCase().split(" ")[0]} `;
    const updated = inputText.replace(/@([a-zA-Z0-9_-]*)$/, usernameTag);
    setInputText(updated);
    setShowMentionMenu(false);
    setTimeout(() => messageInputRef.current?.focus(), 50);
  };

  const handleStartDirectChat = async (staff) => {
    try {
      const res = await chatAPI.getOrCreateDirectConversation(staff.id);
      const conv = res?.data;
      if (conv) {
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conv.id);
          return exists ? prev : [conv, ...prev];
        });
        handleSelectConversation(conv);
        setTimeout(() => messageInputRef.current?.focus(), 100);
      }
    } catch (err) {
      console.error("Failed to open direct chat:", err);
    }
  };

  const handleOpenDeveloperSupport = async () => {
    setOpeningSupportChat(true);
    try {
      const response = await chatAPI.getOrCreateSupportConversation();
      const conversation = response?.data;
      if (!conversation?.id) {
        throw new Error("Could not open developer support chat");
      }

      setConversations((previous) => [
        conversation,
        ...previous.filter((item) => item.id !== conversation.id),
      ]);
      handleSelectConversation(conversation);
      if (conversation.supportRoute === "administrators") {
        toast("Hospital administrators are monitoring this support chat.");
      }
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          "Could not open developer support chat",
      );
    } finally {
      setOpeningSupportChat(false);
    }
  };

  const filteredConversations = conversations.filter((c) => {
    if (isManagementRole && c.type === "direct") return false;
    if (activeTab === "roles" && c.type !== "role_group" && c.type !== "group") return false;
    if (activeTab === "direct" && (isManagementRole || c.type !== "direct")) return false;
    if (activeTab === "broadcast" && c.type !== "broadcast") return false;
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      return (
        (c.title || "").toLowerCase().includes(q) ||
        (c.lastMessageText || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex h-full w-full rounded-2xl bg-base-100 shadow-sm border border-base-300 overflow-hidden">
      {/* Left Sidebar: Conversations */}
      <div className="w-80 sm:w-96 border-r border-base-300 flex flex-col bg-base-100">
        {/* Header & Quick Action Buttons */}
        <div className="p-4 border-b border-base-300 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <FaComments className="text-sm" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-base-content leading-tight">Messages</h1>
                <p className="text-[11px] text-base-content/50">Staff & Role Communications</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenDeveloperSupport}
              disabled={openingSupportChat}
              className="btn btn-sm btn-outline rounded-xl px-2 text-xs font-semibold"
              title="Open a private developer support conversation"
            >
              {openingSupportChat ? (
                <FaSpinner className="animate-spin" />
              ) : (
                <FaLifeRing />
              )}
              <span className="hidden xl:inline">Developer Support</span>
              <span className="xl:hidden">Support</span>
            </button>
            {!isManagementRole && (
              <button
                onClick={() => setShowStaffModal(true)}
                className="btn btn-sm btn-outline btn-primary flex-1 rounded-xl text-xs font-semibold gap-1.5 shadow-2xs"
              >
                <FaUserPlus className="text-xs" /> New Chat
              </button>
            )}
            {isPrivileged && (
              <>
                <button
                  onClick={() => setShowGroupModal(true)}
                  className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white flex-1 rounded-xl text-xs font-bold gap-1.5 shadow-2xs border-0"
                >
                  <FaUsers className="text-xs" /> New Group
                </button>
                <button
                  onClick={() => setShowBroadcastModal(true)}
                  className="btn btn-sm bg-amber-600 hover:bg-amber-700 text-white flex-1 rounded-xl text-xs font-bold gap-1.5 shadow-2xs border-0"
                >
                  <FaBullhorn className="text-xs" /> Broadcast
                </button>
              </>
            )}
          </div>

          {/* Search Box */}
          <div className="relative flex items-center">
            <FaSearch className="absolute left-3 text-base-content/40 text-xs" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="input input-sm w-full pl-8 text-xs bg-base-200/60 border border-base-300 rounded-xl"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-base-200 bg-base-200/50 px-2 text-xs font-bold">
          {["all", "roles", ...(!isManagementRole ? ["direct"] : []), "broadcast"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-2 px-3 border-b-2 capitalize transition ${activeTab === tab
                ? "border-primary text-primary"
                : "border-transparent text-base-content/70 hover:text-base-content"
                }`}
            >
              {tab === "roles" ? "Groups" : tab === "broadcast" ? "Broadcasts" : tab}
            </button>
          ))}
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConv ? (
            <div className="flex items-center justify-center py-12 text-xs text-base-content/50 gap-2">
              <FaSpinner className="animate-spin text-primary" /> Loading conversations...
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="text-center py-12 text-xs text-base-content/50 space-y-1">
              <p>No conversations found</p>
              <button
                onClick={() => setShowStaffModal(true)}
                className="text-primary hover:underline"
              >
                Start a direct conversation
              </button>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = selectedConv?.id === conv.id;
              const isGroup = conv.type === "role_group" || conv.type === "group";
              const isBroadcast = conv.type === "broadcast";

              return (
                <button
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv)}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl transition text-left group border ${isSelected
                    ? "bg-primary/10 border-primary/30"
                    : conv.isUnread
                      ? "bg-primary/5 border-primary/20 hover:bg-primary/10"
                      : "hover:bg-base-200/70 border-transparent"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex shrink-0 items-center justify-center font-bold text-xs uppercase border ${isBroadcast
                        ? "bg-warning/10 text-warning border-warning/30"
                        : isGroup
                          ? "bg-secondary/10 text-secondary border-secondary/30"
                          : "bg-primary/10 text-primary border-primary/20"
                        }`}
                    >
                      {isBroadcast ? (
                        <FaBullhorn />
                      ) : isGroup ? (
                        <FaUsers />
                      ) : (
                        getConvInitial(conv)
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-base-content truncate group-hover:text-primary transition">
                          {getConvTitle(conv)}
                        </span>
                        {conv.isUnread && (
                          <span className="w-2 h-2 rounded-full bg-primary shrink-0 animate-pulse" />
                        )}
                      </div>
                      <p className="text-xs text-base-content/75 font-medium truncate mt-0.5">
                        {conv.type === "group" && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.2 rounded-sm mr-1">
                            Group
                          </span>
                        )}
                        {conv.lastSenderName ? (
                          <span className="font-semibold text-base-content/90">{conv.lastSenderName}: </span>
                        ) : ""}
                        {conv.lastMessageText || "No messages yet"}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-2">
                    <span className="text-[11px] font-semibold text-base-content/65">
                      {formatTime(conv.lastMessageAt)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Active Thread */}
      <div className="flex-1 flex flex-col bg-base-200/20 overflow-hidden">
        {selectedConv ? (
          <>
            {/* Thread Header */}
            <div className="px-6 py-3.5 border-b border-base-300 bg-base-100 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                  {selectedConv.type === "broadcast" ? (
                    <FaBullhorn />
                  ) : selectedConv.type === "role_group" || selectedConv.type === "group" ? (
                    <FaUsers />
                  ) : (
                    getConvInitial(selectedConv)
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-base-content truncate">{getConvTitle(selectedConv)}</h2>
                  <p className="text-[11px] text-base-content/60 truncate">
                    {selectedConv.type === "role_group"
                      ? selectedConv.targetRole === "nurse" && (userRole === "doctor" || userRole === "surgeon")
                        ? "⚡ Cross-Department Emergency Channel (Doctors & Nurses)"
                        : selectedConv.targetRole === "doctor" && userRole === "nurse"
                          ? "⚡ Cross-Department Emergency Channel (Nurses & Doctors)"
                          : `Department Channel: ${selectedConv.targetRole || "Role"}`
                      : selectedConv.type === "group"
                        ? "Custom Team / Committee Group Chat"
                        : selectedConv.type === "broadcast"
                          ? "Hospital-wide / Management Broadcast Channel"
                          : "Direct Message"}
                  </p>
                </div>
              </div>

              {/* In-Chat Search Controls */}
              <div className="flex items-center gap-2 shrink-0">
                {showSearchChat ? (
                  <div className="flex items-center gap-2 bg-base-200/90 px-3 py-1.5 rounded-2xl border border-base-300">
                    <FaSearch className="text-base-content/40 text-xs shrink-0" />
                    <input
                      type="text"
                      placeholder="Search in chat..."
                      value={chatSearchQuery}
                      onChange={(e) => setChatSearchQuery(e.target.value)}
                      autoFocus
                      className="bg-transparent border-none outline-hidden text-xs w-36 sm:w-52 text-base-content"
                    />
                    {chatSearchQuery && (
                      <span className="text-[10px] text-primary font-mono font-semibold">
                        {messages.filter((m) => !m.isDeleted && m.content?.toLowerCase().includes(chatSearchQuery.toLowerCase())).length} found
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowSearchChat(false);
                        setChatSearchQuery("");
                      }}
                      className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-base-content"
                      title="Close search"
                    >
                      <FaTimes className="text-[10px]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSearchChat(true)}
                    className="btn btn-ghost btn-circle btn-sm text-base-content/60 hover:text-primary"
                    title="Search in this conversation"
                  >
                    <FaSearch className="text-xs" />
                  </button>
                )}
              </div>
            </div>

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-3">
              {loadingMessages ? (
                <div className="flex items-center justify-center py-16 text-xs text-base-content/50 gap-2">
                  <FaSpinner className="animate-spin text-primary" /> Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-16 text-xs text-base-content/50">
                  No messages yet. Send a message to start the conversation.
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMe = msg.senderId === currentUserId;
                  const isUrgent = msg.messageType === "urgent";
                  const isAnnouncement = msg.messageType === "announcement";
                  const prevMsg = idx > 0 ? messages[idx - 1] : null;
                  const showDateDivider = !prevMsg || isDifferentDay(prevMsg.createdAt, msg.createdAt);
                  const msgAgeMinutes = (Date.now() - new Date(msg.createdAt).getTime()) / (1000 * 60);
                  const isWithin10Mins = msgAgeMinutes <= 10;
                  const canEdit = !msg.isDeleted && !msg.clientState && isWithin10Mins && (msg.senderId === currentUserId || isPrivileged);
                  const canDelete = !msg.isDeleted && !msg.clientState && isWithin10Mins && (msg.senderId === currentUserId || isPrivileged);

                  return (
                    <React.Fragment key={msg.clientId || msg.id}>
                      {showDateDivider && (
                        <div className="flex items-center justify-center my-3 select-none">
                          <div className="flex-1 h-px bg-base-300/80" />
                          <span className="mx-3 px-3 py-1 rounded-full text-[10px] font-semibold tracking-wide bg-base-200 text-base-content/70 shadow-2xs border border-base-300">
                            {formatDateDivider(msg.createdAt)}
                          </span>
                          <div className="flex-1 h-px bg-base-300/80" />
                        </div>
                      )}
                      <div
                        className={`flex flex-col group ${isMe ? "items-end" : "items-start"}`}
                      >
                        {!isMe && (
                          <div className="flex items-center gap-1.5 mb-1 px-1">
                            <span className="text-xs font-bold text-base-content/80">
                              {msg.senderName}
                            </span>
                            <span className="badge badge-xs badge-ghost text-[9px] uppercase tracking-wider">
                              {msg.senderRole ? msg.senderRole.replace(/-/g, " ") : "Staff"}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 max-w-[85%] sm:max-w-[75%] relative">
                          {isMe && !msg.clientState && (
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center gap-1 shrink-0 bg-base-100/95 backdrop-blur-md border border-base-300 shadow-md px-2 py-1 rounded-full">
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => setReactionPickerMsgId(reactionPickerMsgId === msg.id ? null : msg.id)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-primary hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Add reaction"
                                >
                                  <FaSmile className="text-base" />
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(msg)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-warning hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Edit message"
                                >
                                  <FaPencilAlt className="text-sm" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-error hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Delete message"
                                >
                                  <FaTrashAlt className="text-sm" />
                                </button>
                              )}
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedInfoMsg(msg)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-info hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Message Info"
                                >
                                  <FaInfoCircle className="text-sm" />
                                </button>
                              )}
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo({
                                      id: msg.id,
                                      senderName: msg.senderName,
                                      content: msg.content,
                                    });
                                    setEditingMessage(null);
                                    messageInputRef.current?.focus();
                                  }}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-primary hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Reply to message"
                                >
                                  <FaReply className="text-sm" />
                                </button>
                              )}
                            </div>
                          )}

                          {(() => {
                            const isSpecial = isUrgent || isAnnouncement;
                            return (
                              <div
                                className={`rounded-2xl p-3 shadow-xs text-xs relative flex-1 ${msg.isDeleted
                                  ? "bg-base-200/70 border border-base-300 text-base-content/50"
                                  : isUrgent
                                    ? "bg-amber-500/15 border border-amber-500/40 text-amber-950 dark:text-amber-100 shadow-xs"
                                    : isAnnouncement
                                      ? "bg-blue-500/15 border border-blue-500/40 text-blue-950 dark:text-blue-100 shadow-xs"
                                      : isMe
                                        ? "bg-primary text-primary-content rounded-br-none"
                                        : "bg-base-100 border border-base-300 text-base-content rounded-bl-none"
                                  }`}
                              >
                                {/* Reply Quote Banner */}
                                {msg.replyToContent && !msg.isDeleted && (
                                  <div
                                    className={`mb-2 pl-2 border-l-2 text-[10px] p-1.5 rounded-r-lg ${isMe && !isSpecial
                                      ? "border-white/80 bg-black/15 text-white/90"
                                      : isUrgent
                                        ? "border-amber-600 bg-amber-500/20 text-amber-950 dark:text-amber-100"
                                        : isAnnouncement
                                          ? "border-blue-600 bg-blue-500/20 text-blue-950 dark:text-blue-100"
                                          : "border-primary bg-primary/10 text-base-content/80"
                                      }`}
                                  >
                                    <div className="font-bold flex items-center gap-1">
                                      <FaReply className="text-[8px]" /> {msg.replyToSenderName || "Staff"}
                                    </div>
                                    <p className="truncate opacity-80">{msg.replyToContent}</p>
                                  </div>
                                )}

                                {isUrgent && !msg.isDeleted && (
                                  <div className="flex items-center gap-1 text-[11px] font-extrabold text-amber-800 dark:text-amber-400 mb-1.5 uppercase tracking-wider">
                                    <FaExclamationCircle /> Urgent Directive
                                  </div>
                                )}

                                {isAnnouncement && !msg.isDeleted && (
                                  <div className="flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 mb-1.5 uppercase tracking-wider">
                                    <FaBullhorn /> Hospital Announcement
                                  </div>
                                )}

                                {msg.patientRefId && !msg.isDeleted && (
                                  <div
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold mb-1.5 border shadow-2xs ${isUrgent
                                      ? "bg-amber-200/90 text-amber-950 border-amber-400 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700"
                                      : isAnnouncement
                                        ? "bg-blue-200/90 text-blue-950 border-blue-400 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700"
                                        : isMe
                                          ? "bg-white/20 text-white border-white/30 backdrop-blur-xs"
                                          : "bg-primary/10 text-primary border-primary/20"
                                      }`}
                                  >
                                    <FaHospitalUser className={`text-[11px] ${isUrgent ? "text-amber-800 dark:text-amber-400" : isAnnouncement ? "text-blue-700 dark:text-blue-400" : ""}`} />
                                    <span>Patient: {msg.patientRefId}</span>
                                  </div>
                                )}

                                {msg.isDeleted ? (
                                  <p className="italic opacity-60 flex items-center gap-1.5 text-xs py-0.5">
                                    <FaBan className="text-xs opacity-70" /> This message was deleted
                                  </p>
                                ) : (
                                  <p className={`whitespace-pre-wrap leading-relaxed ${isUrgent ? "font-medium text-amber-950 dark:text-amber-100" : isAnnouncement ? "font-medium text-blue-950 dark:text-blue-100" : ""}`}>
                                    {renderMessageContent(msg.content, chatSearchQuery)}
                                  </p>
                                )}

                                <div
                                  className={`text-[9px] mt-1 text-right flex items-center justify-end gap-1 ${isUrgent
                                    ? "text-amber-900/70 dark:text-amber-300/70 font-semibold"
                                    : isAnnouncement
                                      ? "text-blue-900/70 dark:text-blue-300/70 font-medium"
                                      : isMe && !msg.isDeleted
                                        ? "text-primary-content/75"
                                        : "text-base-content/50"
                                    }`}
                                >
                                  {msg.isEdited && !msg.isDeleted && (
                                    <span className="italic text-[8px] opacity-75">(edited)</span>
                                  )}
                                  <span>{formatTime(msg.createdAt)}</span>
                                  {msg.clientState === "sending" && <span>Sending</span>}
                                  {msg.clientState === "failed" && (
                                    <button
                                      type="button"
                                      onClick={() => deliverMessage(msg)}
                                      className="font-semibold underline cursor-pointer"
                                    >
                                      Not sent. Try again
                                    </button>
                                  )}
                                  {isMe && !msg.isDeleted && !msg.clientState && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedInfoMsg(msg);
                                      }}
                                      className="cursor-pointer hover:scale-115 transition inline-flex items-center ml-0.5"
                                      title={
                                        Array.isArray(msg.readBy) && msg.readBy.some((r) => r.userId !== currentUserId)
                                          ? "Read by recipient(s) - Click for info"
                                          : "Delivered - Click for info"
                                      }
                                    >
                                      {Array.isArray(msg.readBy) && msg.readBy.some((r) => r.userId !== currentUserId) ? (
                                        <FaCheckDouble className="text-sky-400 text-[10px]" />
                                      ) : (
                                        <FaCheckDouble className="opacity-55 text-[10px]" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })()}

                          {!isMe && (
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center gap-1 shrink-0 bg-base-100/95 backdrop-blur-md border border-base-300 shadow-md px-2 py-1 rounded-full">
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => setReactionPickerMsgId(reactionPickerMsgId === msg.id ? null : msg.id)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-primary hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Add reaction"
                                >
                                  <FaSmile className="text-base" />
                                </button>
                              )}
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedInfoMsg(msg)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-info hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Message Info"
                                >
                                  <FaInfoCircle className="text-sm" />
                                </button>
                              )}
                              {!msg.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo({
                                      id: msg.id,
                                      senderName: msg.senderName,
                                      content: msg.content,
                                    });
                                    setEditingMessage(null);
                                    messageInputRef.current?.focus();
                                  }}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-primary hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Reply to message"
                                >
                                  <FaReply className="text-sm" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  className="w-8 h-8 flex items-center justify-center text-base-content/70 hover:text-error hover:bg-base-200 rounded-full transition cursor-pointer"
                                  title="Delete message"
                                >
                                  <FaTrashAlt className="text-sm" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Reaction Picker Popup */}
                        <div className={`relative w-full flex ${isMe ? "justify-end" : "justify-start"}`}>
                          <div className="relative">
                            <MessageReactionPicker
                              isOpen={reactionPickerMsgId === msg.id}
                              onClose={() => setReactionPickerMsgId(null)}
                              onSelectEmoji={(emoji) => handleToggleReaction(msg.id, emoji)}
                              position="top"
                              align={isMe ? "end" : "start"}
                            />
                          </div>
                        </div>

                        {/* Reaction Badges */}
                        <MessageReactionBadges
                          reactions={msg.reactions}
                          currentUserId={currentUserId}
                          onToggleReaction={(emoji) => handleToggleReaction(msg.id, emoji)}
                          onOpenPicker={() => setReactionPickerMsgId(msg.id)}
                          align={isMe ? "end" : "start"}
                        />
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              {typingUser && (
                <div className="text-xs text-base-content/50 italic px-2">
                  {typingUser} is typing...
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            {!isPrivileged && selectedConv.type === "broadcast" ? (
              <div className="p-4 border-t border-base-300 bg-base-200/50 text-center text-xs text-base-content/60 font-medium">
                📢 Read-only channel. Only Management can post announcements.
              </div>
            ) : (
              <form
                onSubmit={handleSendMessage}
                className="p-4 border-t border-base-300 bg-base-100 flex flex-col gap-2 relative"
              >
                {/* Replying Banner */}
                {replyingTo && (
                  <div className="flex items-center justify-between px-3 py-1.5 bg-base-200/90 rounded-xl border border-base-300 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FaReply className="text-primary text-xs shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-primary">{replyingTo.senderName}: </span>
                        <span className="text-base-content/70 truncate">{replyingTo.content}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="btn btn-ghost btn-circle btn-xs text-base-content/50 hover:text-base-content"
                      title="Cancel reply"
                    >
                      <FaTimes className="text-[10px]" />
                    </button>
                  </div>
                )}

                {/* Editing Banner */}
                {editingMessage && (
                  <div className="flex items-center justify-between px-3 py-1.5 bg-warning/15 rounded-xl border border-warning/30 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FaPencilAlt className="text-warning text-xs shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-warning">Editing message: </span>
                        <span className="text-base-content/70 truncate">{editingMessage.content}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="btn btn-ghost btn-circle btn-xs text-base-content/50 hover:text-base-content"
                      title="Cancel edit"
                    >
                      <FaTimes className="text-[10px]" />
                    </button>
                  </div>
                )}

                {/* Floating Mention Autocomplete Menu */}
                {showMentionMenu && conversationMembers.length > 0 && (
                  <div className="absolute bottom-full left-4 right-4 mb-2 bg-base-100 rounded-2xl shadow-2xl border border-base-300 p-1.5 max-h-48 overflow-y-auto z-20 space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-bold text-base-content/40 uppercase tracking-wider flex items-center gap-1.5 border-b border-base-200">
                      <FaAt className="text-primary text-xs" /> Tag a colleague in {getConvTitle(selectedConv)}
                    </div>
                    {conversationMembers
                      .filter((m) =>
                        !mentionQuery ||
                        m.name?.toLowerCase().includes(mentionQuery) ||
                        m.username?.toLowerCase().includes(mentionQuery)
                      )
                      .slice(0, 8)
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectMention(m)}
                          className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs hover:bg-base-200/80 transition text-left group"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-base-content group-hover:text-primary transition">
                              {m.name}
                            </span>
                            <span className="text-[10px] text-primary font-mono opacity-80">
                              @{m.username}
                            </span>
                          </div>
                          <span className="text-[10px] text-base-content/40 capitalize">
                            {m.role ? m.role.replace(/-/g, " ") : "Staff"}
                          </span>
                        </button>
                      ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <PatientTagSelector
                    selectedPatient={selectedPatient}
                    onSelectPatient={setSelectedPatient}
                  />
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    ref={messageInputRef}
                    rows={1}
                    placeholder="Type your message... use @ to tag (Press Enter to send, Shift+Enter for new line)"
                    value={inputText}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
                    className="textarea textarea-bordered textarea-sm flex-1 bg-base-200/80 border-base-300 rounded-xl text-xs focus:bg-base-100 focus:border-primary resize-none py-2 max-h-32 leading-relaxed"
                  />
                  <button
                    type="submit"
                    disabled={(!inputText.trim() && !selectedPatient) || sending}
                    className={`btn btn-sm rounded-xl px-4 text-xs gap-1.5 mb-0.5 ${editingMessage ? "btn-warning" : "btn-primary"
                      }`}
                  >
                    {sending ? (
                      <FaSpinner className="animate-spin text-xs" />
                    ) : editingMessage ? (
                      <>
                        <FaPencilAlt className="text-xs" /> Save
                      </>
                    ) : (
                      <>
                        <FaPaperPlane className="text-xs" /> Send
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-base-content/40">
            <FaComments className="text-5xl mb-3 opacity-20" />
            <h3 className="text-sm font-semibold">Select a conversation</h3>
            <p className="text-xs mt-1">Choose a department room or direct chat from the list</p>
          </div>
        )}
      </div>

      {/* Modals */}
      <StaffDirectoryModal
        isOpen={showStaffModal}
        onClose={() => setShowStaffModal(false)}
        onSelectStaff={handleStartDirectChat}
      />
      <CreateGroupModal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        onGroupCreated={(newConv) => {
          setConversations((prev) => [newConv, ...prev.filter((c) => c.id !== newConv.id)]);
          handleSelectConversation(newConv);
        }}
      />
      <BroadcastModal
        isOpen={showBroadcastModal}
        onClose={() => setShowBroadcastModal(false)}
        onBroadcastSent={() => loadConversations()}
      />
      <MessageInfoModal
        isOpen={!!selectedInfoMsg}
        onClose={() => setSelectedInfoMsg(null)}
        message={selectedInfoMsg}
      />
      <AlertModal
        isOpen={Boolean(alertMessage)}
        message={alertMessage}
        onClose={() => setAlertMessage("")}
      />
    </div>
  );
};

export default MessagesPage;
