import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Search } from 'lucide-react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import { format, isToday, isYesterday } from 'date-fns';
import toast from 'react-hot-toast';

function msgTime(date) {
  const d = new Date(date);
  if (isToday(d))     return format(d, 'h:mm a');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'dd/MM/yy');
}

export default function ChatsPage() {
  const [chats,      setChats]      = useState([]);
  const [lists,      setLists]      = useState([]);
  const [activeList, setActiveList] = useState('all');
  const [hiddenIds,  setHiddenIds]  = useState({ userIds:[], communityIds:[], hideAll:false });
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState('');
  const { isOnline, socket } = useSocket();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const [chatsRes, listsRes, hiddenRes] = await Promise.all([
        api.get('/chats'),
        api.get('/lists'),
        api.get('/lists/dnd/hidden'),
      ]);
      setChats(chatsRes.data.chats);
      setLists(listsRes.data.lists);
      setHiddenIds(hiddenRes.data);
    } catch {}
    finally { setLoading(false); }
  }, []);

  const refreshChats = useCallback(() => {
    load();
  }, [load]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!socket) return;
    let refreshTimer = null;
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refreshChats, 150);
    };
    const onUnfriended = ({ chatId }) => setChats(p => p.filter(c => c._id !== chatId));

    socket.on('new_message',  scheduleRefresh);
    socket.on('messages_seen', scheduleRefresh);
    socket.on('unfriended',   onUnfriended);

    return () => {
      clearTimeout(refreshTimer);
      socket.off('new_message', scheduleRefresh);
      socket.off('messages_seen', scheduleRefresh);
      socket.off('unfriended', onUnfriended);
    };
  }, [socket, refreshChats]);

  const visible = chats.filter(ch => {
    const id = ch.otherUser?._id?.toString();
    if (hiddenIds.hideAll) return false;
    if (hiddenIds.userIds?.includes(id)) return false;
    return true;
  });

  const byList = activeList === 'all' ? visible : (() => {
    const list = lists.find(l => l._id === activeList);
    if (!list) return visible;
    const ids = list.members.map(m => m.refId?.toString());
    return visible.filter(ch => ids.includes(ch.otherUser?._id?.toString()));
  })();

  const filtered = byList.filter(c =>
    !search || c.otherUser?.username?.toLowerCase().includes(search.toLowerCase())
  );

  const dndCount = chats.length - visible.length;

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%' }}>
      <div style={{ width:32, height:32, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'var(--bg-base)' }}>

      {/* Header */}
      <div style={{ padding:'16px', background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
          <h1 style={{ fontSize:22, fontWeight:700, color:'var(--text-primary)' }}>Messages</h1>
          <Link to="/discover" className="btn-primary" style={{ fontSize:13, padding:'6px 14px', textDecoration:'none' }}>
            + Find People
          </Link>
        </div>
        <div style={{ position:'relative' }}>
          <Search size={15} style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'var(--text-faint)' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search conversations..."
            style={{ width:'100%', background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:12, padding:'8px 12px 8px 36px', color:'var(--text-primary)', fontSize:14, outline:'none', boxSizing:'border-box' }}
          />
        </div>
      </div>

      {/* List filter pills */}
      {lists.length > 0 && (
        <div style={{ display:'flex', gap:6, padding:'8px 16px', overflowX:'auto', background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)' }}>
          <button onClick={() => setActiveList('all')} style={{ flexShrink:0, padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:600, border:'none', cursor:'pointer', background:activeList==='all'?'var(--accent)':'var(--bg-elevated)', color:activeList==='all'?'#fff':'var(--text-muted)' }}>
            All
          </button>
          {lists.map(l => (
            <button key={l._id} onClick={() => setActiveList(l._id)} style={{ flexShrink:0, padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:600, border:'none', cursor:'pointer', background:activeList===l._id?l.color:'var(--bg-elevated)', color:activeList===l._id?'#fff':'var(--text-muted)' }}>
              {l.name}
            </button>
          ))}
        </div>
      )}

      {/* DND banner */}
      {dndCount > 0 && (
        <button onClick={() => navigate('/hidden')} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 16px', background:'var(--accent-dim)', border:'none', borderBottom:'1px solid var(--bg-elevated)', cursor:'pointer', width:'100%', textAlign:'left' }}>
          <Lock size={14} color="var(--accent-light)" />
          <span style={{ fontSize:13, color:'var(--accent-light)', fontWeight:500, flex:1 }}>
            {dndCount} chat{dndCount > 1 ? 's' : ''} hidden by Do Not Disturb
          </span>
          <span style={{ fontSize:12, color:'var(--text-faint)' }}>View</span>
        </button>
      )}

      {/* Chat list */}
      <div style={{ flex:1, overflowY:'auto', borderTop:'1px solid var(--bg-border)', background:'var(--bg-base)' }}>
        {filtered.length === 0 ? (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:16, padding:'0 32px', textAlign:'center' }}>
            <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--bg-elevated)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <svg width="32" height="32" fill="none" viewBox="0 0 24 24" stroke="var(--text-faint)" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
              </svg>
            </div>
            <div>
              <p style={{ color:'var(--text-muted)', fontWeight:600 }}>{search ? 'No results' : 'No conversations yet'}</p>
              <p style={{ color:'var(--text-faint)', fontSize:13, marginTop:4 }}>Discover people and send a chat request</p>
            </div>
            {!search && <Link to="/discover" className="btn-primary" style={{ textDecoration:'none' }}>Find People</Link>}
          </div>
        ) : filtered.map(chat => {
          const other   = chat.otherUser;
          const online  = other && isOnline(other._id);
          const lastMsg = chat.lastMessage;

          return (
            <div
              key={chat._id}
              onClick={() => {
  setChats(prev => prev.map(ch =>
    ch._id === chat._id ? { ...ch, unreadCount: 0 } : ch
  ));
  navigate(`/chats/${chat._id}`);
}}
              style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 16px', cursor:'pointer', borderBottom:'1px solid var(--bg-border)', transition:'background 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ position:'relative', flexShrink:0 }}>
                <img
                  src={other?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${other?.username}`}
                  style={{ width:52, height:52, borderRadius:'50%', objectFit:'cover' }}
                  alt=""
                />
                {online && <span style={{ position:'absolute', bottom:1, right:1, width:13, height:13, background:'var(--online)', borderRadius:'50%', border:'2px solid var(--bg-base)' }} />}
              </div>

              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:3 }}>
                  <span style={{ fontWeight:600, color:'var(--text-primary)', fontSize:15 }}>
                    {other?.username || 'Unknown'}
                  </span>
                  {lastMsg && <span style={{ fontSize:11, color:'var(--text-faint)', flexShrink:0, marginLeft:8 }}>{msgTime(lastMsg.createdAt)}</span>}
                </div>
                <p style={{ fontSize:13, color:'var(--text-faint)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                  {lastMsg
                    ? lastMsg.type === 'text'
                      ? (lastMsg.iv ? 'Encrypted message' : lastMsg.content)
                      : lastMsg.type
                    : online ? 'Online' : 'Tap to start chatting'}
                </p>
              </div>

              {chat.unreadCount > 0 && (
                <span style={{ minWidth:20, height:20, borderRadius:10, background:'var(--accent)', color:'#fff', fontSize:11, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', padding:'0 5px', flexShrink:0 }}>
                  {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
