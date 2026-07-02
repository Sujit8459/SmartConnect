import { io } from 'socket.io-client';

let socket = null;

export const initSocket = (token) => {
  // If already connected with same token, reuse
  if (socket?.connected && socket.auth?.token === token) return socket;

  // Disconnect stale socket before creating new one
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });

  if (import.meta.env.DEV) {
    socket.on('connect',       () => console.log('Socket connected:', socket.id));
    socket.on('disconnect',    (r) => console.log('Socket disconnected:', r));
    socket.on('connect_error', (e) => console.error('Socket error:', e.message));
  }

  return socket;
};

export const getSocket    = () => socket;
export const updateSocketToken = (token) => {
  if (socket) socket.auth = { token };
};

export const disconnectSocket = () => {
  if (socket) { socket.disconnect(); socket = null; }
};
