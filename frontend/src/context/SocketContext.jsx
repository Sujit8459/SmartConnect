import { createContext, useContext, useEffect, useState } from 'react';
import { getSocket } from '../services/socket';
import { useAuth } from './AuthContext';
import api from '../services/api';

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [onlineUsers,  setOnlineUsers]  = useState(new Set());
  const [totalUnread,  setTotalUnread]  = useState(0);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    const s = getSocket();
    let refreshTimer = null;

    const refreshUnread = () => {
      api.get('/chats')
        .then(({ data }) => {
          if (cancelled) return;
          const unread = (data.chats || []).reduce((sum, chat) => sum + (chat.unreadCount || 0), 0);
          setTotalUnread(unread);
        })
        .catch(() => {});
    };

    const scheduleUnreadRefresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refreshUnread, 150);
    };

    refreshUnread();

    if (s) {
      setSocket(s);
      s.on('new_message', scheduleUnreadRefresh);
      s.on('messages_seen', scheduleUnreadRefresh);

      s.on('user_online', ({ userId }) => {
        setOnlineUsers(prev => new Set([...prev, userId]));
      });
      s.on('user_offline', ({ userId }) => {
        setOnlineUsers(prev => { const n = new Set(prev); n.delete(userId); return n; });
      });
    }
    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      if (s) {
        s.off('new_message', scheduleUnreadRefresh);
        s.off('messages_seen', scheduleUnreadRefresh);
        s.off('user_online');
        s.off('user_offline');
      }
    };
  }, [user]);

  const isOnline = (userId) => onlineUsers.has(userId?.toString());
  const clearUnread = () => setTotalUnread(0);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers, isOnline, totalUnread, clearUnread }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
