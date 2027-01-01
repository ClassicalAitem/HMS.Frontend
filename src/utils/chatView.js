// Small text helpers shared by the messages page and the chat drawer.

const validDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !isNaN(date.getTime()) ? date : null;
};

const sameDay = (a, b) => a.toDateString() === b.toDateString();

export const formatTime = (value) =>
  validDate(value)?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) || "";

/** "Today", "Yesterday" or the date. */
export const formatDay = (value, now = new Date()) => {
  const date = validDate(value);
  if (!date) return "";
  if (sameDay(date, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

/** The time for today's messages, otherwise a short date. */
export const formatListTime = (value, now = new Date()) => {
  const date = validDate(value);
  if (!date) return "";
  const day = formatDay(value, now);
  if (day === "Today") return formatTime(value);
  if (day === "Yesterday") return day;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "2-digit" : undefined,
  });
};

export const isDifferentDay = (a, b) => {
  const first = validDate(a);
  const second = validDate(b);
  return !first || !second || !sameDay(first, second);
};

/** True when a message carries on from the one before it, so the name is not repeated. */
export const continuesPrevious = (previous, message) =>
  Boolean(previous) &&
  previous.senderId === message.senderId &&
  (previous.messageType || "text") === (message.messageType || "text") &&
  !isDifferentDay(previous.createdAt, message.createdAt) &&
  Math.abs(new Date(message.createdAt) - new Date(previous.createdAt)) < 5 * 60 * 1000;

export const readableRole = (role) => {
  const text = String(role || "staff").replace(/[-_]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const isGroupChat = (conv) => conv?.type === "role_group" || conv?.type === "group";
export const getConvTitle = (conv) => conv?.title || conv?.otherUser?.name || "Direct chat";

// Admin and HR have no one-to-one chats, except the ones that answer their announcements
export const isClosedDirect = (conv, isManagement) =>
  isManagement && conv?.type === "direct" && conv.targetRole !== "announcement-reply";

/** What a private reply shows above it, so the other person knows which announcement it answers. */
export const quoteAnnouncement = (msg) => ({
  id: msg.id,
  senderName: `${msg.senderName || "Staff"}, announcement`,
  content: msg.content,
});

export const describeConversation = (conv, userRole) => {
  if (conv?.type === "broadcast") return "Announcements from management";
  if (String(conv?.targetRole || "").startsWith("support:")) return "Help from the support team";
  if (conv?.type === "group") return "Group chat";
  if (conv?.isObserving && conv.people?.length) {
    return `${conv.people.map((person) => readableRole(person.role)).join(" and ")}, view only`;
  }
  if (conv?.type !== "role_group") return "Direct message";
  const crossDepartment =
    (conv.targetRole === "nurse" && (userRole === "doctor" || userRole === "surgeon")) ||
    (conv.targetRole === "doctor" && userRole === "nurse");
  if (crossDepartment) return "For emergencies between doctors and nurses";
  return "Department chat";
};

export const matchesChatSearch = (message, query) => {
  const text = query.trim().toLowerCase();
  return Boolean(text) && !message.isDeleted && Boolean(message.content?.toLowerCase().includes(text));
};

export const wasReadByOthers = (message, userId) =>
  Array.isArray(message.readBy) && message.readBy.some((reader) => reader.userId !== userId);
