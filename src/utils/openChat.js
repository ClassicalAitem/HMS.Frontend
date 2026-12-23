// Which chat each part of the app has on screen, so its messages do not also pop up.
const openChats = new Map();

export const setOpenChat = (place, conversationId) => {
  if (conversationId) openChats.set(place, conversationId);
  else openChats.delete(place);
};

export const isChatOnScreen = (conversationId) =>
  document.visibilityState === "visible" && [...openChats.values()].includes(conversationId);

/** Opens a chat from anywhere. The header decides between the side drawer and the messages page. */
export const openChat = (conversationId) =>
  window.dispatchEvent(new CustomEvent("hms:open-chat", { detail: { conversationId } }));
