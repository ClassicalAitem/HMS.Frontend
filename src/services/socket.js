// src/services/socket.js
import config from '@/config/env';
import { io } from 'socket.io-client';
// import { config } from '@/'; // adjust path to wherever `config` above lives

// Socket.io connects to the raw server host, not a REST path —
// strip the trailing /api/v1 (or whatever) off API_BASE_URL.
const SOCKET_URL = config.API_BASE_URL.replace(/\/api(\/v\d+)?\/?$/, '');

// How long to wait before trying again when the server refused or ended the connection.
const RETRY_MS = 15000;

let socket = null;
let identity = null;
let connectedAs = null;
let retryTimer = null;
const joinedChats = new Set();

const stopRetrying = () => {
  clearTimeout(retryTimer);
  retryTimer = null;
};

// Dropped connections come back by themselves. A refused one does not, so try again: by then there
// may be a new sign-in token.
const retryIfRefused = () => {
  if (socket.active || !identity || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (identity && !socket.connected) socket.connect();
  }, RETRY_MS);
};

export const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      // Read on every connection, so a reconnect always sends the latest sign-in token.
      auth: (send) => send({ token: localStorage.getItem('token') }),
    });
    socket.on('connect', () => {
      stopRetrying();
      // Only servers from before the token check read this. Remove it once every server checks the token.
      if (identity) socket.emit('register', identity);
      joinedChats.forEach((conversationId) => socket.emit('chat:join', { conversationId }));
    });
    socket.on('connect_error', retryIfRefused);
    socket.on('disconnect', retryIfRefused);
  }
  return socket;
};

export const connectSocket = ({ userId, role }) => {
  const s = getSocket();
  identity = { userId, role };
  // Someone else signed in on this page: connect again with their token.
  if (connectedAs && connectedAs !== userId) {
    s.disconnect();
    joinedChats.clear();
  }
  connectedAs = userId;
  if (!s.connected) {
    stopRetrying();
    s.connect();
  }
  return s;
};

/** Live updates for an opened chat. Joined again after every reconnect. */
export const joinChat = (conversationId) => {
  joinedChats.add(conversationId);
  const s = getSocket();
  if (s.connected) s.emit('chat:join', { conversationId });
};

export const disconnectSocket = () => {
  identity = null;
  connectedAs = null;
  joinedChats.clear();
  stopRetrying();
  socket?.disconnect();
};
