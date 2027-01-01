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
  addEarlierMessages,
  MESSAGES_PER_LOAD,
  removeMessage,
  mergeMessage,
} from "@/utils/chatMessages";
import { getSocket, joinChat } from "@/services/socket";
import { setOpenChat } from "@/utils/openChat";
import StaffDirectoryModal from "@/components/chat/StaffDirectoryModal";
import BroadcastModal from "@/components/chat/BroadcastModal";
import CreateGroupModal from "@/components/chat/CreateGroupModal";
import PatientTagSelector from "@/components/chat/PatientTagSelector";
import MessageInfoModal from "@/components/chat/MessageInfoModal";
import AlertModal from "@/components/modals/AlertModal";
import Dialog from "@/components/common/Dialog";
import ConversationList, { ChatAvatar, NewChatButton } from "@/components/chat/ConversationList";
import MessageThread, { ChatSearchBar } from "@/components/chat/MessageThread";
import MessageComposer from "@/components/chat/MessageComposer";
import { describeConversation, getConvTitle, isClosedDirect, quoteAnnouncement } from "@/utils/chatView";
import toast from "react-hot-toast";
import { FaArrowLeft, FaComments, FaLifeRing, FaSearch } from "react-icons/fa";

const PRIVILEGED_ROLES = new Set([
  "super-admin",
  "developer",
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

export const MessagesPage = () => {
  const [searchParams] = useSearchParams();
  const { key: visitKey } = useLocation();
  const requestedConversationId = searchParams.get("conversationId");
  const { user } = useAppSelector((state) => state.auth);
  const currentUserId = user?.id || user?._id;
  const rawUserRole = String(user?.role || user?.accountType || "").toLowerCase().trim();
  const userRole = rawUserRole.replace(/[\s_]+/g, "-");
  const isPrivileged = PRIVILEGED_ROLES.has(userRole) || PRIVILEGED_ROLES.has(rawUserRole);
  // Only the developer may delete any message at any time, whoever sent it
  const canDeleteAny = userRole === "developer";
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
  const [deletingMessageId, setDeletingMessageId] = useState(null);

  const messagesEndRef = useRef(null);
  const messageInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const openConversationRef = useRef(null);
  const handledVisitRef = useRef(null);

  const loadConversations = async () => {
    try {
      const res = await chatAPI.getConversations();
      const list = res?.data || [];
      const sanitized = list.filter((c) => !isClosedDirect(c, isManagementRole));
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
    joinChat(convId);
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
    // Phones show one side at a time, so they start on the list
    if (!selectedConv && window.matchMedia("(min-width: 48rem)").matches) {
      handleSelectConversation(conversations[0]);
    }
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

  // Go to the bottom for a new message only, so deleting an older one does not move the page
  const lastMessage = messages[messages.length - 1];
  const lastMessageKey = lastMessage?.clientId || lastMessage?.id;
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedConv?.id, loadingMessages, lastMessageKey]);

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
      const { messageId, isRemoved } = e.detail || {};
      if (!messageId) return;
      if (isRemoved) {
        setMessages((prev) => removeMessage(prev, messageId));
        loadConversations();
        return;
      }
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

  const handleStartReply = (msg) => {
    setReplyingTo({ id: msg.id, senderName: msg.senderName, content: msg.content });
    setEditingMessage(null);
    messageInputRef.current?.focus();
  };

  const closeChatSearch = () => {
    setShowSearchChat(false);
    setChatSearchQuery("");
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setInputText("");
  };

  // A chat opens with its latest messages only. Each press adds one more batch of older ones.
  // Returns the first message of the chat once there is nothing before it.
  const handleLoadEarlier = async () => {
    const convId = selectedConv.id;
    try {
      const res = await chatAPI.getMessages(convId, messages[0].createdAt, MESSAGES_PER_LOAD);
      const earlier = res?.data?.messages || [];
      if (openConversationRef.current === convId) setMessages((prev) => addEarlierMessages(prev, earlier));
      return earlier.length < MESSAGES_PER_LOAD ? (earlier[0] || messages[0]).id : null;
    } catch (err) {
      console.error("Failed to load earlier messages:", err);
      setAlertMessage("The earlier messages could not be loaded. Try again.");
      return null;
    }
  };

  const handleDeleteMessage = async (msgId) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    if (targetMsg && !canDeleteAny) {
      const diffMins = (Date.now() - new Date(targetMsg.createdAt).getTime()) / (1000 * 60);
      if (diffMins > 10) {
        setAlertMessage("Messages can only be deleted within the first 10 minutes of sending.");
        return;
      }
    }
    setDeletingMessageId(msgId);
  };

  const confirmDeleteMessage = async () => {
    const msgId = deletingMessageId;
    setDeletingMessageId(null);
    try {
      const res = await chatAPI.deleteMessage(msgId);
      if (res?.data?.isRemoved) {
        setMessages((prev) => removeMessage(prev, msgId));
        loadConversations();
        return;
      }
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

  // Opens the chat with the person who posted the announcement, with the announcement attached
  const handleReplyPrivately = async (msg) => {
    try {
      const conv = (await chatAPI.openPrivateReply(msg.id)).data;
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      handleSelectConversation(conv);
      setReplyingTo(quoteAnnouncement(msg));
      setTimeout(() => messageInputRef.current?.focus(), 100);
    } catch (err) {
      setAlertMessage(err?.response?.data?.error || "The private reply could not be opened. Try again.");
    }
  };

  const handleStartDepartmentChat = async (department) => {
    try {
      const res = await chatAPI.getOrCreateDepartmentConversation(department.role);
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
      console.error("Failed to open department chat:", err);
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

  const handleBackToList = () => {
    if (editingMessage) handleCancelEdit();
    openConversationRef.current = null;
    setSelectedConv(null);
  };

  const filteredConversations = conversations.filter((c) => {
    if (activeTab === "roles" && c.type !== "role_group" && c.type !== "group") return false;
    if (activeTab === "direct" && c.type !== "direct") return false;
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
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-2xl border border-base-300 bg-base-100">
      <div
        className={`w-full shrink-0 flex-col border-base-300 md:flex md:w-72 md:border-r xl:w-88 ${
          selectedConv ? "hidden" : "flex"
        }`}
      >
        <div className="shrink-0 space-y-3 px-4 pb-2 pt-4">
          <div className="flex h-8 items-center justify-between gap-2">
            <h1 className="text-lg font-semibold">Messages</h1>
            <NewChatButton
              canDirect={!isManagementRole}
              canManage={isPrivileged}
              onNewChat={() => setShowStaffModal(true)}
              onNewGroup={() => setShowGroupModal(true)}
              onBroadcast={() => setShowBroadcastModal(true)}
            />
          </div>
          <label className="input input-sm w-full">
            <FaSearch className="text-xs text-base-content/50" />
            <input
              type="search"
              placeholder="Search chats"
              aria-label="Search chats"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </label>
        </div>

        <ConversationList
          conversations={filteredConversations}
          selectedId={selectedConv?.id}
          loading={loadingConv}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onSelect={handleSelectConversation}
          canDirect={!isManagementRole}
          hasDirect={conversations.some((c) => c.type === "direct")}
          onNewChat={() => setShowStaffModal(true)}
          isSearching={Boolean(searchFilter.trim())}
        />

        <button
          type="button"
          onClick={handleOpenDeveloperSupport}
          disabled={openingSupportChat}
          className="flex shrink-0 items-center gap-2.5 border-t border-base-300 px-5 py-3 text-left text-sm text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
        >
          {openingSupportChat ? <span className="loading loading-spinner loading-xs" /> : <FaLifeRing />}
          Chat with support
        </button>
      </div>

      <div className={`min-w-0 flex-1 flex-col ${selectedConv ? "flex" : "hidden md:flex"}`}>
        {selectedConv ? (
          <>
            <div className="flex shrink-0 items-center gap-3 border-b border-base-300 px-3 py-2.5 sm:px-5">
              <button
                type="button"
                onClick={handleBackToList}
                className="btn btn-ghost btn-circle btn-sm -ml-1 md:hidden"
                aria-label="Back to chats"
              >
                <FaArrowLeft />
              </button>
              <ChatAvatar conv={selectedConv} />
              <div className="min-w-0 flex-1">
                <h2 className={`truncate font-semibold ${selectedConv.type === "direct" ? "capitalize" : ""}`}>{getConvTitle(selectedConv)}</h2>
                <p className="truncate text-sm text-base-content/60">{describeConversation(selectedConv, userRole)}</p>
              </div>
              <button
                type="button"
                onClick={() => (showSearchChat ? closeChatSearch() : setShowSearchChat(true))}
                className={`btn btn-ghost btn-circle btn-sm ${showSearchChat ? "text-primary" : ""}`}
                title="Search this chat"
                aria-label="Search this chat"
              >
                <FaSearch />
              </button>
            </div>

            {showSearchChat && (
              <ChatSearchBar
                value={chatSearchQuery}
                onChange={setChatSearchQuery}
                onClose={closeChatSearch}
                messages={messages}
              />
            )}

            <MessageThread
              key={selectedConv.id}
              conversation={selectedConv}
              messages={messages}
              loading={loadingMessages}
              currentUserId={currentUserId}
              isPrivileged={isPrivileged}
              canDeleteAny={canDeleteAny}
              onLoadEarlier={handleLoadEarlier}
              highlight={chatSearchQuery}
              typingUser={typingUser}
              endRef={messagesEndRef}
              pickerMessageId={reactionPickerMsgId}
              onPickerChange={setReactionPickerMsgId}
              onReact={handleToggleReaction}
              onReply={handleStartReply}
              onReplyPrivately={handleReplyPrivately}
              onEdit={handleStartEdit}
              onDelete={handleDeleteMessage}
              onInfo={setSelectedInfoMsg}
              onRetry={deliverMessage}
            />
            <MessageComposer
              readOnly={selectedConv.isObserving || (!isPrivileged && selectedConv.type === "broadcast")}
              readOnlyText={selectedConv.isObserving ? "You are only viewing this chat." : undefined}
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onSubmit={handleSendMessage}
              sending={sending}
              inputRef={messageInputRef}
              replyingTo={replyingTo}
              onCancelReply={() => setReplyingTo(null)}
              editingMessage={editingMessage}
              onCancelEdit={handleCancelEdit}
              selectedPatient={selectedPatient}
              onSelectPatient={setSelectedPatient}
              members={conversationMembers}
              mentionOpen={showMentionMenu}
              mentionQuery={mentionQuery}
              onSelectMention={handleSelectMention}
            />
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-base-content/60">
            <FaComments className="text-4xl opacity-40" />
            <p className="text-sm">Choose a chat to read it.</p>
          </div>
        )}
      </div>

      {/* Modals */}
      <StaffDirectoryModal
        isOpen={showStaffModal}
        onClose={() => setShowStaffModal(false)}
        onSelectStaff={handleStartDirectChat}
        onSelectDepartment={handleStartDepartmentChat}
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
      {deletingMessageId && (
        <Dialog
          title="Delete this message?"
          size="sm"
          dismissible
          onClose={() => setDeletingMessageId(null)}
          footer={
            <>
              <button type="button" onClick={() => setDeletingMessageId(null)} className="btn btn-ghost btn-sm">
                Cancel
              </button>
              <button type="button" onClick={confirmDeleteMessage} className="btn btn-error btn-sm">
                Delete
              </button>
            </>
          }
        >
          <p className="text-sm text-base-content/70">
            {canDeleteAny
              ? "It will be gone for everyone in this chat, and cannot be brought back."
              : "Everyone in this chat will see that it was deleted."}
          </p>
        </Dialog>
      )}
      <AlertModal
        isOpen={Boolean(alertMessage)}
        message={alertMessage}
        onClose={() => setAlertMessage("")}
      />
    </div>
  );
};

export default MessagesPage;
