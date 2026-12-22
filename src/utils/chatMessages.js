// Shared by the messages page and the chat drawer.

const messageCache = new Map();
const conversationCache = new Map();
const MAX_CACHED_CHATS = 40;

const chatKey = (userId, conversationId) => `${userId}:${conversationId}`;

// Chats opened before show straight away while the latest messages load.
export const getCachedMessages = (userId, conversationId) =>
  messageCache.get(chatKey(userId, conversationId)) || null;

export const cacheMessages = (userId, conversationId, messages) => {
  const key = chatKey(userId, conversationId);
  messageCache.delete(key);
  messageCache.set(key, messages);
  if (messageCache.size > MAX_CACHED_CHATS) messageCache.delete(messageCache.keys().next().value);
};

export const getCachedConversations = (userId) => conversationCache.get(userId) || null;

export const cacheConversations = (userId, conversations) => {
  conversationCache.clear();
  conversationCache.set(userId, conversations);
};

/** Add a message once, replacing the "sending" copy shown while it was on its way. */
export const mergeMessage = (messages, incoming) => {
  const isSame = (message) =>
    message.id === incoming.id || (incoming.clientId && message.clientId === incoming.clientId);
  const index = messages.findIndex(isSame);
  if (index === -1) return [...messages, incoming];
  const merged = { ...messages[index], ...incoming, clientState: incoming.clientState };
  return messages.map((message, i) => (i === index ? merged : message));
};

/** Latest messages from the server, keeping any that are still sending or failed to send. */
export const mergeLoadedMessages = (loaded, current) => {
  const waiting = current.filter(
    (message) => message.clientState && !loaded.some((item) => item.id === message.id)
  );
  return [...loaded, ...waiting];
};

export const createPendingMessage = ({ user, userId, userRole, payload }) => {
  const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return {
    ...payload,
    id: `sending-${clientId}`,
    clientId,
    clientState: 'sending',
    senderId: userId,
    senderName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Staff',
    senderRole: userRole,
    messageType: payload.messageType || 'text',
    createdAt: new Date().toISOString(),
    readBy: [],
    reactions: [],
  };
};

export const announceChatRead = () => window.dispatchEvent(new CustomEvent('hms:chat-read'));
