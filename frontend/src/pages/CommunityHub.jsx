import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Hash, Volume2, Megaphone, Image, BookOpen,
  Settings, Users, Plus, Send, Paperclip, Mic, MicOff, X,
  Pin, AtSign, Bell, Search, Shield, Calendar, Trash2, UserX,
  AlertTriangle, CheckCircle, Crown, Star, MessageSquare, Radio,
  LogOut, Edit3, MoreVertical, Headphones, Video,
  Lock, Globe, Globe2, Eye, EyeOff, ThumbsUp, Heart, Laugh, Zap,
  CalendarPlus, Clock, Ban, UserCheck, Unlock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import api from '../services/api';
import { format, isToday, isYesterday, formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';
import { confirmAction, promptInput } from '../utils/uiDialogs';

/* 
   CONSTANTS / HELPERS
 */
const CHANNEL_ICONS = {
  text:         <Hash size={16} />,
  announcement: <Megaphone size={16} />,
  media:        <Image size={16} />,
  voice:        <Volume2 size={16} />,
  stage:        <Radio size={16} />,
  rules:        <BookOpen size={16} />,
};

const ROLE_BADGE = {
  admin:     { label: 'Admin',     color: 'var(--danger)', bg: 'rgba(248,113,113,0.15)' },
  moderator: { label: 'Mod',       color: 'var(--warning)', bg: 'rgba(251,191,36,0.15)'  },
  member:    { label: 'Member',    color: 'var(--text-muted)', bg: 'rgba(148,163,184,0.1)'  },
};

const EVENT_TYPE_LABELS = {
  voice: 'Voice',
  stage: 'Stage',
  text: 'Text',
  external: 'External',
};

const QUICK_REACTIONS = ['','','','','',''];

function dateSeparator(date) {
  const d = new Date(date);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMMM d, yyyy');
}

function groupByDate(messages) {
  const groups = [];
  let lastDate = null;
  messages.forEach(m => {
    const d = format(new Date(m.createdAt), 'yyyy-MM-dd');
    if (d !== lastDate) { groups.push({ type: 'sep', date: m.createdAt, key: `sep-${m._id}` }); lastDate = d; }
    groups.push({ type: 'msg', msg: m, key: m._id });
  });
  return groups;
}

/*  Styles  */
const C = {
  sidebar:    { width: 240, flexShrink: 0, background: '#111827', display: 'flex', flexDirection: 'column', height: '100%', borderRight: '1px solid var(--bg-elevated)' },
  channelItem:{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px 5px 12px', borderRadius: 6, cursor: 'pointer', color: 'var(--text-faint)', fontSize: 14, fontWeight: 500, transition: 'all 0.1s' },
  catHeader:  { display: 'flex', alignItems: 'center', gap: 4, padding: '16px 8px 4px 8px', fontSize: 11, fontWeight: 700, color: 'var(--bg-subtle)', textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer' },
  topbar:     { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--bg-elevated)', background: 'var(--bg-surface)', minHeight: 52 },
main: { flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-base)', overflow: 'hidden', position: 'relative' },
  msgArea:    { flex: 1, overflowY: 'auto', padding: '0 16px' },
  inputBar:   { padding: '0 16px 16px', background: 'var(--bg-base)' },
  inputWrap:  { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-elevated)', borderRadius: 12, padding: '8px 12px' },
 memberSide: { position:'absolute', top:0, right:0, bottom:0, width:240, flexShrink:0, background:'#111827', borderLeft:'1px solid var(--bg-elevated)', overflowY:'auto', padding:'16px 8px', zIndex:10 },
};

/* 
   MAIN COMPONENT
 */
export default function CommunityHub() {
  const { communityId, inviteCode } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket } = useSocket();
  const { communityWallpaperStyle } = useTheme();
  const [showEmoji, setShowEmoji] = useState(false);
  // Core state
  const [community,   setCommunity]   = useState(null);
  const [membership,  setMembership]  = useState(null);
  const [channels,    setChannels]    = useState([]);
  const [activeChannel, setActiveChannel] = useState(null);
  const [messages,    setMessages]    = useState([]);
  const [members,     setMembers]     = useState([]);
  const [events,      setEvents]      = useState([]);

  // UI state
  const [loading,       setLoading]       = useState(true);
  const [sending,       setSending]       = useState(false);
  const [text,          setText]          = useState('');
  const [showMembers,   setShowMembers]   = useState(true);
  const [mediaFile,     setMediaFile]     = useState(null);
  const [mediaPreview,  setMediaPreview]  = useState(null);
  const [typingUsers,   setTypingUsers]   = useState([]);
  const [pinnedMsgs,    setPinnedMsgs]    = useState([]);
  const [showPinned,    setShowPinned]    = useState(false);
  const [showSettings,  setShowSettings]  = useState(false);
  const [showEvents,    setShowEvents]    = useState(false);
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [showSearch,    setShowSearch]    = useState(false);
  const [searchQ,       setSearchQ]       = useState('');
  const [replyTo,       setReplyTo]       = useState(null);
  const [contextMenu,   setContextMenu]   = useState(null);

  // Voice
  const [voiceChannel, setVoiceChannel] = useState(null);
  const [isMuted,      setIsMuted]      = useState(false);
  const [isDeafened,   setIsDeafened]   = useState(false);
  const [voiceUsers,   setVoiceUsers]   = useState({});

  // Recording
  const [isRecording,  setIsRecording]  = useState(false);
  const [recordedBlob, setRecordedBlob] = useState(null);

  const bottomRef   = useRef(null);
  const inputRef    = useRef(null);
  const fileInput   = useRef(null);
  const typingTimer = useRef(null);
  const mediaRec    = useRef(null);
  const audioChunks = useRef([]);
  const messageRefs = useRef({});

  const isAdmin = membership?.role === 'admin';
  const isMod   = ['admin','moderator'].includes(membership?.role);
  const canCreateEvent = isMod
    || community?.eventCreationMode === 'open'
    || community?.eventCreationMode === 'approval'
    || membership?.canCreateEvents;
  const eventCreationHint = isMod
    ? 'You can create events as a moderator.'
    : community?.eventCreationMode === 'open'
      ? 'Everyone in this community can create events.'
      : community?.eventCreationMode === 'approval'
        ? 'You can submit an event for admin approval.'
        : membership?.canCreateEvents
          ? 'You can create events because an admin enabled it for you.'
          : 'Only admins, moderators, or approved members can create events in this community.';
  const isAttendingEvent = (event) => (event.attendees || []).some(attendee => {
    if (!attendee) return false;
    if (typeof attendee === 'string') return attendee === user._id;
    return attendee._id === user._id || attendee.toString?.() === user._id;
  });

  const refreshEvents = useCallback(async (targetId = communityId) => {
    try {
      const { data } = await api.get(`/communities/${targetId}/events`);
      setEvents(data.events || []);
    } catch {}
  }, [communityId]);

  /*  Load community (or join via invite)  */
  useEffect(() => {
    const load = async () => {
      try {
        // Invite link flow: /community/join/:inviteCode
        let targetId = communityId;
        if (inviteCode) {
          try {
            const { data } = await api.get(`/communities/join/${inviteCode}`);
            if (data.success) {
              targetId = data.community._id;
              if (!data.alreadyMember) toast.success('Joined community via invite!');
              navigate(`/community/${targetId}`, { replace: true });
              return; // useEffect will re-run with communityId set
            }
          } catch (err) {
            toast.error(err.response?.data?.message || 'Invalid invite link');
            navigate('/community');
            return;
          }
        }

        if (!targetId) { navigate('/community'); return; }

        const [commRes, memRes, evtRes] = await Promise.all([
          api.get(`/communities/${targetId}`),
          api.get(`/communities/${targetId}/members`),
          api.get(`/communities/${targetId}/events`),
        ]);
        const { community: c, membership: m, channels: chs } = commRes.data;
        if (!m) { toast.error('You are not a member of this community'); navigate('/community'); return; }
        setCommunity(c);
        setMembership(m);
        setChannels(chs || []);
        setMembers(memRes.data.members || []);
        setEvents(evtRes.data.events || []);
        // Open first text channel
        const first = (chs || []).find(ch => ['text','announcement','media','rules'].includes(ch.type));
        if (first) setActiveChannel(first);
      } catch { navigate('/community'); }
      finally { setLoading(false); }
    };
    load();
  }, [communityId, inviteCode, navigate]);

  /*  Load channel messages  */
  useEffect(() => {
    if (!activeChannel || ['voice','stage'].includes(activeChannel.type)) return;
    const load = async () => {
      try {
        const { data } = await api.get(`/communities/${communityId}/channels/${activeChannel._id}/messages`);
        setMessages(data.messages || []);
        // Pinned
        const pinned = (data.messages || []).filter(m => m.isPinned);
        setPinnedMsgs(pinned);
      } catch {}
    };
    load();
  }, [activeChannel, communityId]);

  /*  Scroll to bottom  */
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  /*  Socket  */
  useEffect(() => {
    if (!socket || !activeChannel) return;
    socket.emit('join_community', communityId);
    socket.emit('join_channel', { communityId, channelId: activeChannel._id });

    const onMsg = ({ channelId, message }) => {
      if (channelId !== activeChannel._id) return;
      setMessages(prev => {
        // Dedup: never add a message whose _id already exists
        if (prev.some(m => m._id === message._id)) return prev;
        return [...prev, message];
      });
    };
    const onDel = ({ messageId }) => setMessages(prev => prev.filter(m => m._id !== messageId));
    const onTyping = ({ channelId, alias, isTyping }) => {
      if (channelId !== activeChannel._id) return;
      setTypingUsers(prev => isTyping ? [...new Set([...prev, alias])] : prev.filter(a => a !== alias));
    };
    const onReact = ({ messageId, reactions }) => {
      setMessages(prev => prev.map(m => m._id === messageId ? { ...m, reactions } : m));
    };
    const onVoice = ({ channelId: cId, users }) => {
      setVoiceUsers(prev => ({ ...prev, [cId]: users }));
    };

    const onDeleted = ({ communityId: cId }) => {
      if (cId === communityId) { toast.error('This community was deleted'); navigate('/community'); }
    };

    socket.on('new_channel_message', onMsg);
    socket.on('channel_message_deleted', onDel);
    socket.on('channel_typing', onTyping);
    socket.on('message_reaction', onReact);
    socket.on('voice_state_update', onVoice);
    socket.on('community_deleted', onDeleted);

    return () => {
      socket.emit('leave_channel', { communityId, channelId: activeChannel._id });
      socket.off('new_channel_message', onMsg);
      socket.off('channel_message_deleted', onDel);
      socket.off('channel_typing', onTyping);
      socket.off('message_reaction', onReact);
      socket.off('voice_state_update', onVoice);
      socket.off('community_deleted', onDeleted);
    };
  }, [socket, communityId, activeChannel]);

  /*  Send message  */
  const sendMessage = async () => {
    if (!text.trim() && !mediaFile && !recordedBlob) return;
    if (!activeChannel || ['voice','stage'].includes(activeChannel.type)) return;
    if (membership?.isMuted || membership?.isTimedOut) { toast.error('You are muted'); return; }
    setSending(true);
    const sentText = text.trim();
    try {
      const fd = new FormData();
      if (sentText) fd.append('content', sentText);
      if (replyTo) fd.append('replyTo', replyTo._id);

      if (recordedBlob) {
        fd.append('media', recordedBlob, 'voice-note.webm');
        fd.append('type', 'voice-note');
      } else if (mediaFile) {
        fd.append('media', mediaFile, mediaFile.name);
        const m = mediaFile.type;
        fd.append('type', m.startsWith('image/') ? 'image' : m.startsWith('video/') ? 'video' : m.startsWith('audio/') ? 'voice-note' : 'text');
      } else {
        fd.append('type', 'text');
      }

      // Don't optimistically add — socket broadcast delivers the message to everyone
      // including the sender, avoiding the duplicate. Just clear the input.
      await api.post(`/communities/${communityId}/channels/${activeChannel._id}/messages`, fd);
      setText(''); setMediaFile(null); setMediaPreview(null); setRecordedBlob(null); setReplyTo(null);
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to send'); }
    finally { setSending(false); }
  };

  /*  Typing indicator  */
  const handleTyping = (val) => {
    setText(val);
    if (!socket || !activeChannel || !membership) return;
    socket.emit('channel_typing_start', { communityId, channelId: activeChannel._id, alias: membership.anonymousAlias });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('channel_typing_stop', { communityId, channelId: activeChannel._id, alias: membership.anonymousAlias });
    }, 1500);
  };

  /*  File select  */
  const handleFile = (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 100 * 1024 * 1024) { toast.error('Max 100MB'); return; }
    setMediaFile(f);
    if (f.type.startsWith('image/')) setMediaPreview(URL.createObjectURL(f));
  };

  /*  Voice recording  */
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks.current = [];
      // Pick best supported MIME type
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const options = mimeType ? { mimeType } : {};
      mediaRec.current = new MediaRecorder(stream, options);
      mediaRec.current.ondataavailable = e => {
        if (e.data && e.data.size > 0) audioChunks.current.push(e.data);
      };
      mediaRec.current.onstop = () => {
        const blob = new Blob(audioChunks.current, { type: mediaRec.current.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      mediaRec.current.start(100); // timeslice every 100ms
      setIsRecording(true);
    } catch (err) {
      toast.error(err.name === 'NotAllowedError' ? 'Microphone permission denied — check browser settings' : 'Could not start recording');
    }
  };
  const stopRec = () => {
    if (mediaRec.current && mediaRec.current.state !== 'inactive') mediaRec.current.stop();
    setIsRecording(false);
  };

  /*  React to message  */
  const reactMsg = async (msgId, emoji) => {
    try {
      await api.post(`/communities/${communityId}/channels/${activeChannel._id}/messages/${msgId}/react`, { emoji });
    } catch {}
  };

  /*  Delete message  */
  const deleteMsg = async (msgId) => {
    try {
      await api.delete(`/communities/${communityId}/channels/${activeChannel._id}/messages/${msgId}`);
      setMessages(prev => prev.filter(m => m._id !== msgId));
    } catch { toast.error('Failed to delete'); }
    setContextMenu(null);
  };

  /*  Pin message  */
  const pinMsg = async (msgId) => {
    try {
      await api.post(`/communities/${communityId}/channels/${activeChannel._id}/messages/${msgId}/pin`);
      setMessages(prev => prev.map(m => m._id === msgId ? { ...m, isPinned: true } : m));
      toast.success('Message pinned');
    } catch {}
    setContextMenu(null);
  };

  /*  Join/leave voice channel  */
  const joinVoice = (ch) => {
    if (voiceChannel) { socket?.emit('voice_leave', { channelId: voiceChannel._id, communityId }); }
    setVoiceChannel(ch);
    socket?.emit('voice_join', { communityId, channelId: ch._id });
  };
  const leaveVoice = () => {
    if (!voiceChannel) return;
    socket?.emit('voice_leave', { channelId: voiceChannel._id, communityId });
    setVoiceChannel(null);
  };

  /*  Channel select  */
  const selectChannel = (ch) => {
    if (ch.type === 'voice' || ch.type === 'stage') { joinVoice(ch); return; }
    if (activeChannel?._id !== ch._id) {
      if (activeChannel) socket?.emit('leave_channel', { communityId, channelId: activeChannel._id });
      setActiveChannel(ch); setMessages([]); setTypingUsers([]);
    }
  };

  /*Scroll msg function*/
  const scrollToMessage = (messageId) => {
  const element = messageRefs.current[messageId];

  if (element) {
    element.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });

    element.style.background = "rgba(124,58,237,0.2)";

    setTimeout(() => {
      element.style.background = "";
    }, 2000);
  }
};

  /*  Add channel  */
  const addChannel = async (type) => {
    const name = await promptInput({
      title: `New ${type} channel`,
      placeholder: 'Channel name',
      confirmText: 'Create',
    });
    if (!name) return;
    try {
      const { data } = await api.post(`/communities/${communityId}/channels`, { name, type, category: type === 'voice' ? 'Voice Channels' : 'Text Channels' });
      setChannels(prev => [...prev, data.channel]);
      toast.success(`#${name} created`);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  /*  Member action  */
  const memberAction = async (memberId, action, duration) => {
    try {
      await api.put(`/communities/${communityId}/members/${memberId}/action`, { action, duration });
      toast.success(`${action} performed`);
      const memRes = await api.get(`/communities/${communityId}/members`);
      setMembers(memRes.data.members);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', background:'var(--bg-base)' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ width:40, height:40, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 12px' }} />
        <p style={{ color:'var(--bg-subtle)' }}>Loading community...</p>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  /*  Group channels by category  */
  const channelGroups = channels.reduce((acc, ch) => {
    const cat = ch.category || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(ch);
    return acc;
  }, {});

  const filteredMessages = searchQ
    ? messages.filter(m => m.content?.toLowerCase().includes(searchQ.toLowerCase()))
    : messages;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', position:'relative' }}>

      {/* Community header */}
      <div style={{ padding:'12px 16px', paddingRight: showMembers ? 272 : 16, background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)', display:'flex', alignItems:'center', gap:12 }}>
        <div style={{ width:36, height:36, borderRadius:12, overflow:'hidden', flexShrink:0, background: community?.theme?.background || '#1a1a2e', display:'flex', alignItems:'center', justifyContent:'center' }}>
          {community?.icon?.url
            ? <img src={community.icon.url} style={{ width:'100%', height:'100%', objectFit:'cover' }} alt="" />
            : <span style={{ color:'#fff', fontWeight:700, fontSize:14 }}>{community?.name?.[0]?.toUpperCase()}</span>}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <p style={{ color:'var(--text-primary)', fontWeight:700, fontSize:15, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{community?.name}</p>
          <p style={{ color:'var(--text-faint)', fontSize:12 }}>{community?.memberCount} members</p>
        </div>
        <div style={{ display:'flex', gap:4 }}>
          {pinnedMsgs.length > 0 && (
            <button onClick={() => setShowPinned(p => !p)} style={{ background:showPinned ? 'var(--accent-dim)' : 'none', border:'none', color: showPinned ? 'var(--accent-light)' : 'var(--text-faint)', cursor:'pointer', padding:8, borderRadius:8 }} title="Pinned">
              <Pin size={18} />
            </button>
          )}
          <button onClick={() => setShowSearch(p => !p)} style={{ background:showSearch ? 'var(--accent-dim)' : 'none', border:'none', color: showSearch ? 'var(--accent-light)' : 'var(--text-faint)', cursor:'pointer', padding:8, borderRadius:8 }} title="Search">
            <Search size={18} />
          </button>
          <button onClick={() => setShowEvents(p => !p)} style={{ background:showEvents ? 'var(--accent-dim)' : 'none', border:'none', color: showEvents ? 'var(--accent-light)' : 'var(--text-faint)', cursor:'pointer', padding:8, borderRadius:8 }} title="Events">
            <Calendar size={18} />
          </button>
          <button onClick={() => setShowMembers(p => !p)} style={{ background:showMembers ? 'var(--accent-dim)' : 'none', border:'none', color: showMembers ? 'var(--accent-light)' : 'var(--text-faint)', cursor:'pointer', padding:8, borderRadius:8 }} title="Members">
            <Users size={18} />
          </button>
          {isMod && (
            <button onClick={() => setShowSettings(true)} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', padding:8, borderRadius:8 }} title="Settings">
              <Settings size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Top channel tabs */}
      <div style={{ display:'flex', background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)', overflowX:'auto', padding:'0 8px', paddingRight: showMembers ? 264 : 8 }}>
        {channels.filter(ch => ch.isActive !== false).map(ch => {
          const isActive = activeChannel?._id === ch._id;
          const inVoice  = voiceChannel?._id === ch._id;
          return (
            <button key={ch._id} onClick={() => selectChannel(ch)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'11px 14px',
              background:'none', border:'none', cursor:'pointer', whiteSpace:'nowrap',
              color: isActive ? 'var(--accent-light)' : inVoice ? 'var(--online)' : 'var(--text-faint)',
              borderBottom: isActive ? '2px solid var(--accent)' : '2px solid transparent',
              fontSize:13, fontWeight: isActive ? 600 : 400, flexShrink:0,
              transition:'color 0.15s, border-color 0.15s',
            }}>
              {CHANNEL_ICONS[ch.type] || <Hash size={14} />}
              {ch.name}
              {ch.slowMode > 0 && <span style={{ fontSize:10, color:'var(--warning)', marginLeft:2 }}>{ch.slowMode}s</span>}
            </button>
          );
        })}
        {isMod && (
          <button onClick={() => addChannel('text')} style={{ display:'flex', alignItems:'center', gap:4, padding:'11px 12px', background:'none', border:'none', cursor:'pointer', color:'var(--text-faint)', fontSize:13, flexShrink:0, borderBottom:'2px solid transparent' }}>
            <Plus size={14} /> New
          </button>
        )}
      </div>

      {/*  MAIN CHAT AREA  */}
      <div style={C.main}>
        {/* Search bar */}
        {showSearch && (
          <div style={{ padding:'8px 16px', borderBottom:'1px solid var(--bg-elevated)', background:'var(--bg-surface)' }}>
            <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--bg-elevated)', borderRadius:10, padding:'6px 12px' }}>
              <Search size={14} color="var(--text-faint)" />
              <input autoFocus value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search messages..."
                style={{ flex:1, background:'none', border:'none', color:'var(--text-primary)', fontSize:14, outline:'none' }} />
              {searchQ && <button onClick={() => setSearchQ('')} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer' }}><X size={14} /></button>}
            </div>
          </div>
        )}

        {/* Pinned messages panel */}
        {showPinned && pinnedMsgs.length > 0 && (
          <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--bg-elevated)', background:'var(--bg-surface)', maxHeight:200, overflowY:'auto' }}>
            <p style={{ fontSize:11, fontWeight:700, color:'var(--accent-light)', marginBottom:8, textTransform:'uppercase', letterSpacing:'0.08em', display:'flex', alignItems:'center', gap:6 }}>
              <Pin size={12} /> Pinned Messages
            </p>
            {pinnedMsgs.map(m => (
              <div key={m._id} style={{ background:'var(--accent-dim)', border:'1px solid var(--accent-dim)', borderRadius:8, padding:'8px 12px', marginBottom:6 }}>
                <p style={{ fontSize:11, color:'var(--accent)', marginBottom:2 }}>{m.senderAlias}</p>
                <p style={{ fontSize:13, color:'var(--text-secondary)' }}>{m.content}</p>
              </div>
            ))}
          </div>
        )}

        {/* Events panel */}
        {showEvents && (
          <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--bg-elevated)', background:'var(--bg-surface)', maxHeight:240, overflowY:'auto' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
              <p style={{ fontSize:11, fontWeight:700, color:'var(--warning)', textTransform:'uppercase', letterSpacing:'0.08em', display:'flex', alignItems:'center', gap:6 }}>
                <Calendar size={12} /> Scheduled Events
              </p>
              {canCreateEvent && (
                <button onClick={() => setShowCreateEvent(true)}
                  style={{ display:'flex', alignItems:'center', gap:6, background:'rgba(251,191,36,0.15)', border:'none', color:'var(--warning)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>
                  <CalendarPlus size={13} /> New Event
                </button>
              )}
            </div>
            <p style={{ color: canCreateEvent ? 'var(--text-faint)' : 'var(--warning)', fontSize:12, marginBottom:10 }}>
              {eventCreationHint}
            </p>
            {events.length === 0
              ? <p style={{ color:'var(--bg-subtle)', fontSize:13, textAlign:'center', padding:'12px 0' }}>No upcoming events</p>
              : events.map(ev => {
                  const canDelete = isAdmin || ev.creator?._id === user._id || ev.creator === user._id;
                  const isPending = ev.approvalStatus === 'pending';
                  const isRejected = ev.approvalStatus === 'rejected';
                  const isAttending = isAttendingEvent(ev);
                  return (
                    <div key={ev._id} style={{ display:'flex', alignItems:'center', gap:12, padding:'8px 12px', background:'var(--bg-elevated)', borderRadius:10, marginBottom:6 }}>
                      <div style={{ width:36, height:36, borderRadius:10, background:'rgba(251,191,36,0.1)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <Calendar size={16} color="var(--warning)" />
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <p style={{ fontWeight:600, color:'var(--text-primary)', fontSize:13, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ev.title}</p>
                        <p style={{ fontSize:11, color:'var(--text-faint)', display:'flex', alignItems:'center', gap:4 }}>
                          <Clock size={10} /> {format(new Date(ev.startsAt), 'MMM d, yyyy · h:mm a')}
                        </p>
                        <p style={{ fontSize:11, color:'var(--bg-subtle)', marginTop:2 }}>
                          {EVENT_TYPE_LABELS[ev.type] || 'Event'}
                          {ev.channel?.name ? ` • #${ev.channel.name}` : ''}
                          {` • ${ev.attendees?.length || 0} going`}
                        </p>
                        {ev.description && <p style={{ fontSize:11, color:'var(--bg-subtle)', marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ev.description}</p>}
                        {isPending && <p style={{ fontSize:11, color:'var(--warning)', marginTop:2 }}>Pending admin approval</p>}
                        {isRejected && <p style={{ fontSize:11, color:'var(--danger)', marginTop:2 }}>Rejected{ev.rejectionReason ? `: ${ev.rejectionReason}` : ''}</p>}
                      </div>
                      <div style={{ display:'flex', gap:4, flexShrink:0 }}>
                        {ev.approvalStatus === 'approved' && (
                          <button onClick={async () => {
                            try {
                              await api.post(`/communities/${communityId}/events/${ev._id}/attend`);
                              toast.success(isAttending ? 'RSVP removed' : 'RSVP saved');
                              refreshEvents();
                            } catch { toast.error('Failed'); }
                          }} style={{ background:isAttending ? 'rgba(52,211,153,0.15)' : 'var(--accent-dim)', border:'none', color:isAttending ? 'var(--online)' : 'var(--accent-light)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>
                            {isAttending ? 'Going' : 'RSVP'}
                          </button>
                        )}
                        {isMod && isPending && (
                          <>
                            <button onClick={async () => {
                              try {
                                await api.patch(`/communities/${communityId}/events/${ev._id}/review`, { action:'approve' });
                                toast.success('Event approved');
                                refreshEvents();
                              } catch (err) { toast.error(err.response?.data?.message || 'Failed to approve'); }
                            }} style={{ background:'rgba(52,211,153,0.15)', border:'none', color:'var(--online)', cursor:'pointer', padding:'4px 8px', borderRadius:8, fontSize:12 }}>
                              Approve
                            </button>
                            <button onClick={async () => {
                              try {
                                await api.patch(`/communities/${communityId}/events/${ev._id}/review`, { action:'reject' });
                                toast.success('Event rejected');
                                refreshEvents();
                              } catch (err) { toast.error(err.response?.data?.message || 'Failed to reject'); }
                            }} style={{ background:'rgba(239,68,68,0.15)', border:'none', color:'var(--danger)', cursor:'pointer', padding:'4px 8px', borderRadius:8, fontSize:12 }}>
                              Reject
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button onClick={async () => {
                            const ok = await confirmAction({
                              title: 'Delete this event?',
                              confirmText: 'Delete',
                              danger: true,
                            });
                            if (!ok) return;
                            try {
                              await api.delete(`/communities/${communityId}/events/${ev._id}`);
                              refreshEvents();
                              toast.success('Event deleted');
                            } catch { toast.error('Failed to delete'); }
                          }} style={{ background:'rgba(239,68,68,0.15)', border:'none', color:'var(--danger)', cursor:'pointer', padding:'4px 8px', borderRadius:8, display:'flex', alignItems:'center' }}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
            }
          </div>
        )}

        {/* Voice channel notice if in voice */}
        {voiceChannel && (
          <div style={{ padding:'6px 16px', background:'rgba(52,211,153,0.1)', borderBottom:'1px solid rgba(52,211,153,0.2)', display:'flex', alignItems:'center', gap:10 }}>
            <Volume2 size={14} color="var(--online)" />
            <span style={{ fontSize:12, color:'var(--online)', flex:1 }}>Connected to <strong>{voiceChannel.name}</strong></span>
            <button onClick={() => setIsMuted(p => !p)} style={{ background:'none', border:'none', color: isMuted ? 'var(--danger)' : 'var(--online)', cursor:'pointer', padding:4 }}>
              {isMuted ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
            <button onClick={leaveVoice} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer', padding:4 }}>
              <LogOut size={14} />
            </button>
          </div>
        )}

        {/* MESSAGES */}
        <div style={{ ...C.msgArea, ...communityWallpaperStyle }} onClick={() => { setContextMenu(null); setShowEmoji(false); }}>
          {/* Channel welcome */}
          {messages.length === 0 && activeChannel && (
            <div style={{ padding:'32px 0 16px', textAlign:'center' }}>
              <div style={{ width:60, height:60, borderRadius:'50%', background:'var(--accent-dim)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px' }}>
                {CHANNEL_ICONS[activeChannel.type] ? <span style={{ color:'var(--accent-light)' }}>{CHANNEL_ICONS[activeChannel.type]}</span> : <Hash size={24} color="var(--accent-light)" />}
              </div>
              <h3 style={{ color:'var(--text-primary)', fontWeight:700, fontSize:18 }}>Welcome to #{activeChannel.name}</h3>
              <p style={{ color:'var(--text-faint)', fontSize:13, marginTop:4 }}>{activeChannel.topic || 'This is the beginning of this channel.'}</p>
            </div>
          )}

          {groupByDate(filteredMessages).map(item => {
            if (item.type === 'sep') return (
              <div key={item.key} style={{ display:'flex', alignItems:'center', gap:12, margin:'16px 0' }}>
                <div style={{ flex:1, height:1, background:'var(--bg-elevated)' }} />
                <span style={{ fontSize:11, color:'var(--bg-subtle)', background:'var(--bg-elevated)', padding:'2px 10px', borderRadius:20 }}>{dateSeparator(item.date)}</span>
                <div style={{ flex:1, height:1, background:'var(--bg-elevated)' }} />
              </div>
            );

            const { msg } = item;
            const isOwn = msg.sender === user._id || msg.sender?._id === user._id;

            return (
              <div
  key={item.key}
  ref={(el) => {
    if (el) {
      messageRefs.current[msg._id] = el;
    }
  }}
  className="msg-row"
  style={{
    display:'flex',
    gap:10,
    padding:'4px 0',
    borderRadius:8,
    position:'relative'
  }}
  onMouseEnter={e => e.currentTarget.querySelector('.msg-actions')?.style && (e.currentTarget.querySelector('.msg-actions').style.display = 'flex')}
  onMouseLeave={e => e.currentTarget.querySelector('.msg-actions')?.style && (e.currentTarget.querySelector('.msg-actions').style.display = 'none')}
>

                {/* Avatar */}
                <div style={{ width:36, height:36, borderRadius:'50%', background:`hsl(${msg.senderAlias?.charCodeAt(0)*7 % 360}, 50%, 35%)`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color:'#fff', flexShrink:0, marginTop:2 }}>
                  {msg.senderAlias?.[0]?.toUpperCase()}
                </div>

                <div style={{ flex:1, minWidth:0 }}>
                  {/* Name + role badge + time */}
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                    <span style={{ fontWeight:700, color: isOwn ? 'var(--accent-light)' : 'var(--text-secondary)', fontSize:14 }}>{msg.senderAlias}</span>
                    {msg.senderRole !== 'member' && (
                      <span style={{ fontSize:10, fontWeight:600, padding:'1px 6px', borderRadius:20, background: ROLE_BADGE[msg.senderRole]?.bg, color: ROLE_BADGE[msg.senderRole]?.color }}>
                        {msg.senderRole === 'admin' ? <Crown size={9} style={{ display:'inline' }} /> : <Shield size={9} style={{ display:'inline' }} />} {ROLE_BADGE[msg.senderRole]?.label}
                      </span>
                    )}
                    <span style={{ fontSize:11, color:'var(--bg-subtle)' }}>{format(new Date(msg.createdAt), 'h:mm a')}</span>
                    {msg.isPinned && <Pin size={11} color="var(--accent-light)" />}
                  </div>

                  {/* Reply preview */}
                  {msg.replyTo && (
  <div
    onClick={() => {
  if (msg.replyTo?._id) {
    scrollToMessage(msg.replyTo._id);
  }
}}
    style={{
      cursor: "pointer",
      marginBottom: 8,
      padding: "8px 10px",
      borderLeft: "3px solid var(--accent)",
      background: "rgba(124,58,237,0.12)",
      borderRadius: 10,
      maxWidth: "100%",
    }}
  >
    <div
      style={{
        fontSize: 11,
        fontWeight: 700,
        color: "var(--accent-light)",
        marginBottom: 2,
      }}
    >
      {msg.replyTo.senderAlias}
    </div>

    <div
      style={{
        fontSize: 12,
        color: "var(--text-muted)",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {msg.replyTo.content}
    </div>
  </div>
)}

                  {/* Content */}
                  {msg.isDeleted ? (
                    <p style={{ fontSize:14, color:'var(--bg-subtle)', fontStyle:'italic' }}>This message was deleted.</p>
                  ) : (
                    <>
                      {msg.type === 'text' && <p style={{ fontSize:14, color:'var(--text-secondary)', lineHeight:1.6, wordBreak:'break-word' }}>{msg.content}</p>}
                      {msg.type === 'image' && msg.mediaUrl && (
                        <img src={msg.mediaUrl} onClick={() => window.open(msg.mediaUrl, '_blank')}
                          style={{ maxWidth:320, maxHeight:240, borderRadius:10, display:'block', cursor:'pointer', marginTop:4 }} alt="" />
                      )}
                      {msg.type === 'video' && msg.mediaUrl && (
                        <video controls preload="metadata" src={msg.mediaUrl}
                          style={{ maxWidth:320, borderRadius:10, display:'block', marginTop:4 }} />
                      )}
                      {(msg.type === 'voice-note' || msg.type === 'audio') && msg.mediaUrl && (
                        <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--accent-dim)', borderRadius:10, padding:'8px 12px', marginTop:4 }}>
                          <Mic size={16} color="var(--accent-light)" />
                          <audio controls preload="metadata" src={msg.mediaUrl} style={{ height:32, flex:1, accentColor:'var(--accent-light)' }} />
                        </div>
                      )}
                    </>
                  )}

                  {/* Reactions */}
                  {msg.reactions?.length > 0 && (
                    <div style={{ display:'flex', flexWrap:'wrap', gap:4, marginTop:4 }}>
                      {msg.reactions.map(r => (
                        <button key={r.emoji} onClick={() => reactMsg(msg._id, r.emoji)}
                          style={{ display:'flex', alignItems:'center', gap:4, padding:'2px 8px', borderRadius:20, border:'1px solid var(--bg-border)', background: r.users?.includes(user._id) ? 'var(--accent-dim)' : 'var(--bg-elevated)', cursor:'pointer', fontSize:13 }}>
                          {r.emoji} <span style={{ fontSize:11, color:'var(--text-muted)' }}>{r.users?.length}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hover actions */}
                <div className="msg-actions" style={{ display:'none', position:'absolute', right:8, top:-14, background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:10, padding:'4px 6px', flexDirection:'row', gap:2, zIndex:10 }}>
                  {QUICK_REACTIONS.map(emoji => (
                    <button key={emoji} onClick={() => reactMsg(msg._id, emoji)}
                      style={{ background:'none', border:'none', cursor:'pointer', fontSize:15, padding:'2px 4px', borderRadius:6 }}>{emoji}</button>
                  ))}
                  <button onClick={() => setReplyTo(msg)} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', padding:'2px 6px', borderRadius:6 }} title="Reply">
                    <MessageSquare size={14} />
                  </button>
                  {isMod && (
                    <>
                      <button onClick={() => pinMsg(msg._id)} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', padding:'2px 6px', borderRadius:6 }} title="Pin">
                        <Pin size={14} />
                      </button>
                      <button onClick={() => deleteMsg(msg._id)} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer', padding:'2px 6px', borderRadius:6 }} title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                  {isOwn && !isMod && (
                    <button onClick={() => deleteMsg(msg._id)} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer', padding:'2px 6px', borderRadius:6 }} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Typing indicator */}
          {typingUsers.length > 0 && (
            <div style={{ display:'flex', alignItems:'center', gap:8, padding:'4px 0 8px', color:'var(--text-faint)', fontSize:13 }}>
              <div style={{ display:'flex', gap:3 }}>
                {[0,1,2].map(i => <div key={i} style={{ width:6, height:6, background:'var(--bg-subtle)', borderRadius:'50%', animation:`bounce 1.2s ${i*0.2}s infinite` }} />)}
              </div>
              <span>{typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing…</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Emoji picker */}
        

        {/* Reply bar */}
        {replyTo && (
          <div style={{ margin:'0 16px', padding:'8px 12px', background:'var(--accent-dim)', border:'1px solid rgba(124,58,237,0.3)', borderRadius:'10px 10px 0 0', display:'flex', alignItems:'center', gap:8 }}>
            <MessageSquare size={14} color="var(--accent-light)" />
            <span style={{ fontSize:12, color:'var(--text-muted)', flex:1 }}>Replying to <strong style={{ color:'var(--accent-light)' }}>{replyTo.senderAlias}</strong>: {replyTo.content?.slice(0,60)}</span>
            <button onClick={() => setReplyTo(null)} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer' }}><X size={14} /></button>
          </div>
        )}

        {/* Media preview bar */}
        {(mediaFile || recordedBlob) && (
          <div style={{ margin:'0 16px', padding:'8px 12px', background:'var(--bg-elevated)', borderRadius: replyTo ? '0' : '10px 10px 0 0', display:'flex', alignItems:'center', gap:10 }}>
            {mediaPreview ? <img src={mediaPreview} style={{ height:48, borderRadius:8 }} alt="" /> : <Paperclip size={18} color="var(--text-faint)" />}
            <span style={{ fontSize:13, color:'var(--text-muted)', flex:1 }}>{recordedBlob ? 'Voice note ready' : mediaFile?.name}</span>
            <button onClick={() => { setMediaFile(null); setMediaPreview(null); setRecordedBlob(null); }} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer' }}><X size={16} /></button>
          </div>
        )}

        {/* Input bar */}
        {activeChannel && !['voice','stage'].includes(activeChannel.type) && (
          membership?.isMuted || membership?.isTimedOut ? (
            <div style={{ padding:'12px 16px', textAlign:'center', color:'var(--danger)', fontSize:13, background:'rgba(248,113,113,0.1)', margin:'0 16px 16px', borderRadius:10 }}>
              <AlertTriangle size={14} style={{ display:'inline', marginRight:6 }} />
              {membership?.isTimedOut ? 'You are timed out' : 'You are muted in this community'}
            </div>
          ) : (
            <div style={C.inputBar}>
              <div style={C.inputWrap}>
                <button onClick={() => fileInput.current?.click()} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', padding:4 }} title="Attach file">
                  <Paperclip size={20} />
                </button>
                <input ref={fileInput} type="file" style={{ display:'none' }} accept="image/*,video/*,audio/*,.mp3,.wav,.ogg,.m4a,.webm,.mp4,.mov" onChange={handleFile} />

                <input
                  ref={inputRef}
                  value={text}
                  onChange={e => handleTyping(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                  placeholder={activeChannel.isReadOnly && !isMod ? 'This channel is read-only' : `Message #${activeChannel.name}`}
                  disabled={activeChannel.isReadOnly && !isMod}
                  style={{ flex:1, background:'none', border:'none', color:'var(--text-primary)', fontSize:14, outline:'none' }}
                />

                
                <button
                  onMouseDown={startRec} onMouseUp={stopRec}
                  onTouchStart={startRec} onTouchEnd={stopRec}
                  style={{ background: isRecording ? '#dc2626' : 'none', border:'none', color: isRecording ? '#fff' : 'var(--text-faint)', cursor:'pointer', padding: isRecording ? 8 : 4, borderRadius:'50%', animation: isRecording ? 'pulse 1s infinite' : 'none' }}
                  title="Hold to record voice note">
                  <Mic size={20} />
                </button>

                <button onClick={sendMessage} disabled={sending || (!text.trim() && !mediaFile && !recordedBlob)}
                  style={{ background:'var(--accent)', border:'none', color:'#fff', cursor:'pointer', padding:'8px 12px', borderRadius:8, display:'flex', alignItems:'center', gap:4, opacity: sending ? 0.6 : 1 }}>
                  {sending ? <div style={{ width:14, height:14, border:'2px solid white', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} /> : <Send size={16} />}
                </button>
              </div>
            </div>
          )
        )}
      </div>

      {/*  RIGHT SIDEBAR: Members  */}
      {showMembers && (
        <div style={C.memberSide}>
          <p style={{ fontSize:11, fontWeight:700, color:'var(--bg-subtle)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:10 }}>Members — {members.length}</p>

          {['admin','moderator','member'].map(role => {
            const roleMembers = members.filter(m => m.role === role && !m.isBanned);
            if (!roleMembers.length) return null;
            return (
              <div key={role} style={{ marginBottom:12 }}>
                <p style={{ fontSize:10, fontWeight:700, color: ROLE_BADGE[role]?.color, textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:4, padding:'0 4px' }}>
                  {role}{role === 'admin' ? ' (Admin)' : role === 'moderator' ? ' (Mod)' : ''}s — {roleMembers.length}
                </p>
                {roleMembers.map(m => (
                  <div key={m._id} style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 4px', borderRadius:6, cursor: isMod && m.role !== 'admin' ? 'pointer' : 'default' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <div style={{ position:'relative', flexShrink:0 }}>
                      <div style={{ width:28, height:28, borderRadius:'50%', background:`hsl(${m.anonymousAlias?.charCodeAt(0)*7 % 360}, 40%, 30%)`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:'#fff' }}>
                        {m.anonymousAlias?.[0]?.toUpperCase()}
                      </div>
                      {m.user?.isOnline && <div style={{ width:8, height:8, borderRadius:'50%', background:'var(--online)', border:'2px solid #111827', position:'absolute', bottom:0, right:0 }} />}
                    </div>
                    <span style={{ fontSize:13, color:'var(--text-muted)', flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{m.anonymousAlias}</span>
                    {/* Mod actions */}
                    {isMod && m.role !== 'admin' && m.user?._id !== user._id && (
                      <div style={{ display:'flex', gap:2, opacity:0 }} className="member-actions"
                        onMouseEnter={e => e.currentTarget.style.opacity = 1}
                        onMouseLeave={e => e.currentTarget.style.opacity = 0}>
                        <button onClick={() => memberAction(m.user?._id, 'timeout', 30)} style={{ background:'none', border:'none', color:'var(--warning)', cursor:'pointer', padding:3 }} title="Timeout 30min"><AlertTriangle size={13} /></button>
                        <button onClick={() => memberAction(m.user?._id, 'kick')} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer', padding:3 }} title="Kick"><UserX size={13} /></button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/*  SETTINGS MODAL  */}
      {showSettings && (
        <CommunitySettingsModal
          community={community}
          membership={membership}
          channels={channels}
          communityId={communityId}
          onClose={() => setShowSettings(false)}
          onUpdated={(updated) => { setCommunity(updated); toast.success('Settings saved'); }}
          onChannelsUpdated={setChannels}
          isMod={isMod}
          isAdmin={isAdmin}
          members={members}
          onMemberAction={memberAction}
          navigate={navigate}
          onMembersRefresh={async () => { const r = await api.get(`/communities/${communityId}/members`); setMembers(r.data.members || []); }}
        />
      )}

      {showCreateEvent && (
        <CreateEventModal
          communityId={communityId}
          channels={channels}
          onCreated={() => refreshEvents()}
          onClose={() => setShowCreateEvent(false)}
        />
      )}

      <style>{`
        @keyframes spin  { to { transform: rotate(360deg); } }
        @keyframes bounce { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
        .msg-row:hover { background: rgba(255,255,255,0.02); }
        .msg-row:hover .msg-actions { display: flex !important; }
        .member-actions { opacity: 0; transition: opacity 0.15s; }
        div:hover > .member-actions { opacity: 1 !important; }
        audio { border-radius: 8px; }
      `}</style>
    </div>
  );
}

/* 
   COMMUNITY SETTINGS MODAL — full Discord-style settings
 */
/*  Create Event Modal  */
function CreateEventModal({ communityId, channels = [], onCreated, onClose }) {
  const [form, setForm] = useState({ title:'', description:'', type:'voice', startsAt:'', endsAt:'', channelId:'' });
  const [saving, setSaving] = useState(false);
  const eligibleChannels = channels.filter(ch => {
    if (form.type === 'voice') return ch.type === 'voice';
    if (form.type === 'stage') return ch.type === 'stage';
    if (form.type === 'text') return ['text', 'announcement', 'media', 'rules'].includes(ch.type);
    return false;
  });

  useEffect(() => {
    const d = new Date(Date.now() + 3600000);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
    setForm(p => ({ ...p, startsAt: local }));
  }, []);

  useEffect(() => {
    if (form.type === 'external') {
      if (form.channelId) setForm(p => ({ ...p, channelId:'' }));
      return;
    }
    const stillValid = eligibleChannels.some(ch => ch._id === form.channelId);
    if (!stillValid) {
      setForm(p => ({ ...p, channelId: eligibleChannels[0]?._id || '' }));
    }
  }, [form.type, form.channelId, eligibleChannels]);

  const submit = async () => {
    if (!form.title.trim()) { toast.error('Event title is required'); return; }
    if (!form.startsAt) { toast.error('Start time is required'); return; }
    if (new Date(form.startsAt) <= new Date()) { toast.error('Event must be scheduled in the future'); return; }
    if (form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) { toast.error('End time must be after start time'); return; }
    if (form.type !== 'external' && !form.channelId) { toast.error('Please choose a channel'); return; }
    setSaving(true);
    try {
      const { data } = await api.post(`/communities/${communityId}/events`, {
        title: form.title.trim(),
        description: form.description.trim(),
        type: form.type,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
        channelId: form.type === 'external' ? undefined : form.channelId,
      });
      toast.success(data.message || 'Event created');
      onCreated(data.event);
      onClose();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to create event'); }
    finally { setSaving(false); }
  };

  const iStyle = { width:'100%', background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:10, padding:'9px 12px', color:'var(--text-primary)', fontSize:14, outline:'none', boxSizing:'border-box' };

  return (
    <div style={{ position:'fixed', inset:0, zIndex:300, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.7)' }}>
      <div style={{ width:'90vw', maxWidth:480, background:'var(--bg-surface)', border:'1px solid var(--bg-elevated)', borderRadius:20, padding:28 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
          <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, display:'flex', alignItems:'center', gap:8 }}>
            <CalendarPlus size={20} color="var(--accent-light)" /> Create Event
          </h2>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer' }}><X size={20} /></button>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div>
            <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>Event Title *</label>
            <input value={form.title} onChange={e => setForm(p => ({...p, title:e.target.value}))}
              placeholder="e.g. Weekly Voice Hangout" maxLength={100} style={iStyle} />
          </div>
          <div>
            <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>Description</label>
            <textarea value={form.description} onChange={e => setForm(p => ({...p, description:e.target.value}))}
              placeholder="What is this event about?" maxLength={500} rows={2}
              style={{ ...iStyle, resize:'none' }} />
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <div>
              <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>Start Time *</label>
              <input type="datetime-local" value={form.startsAt}
                min={new Date(Date.now() + 60000).toISOString().slice(0,16)}
                onChange={e => setForm(p => ({...p, startsAt:e.target.value}))} style={iStyle} />
            </div>
            <div>
              <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>End Time</label>
              <input type="datetime-local" value={form.endsAt}
                min={form.startsAt || new Date(Date.now() + 60000).toISOString().slice(0,16)}
                onChange={e => setForm(p => ({...p, endsAt:e.target.value}))} style={iStyle} />
            </div>
          </div>
          <div>
            <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>Event Type</label>
            <select value={form.type} onChange={e => setForm(p => ({...p, type:e.target.value}))} style={iStyle}>
              <option value="voice">Voice Channel</option>
              <option value="stage">Stage</option>
              <option value="text">Text Event</option>
              <option value="external">External</option>
            </select>
          </div>
          {form.type !== 'external' && (
            <div>
              <label style={{ display:'block', fontSize:12, color:'var(--text-faint)', marginBottom:5 }}>Channel</label>
              <select value={form.channelId} onChange={e => setForm(p => ({ ...p, channelId:e.target.value }))} style={iStyle}>
                {eligibleChannels.length === 0 && <option value="">No matching channels available</option>}
                {eligibleChannels.map(ch => (
                  <option key={ch._id} value={ch._id}>
                    #{ch.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div style={{ display:'flex', gap:10, marginTop:20 }}>
          <button onClick={onClose} style={{ flex:1, padding:'10px', borderRadius:10, border:'none', background:'var(--bg-elevated)', color:'var(--text-muted)', cursor:'pointer' }}>Cancel</button>
          <button onClick={submit} disabled={saving} style={{ flex:1, padding:'10px', borderRadius:10, border:'none', background:'var(--accent)', color:'#fff', fontWeight:600, cursor: saving?'not-allowed':'pointer', opacity: saving?0.6:1 }}>
            {saving ? 'Creating...' : 'Create Event'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CommunitySettingsModal({ community, membership, channels, communityId, onClose, onUpdated, onChannelsUpdated, isMod, isAdmin, members, onMemberAction, navigate, onMembersRefresh }) {
  const [tab, setTab] = useState('overview');
  const [form, setForm] = useState({
    name: community?.name || '',
    description: community?.description || '',
    rules: community?.rules || '',
    welcomeMessage: community?.welcomeMessage || '',
    category: community?.category || 'other',
    isPrivate: community?.isPrivate || false,
    requiresApproval: community?.requiresApproval || false,
    eventCreationMode: community?.eventCreationMode || 'permissioned',
  });
  const [saving, setSaving] = useState(false);
  const [inviteCode, setInviteCode] = useState(community?.inviteCode || '');
  const [auditLogs, setAuditLogs] = useState([]);
  const [joinReqs, setJoinReqs] = useState([]);
  const [editChannel, setEditChannel] = useState(null);

  useEffect(() => {
    if (tab === 'audit') api.get(`/communities/${communityId}/audit-logs`).then(r => setAuditLogs(r.data.logs)).catch(() => {});
    if (tab === 'requests') api.get(`/communities/${communityId}/join-requests`).then(r => setJoinReqs(r.data.requests)).catch(() => {});
  }, [tab, communityId]);

  const save = async () => {
    setSaving(true);
    try {
      // Use JSON for settings (not FormData) so booleans stay booleans
      const { data } = await api.put(`/communities/${communityId}`, form, {
        headers: { 'Content-Type': 'application/json' }
      });
      onUpdated(data.community);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    }
    finally { setSaving(false); }
  };

  const regenInvite = async (hours) => {
    try {
      const { data } = await api.post(`/communities/${communityId}/regenerate-invite`, { expiryHours: hours });
      setInviteCode(data.inviteCode);
      toast.success('New invite link generated');
    } catch { toast.error('Failed'); }
  };

  const TABS = [
    { key:'overview',  label:'Overview',    icon:<Settings size={15} /> },
    { key:'channels',  label:'Channels',    icon:<Hash size={15} /> },
    { key:'members',   label:'Members',     icon:<Users size={15} /> },
    { key:'requests',  label:'Requests',    icon:<AtSign size={15} /> },
    { key:'invite',    label:'Invite',      icon:<CheckCircle size={15} /> },
    ...(isMod ? [{ key:'audit', label:'Audit Log', icon:<Shield size={15} /> }] : []),
    ...(isAdmin ? [{ key:'danger', label:'Danger Zone', icon:<AlertTriangle size={15} /> }] : []),
  ];

  const iStyle = { width:'100%', background:'var(--bg-surface)', border:'1px solid var(--bg-border)', borderRadius:10, padding:'9px 12px', color:'var(--text-primary)', fontSize:14, outline:'none', boxSizing:'border-box' };

  return (
    <div style={{ position:'fixed', inset:0, zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.7)' }}>
      <div style={{ width:'90vw', maxWidth:760, height:'80vh', background:'var(--bg-surface)', border:'1px solid var(--bg-elevated)', borderRadius:20, display:'flex', overflow:'hidden' }}>

        {/* Sidebar tabs */}
        <div style={{ width:200, flexShrink:0, background:'#111827', borderRight:'1px solid var(--bg-elevated)', padding:'20px 0', display:'flex', flexDirection:'column' }}>
          <p style={{ fontSize:11, fontWeight:700, color:'var(--bg-subtle)', textTransform:'uppercase', letterSpacing:'0.08em', padding:'0 16px 10px' }}>Server Settings</p>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              display:'flex', alignItems:'center', gap:10, padding:'10px 16px', background: tab===t.key ? 'var(--accent-dim)':'none',
              border:'none', cursor:'pointer', color: tab===t.key ? 'var(--accent-light)':'var(--text-faint)', fontSize:14, fontWeight: tab===t.key ? 600:400, textAlign:'left', width:'100%',
            }}>{t.icon} {t.label}</button>
          ))}
          <div style={{ flex:1 }} />
          <button onClick={onClose} style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 16px', background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', fontSize:14 }}>
            <X size={15} /> Close
          </button>
        </div>

        {/* Content */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Server Overview</h2>
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Server Name</label>
                  <input style={iStyle} value={form.name} onChange={e => setForm(p => ({ ...p, name:e.target.value }))} />
                </div>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Description</label>
                  <textarea style={{ ...iStyle, resize:'none' }} rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description:e.target.value }))} />
                </div>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Category</label>
                  <select style={iStyle} value={form.category} onChange={e => setForm(p => ({ ...p, category:e.target.value }))}>
                    {['gaming','music','technology','sports','education','art','food','travel','fitness','anime','crypto','business','other'].map(c => (
                      <option key={c} value={c} style={{ textTransform:'capitalize' }}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Server Rules</label>
                  <textarea style={{ ...iStyle, resize:'none' }} rows={4} value={form.rules} onChange={e => setForm(p => ({ ...p, rules:e.target.value }))} placeholder="1. Be respectful&#10;2. No spam..." />
                </div>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Welcome Message</label>
                  <textarea style={{ ...iStyle, resize:'none' }} rows={2} value={form.welcomeMessage} onChange={e => setForm(p => ({ ...p, welcomeMessage:e.target.value }))} placeholder="Welcome to our server! Please read the rules." />
                </div>
                <div>
                  <label style={{ display:'block', fontSize:12, fontWeight:600, color:'var(--text-faint)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.06em' }}>Event Creation Policy</label>
                  <select style={iStyle} value={form.eventCreationMode} onChange={e => setForm(p => ({ ...p, eventCreationMode:e.target.value }))}>
                    <option value="permissioned">Only admins, moderators, and allowed members</option>
                    <option value="open">Allow every member to create events</option>
                    <option value="approval">Members submit events for admin approval</option>
                  </select>
                </div>
                {/* Toggles */}
                {[
                  { key:'isPrivate', label:'Private Server', desc:'Only people with invite link can join' },
                  { key:'requiresApproval', label:'Require Approval', desc:'New members need admin approval' },
                ].map(({ key, label, desc }) => (
                  <div key={key} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', background:'var(--bg-elevated)', borderRadius:12, padding:'14px 16px' }}>
                    <div>
                      <p style={{ color:'var(--text-secondary)', fontWeight:500, fontSize:14 }}>{label}</p>
                      <p style={{ color:'var(--text-faint)', fontSize:12, marginTop:2 }}>{desc}</p>
                    </div>
                    <button onClick={() => setForm(p => ({ ...p, [key]: !p[key] }))} style={{ width:44, height:24, borderRadius:12, background: form[key] ? 'var(--accent)':'var(--bg-border)', border:'none', cursor:'pointer', position:'relative', flexShrink:0, transition:'background 0.2s' }}>
                      <span style={{ position:'absolute', top:2, left: form[key] ? 22:2, width:20, height:20, background:'#fff', borderRadius:'50%', transition:'left 0.2s' }} />
                    </button>
                  </div>
                ))}
                <button onClick={save} disabled={saving} style={{ background:'var(--accent)', border:'none', color:'#fff', fontWeight:700, fontSize:14, padding:'12px', borderRadius:12, cursor:'pointer', opacity: saving?0.7:1 }}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          )}

          {/* CHANNELS */}
          {tab === 'channels' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Channels</h2>
              {channels.map(ch => (
                <div key={ch._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:'var(--bg-elevated)', borderRadius:12, marginBottom:8 }}>
                  <span style={{ color:'var(--accent)', flexShrink:0 }}>{CHANNEL_ICONS[ch.type] || <Hash size={16} />}</span>
                  {editChannel?._id === ch._id ? (
                    <input defaultValue={ch.name}
                      onBlur={async e => {
                        try { const { data } = await api.put(`/communities/${communityId}/channels/${ch._id}`, { name: e.target.value }); onChannelsUpdated(prev => prev.map(c => c._id === ch._id ? data.channel : c)); setEditChannel(null); toast.success('Channel renamed'); } catch {}
                      }}
                      autoFocus style={{ flex:1, background:'var(--bg-surface)', border:'1px solid var(--bg-border)', borderRadius:8, padding:'6px 10px', color:'#fff', fontSize:14, outline:'none' }} />
                  ) : (
                    <span style={{ flex:1, color:'var(--text-secondary)', fontSize:14, fontWeight:500 }}>#{ch.name}</span>
                  )}
                  <span style={{ fontSize:11, color:'var(--bg-subtle)', background:'var(--bg-surface)', padding:'2px 8px', borderRadius:8 }}>{ch.type}</span>
                  {ch.slowMode > 0 && <span style={{ fontSize:11, color:'var(--warning)' }}>{ch.slowMode}s slow</span>}
                  {isAdmin && (
                    <div style={{ display:'flex', gap:4 }}>
                      <button onClick={() => setEditChannel(ch)} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', padding:4 }}><Edit3 size={13} /></button>
                      <button onClick={async () => {
                        const ok = await confirmAction({
                          title: 'Delete this channel?',
                          confirmText: 'Delete',
                          danger: true,
                        });
                        if (!ok) return;
                        try { await api.delete(`/communities/${communityId}/channels/${ch._id}`); onChannelsUpdated(prev => prev.filter(c => c._id !== ch._id)); } catch {}
                      }} style={{ background:'none', border:'none', color:'var(--danger)', cursor:'pointer', padding:4 }}><Trash2 size={13} /></button>
                    </div>
                  )}
                </div>
              ))}
              {isMod && (
                <button onClick={async () => {
                  const name = await promptInput({ title: 'Channel name', placeholder: 'e.g. updates', confirmText: 'Next' }); if (!name) return;
                  const type = (await promptInput({ title: 'Channel type', placeholder: 'text / announcement / media / voice / stage / rules', defaultValue: 'text', confirmText: 'Create' })) || 'text';
                  try { const { data } = await api.post(`/communities/${communityId}/channels`, { name, type, category: ['voice','stage'].includes(type) ? 'Voice Channels':'Text Channels' }); onChannelsUpdated(prev => [...prev, data.channel]); toast.success(`#${name} created`); } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
                }} style={{ display:'flex', alignItems:'center', gap:8, background:'var(--accent-dim)', border:'1px dashed var(--accent)', color:'var(--accent-light)', cursor:'pointer', padding:'10px 14px', borderRadius:12, fontSize:14, width:'100%', marginTop:8 }}>
                  <Plus size={16} /> Create New Channel
                </button>
              )}
            </div>
          )}

          {/* MEMBERS */}
          {tab === 'members' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Members — {members.length}</h2>
              {members.map(m => (
                <div key={m._id} style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 14px', background:'var(--bg-elevated)', borderRadius:12, marginBottom:8 }}>
                  <div style={{ width:36, height:36, borderRadius:'50%', background:`hsl(${m.anonymousAlias?.charCodeAt(0)*7 % 360}, 40%, 30%)`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color:'#fff', flexShrink:0 }}>
                    {m.anonymousAlias?.[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                      <span style={{ fontWeight:600, color:'var(--text-secondary)', fontSize:14 }}>{m.anonymousAlias}</span>
                      <span style={{ fontSize:11, padding:'1px 6px', borderRadius:20, background: ROLE_BADGE[m.role]?.bg, color: ROLE_BADGE[m.role]?.color }}>{m.role}</span>
                      {m.isMuted && <span style={{ fontSize:11, color:'var(--warning)', background:'rgba(251,191,36,0.15)', padding:'1px 6px', borderRadius:20 }}>Muted</span>}
                      {m.isBanned && <span style={{ fontSize:11, color:'var(--danger)', background:'rgba(248,113,113,0.15)', padding:'1px 6px', borderRadius:20 }}>Banned</span>}
                    </div>
                    <p style={{ fontSize:11, color:'var(--bg-subtle)', marginTop:1 }}>Joined {formatDistanceToNow(new Date(m.joinedAt || m.createdAt), { addSuffix:true })} · {m.messageCount||0} messages</p>
                  </div>
                  {isMod && m.role !== 'admin' && (
                    <div style={{ display:'flex', gap:4, flexWrap:'wrap', justifyContent:'flex-end' }}>
                      {!m.isMuted
                        ? <button onClick={() => onMemberAction(m.user?._id, 'mute', 60)} style={{ background:'rgba(251,191,36,0.15)', border:'none', color:'var(--warning)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Mute</button>
                        : <button onClick={() => onMemberAction(m.user?._id, 'unmute')} style={{ background:'rgba(52,211,153,0.15)', border:'none', color:'var(--online)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Unmute</button>}
                      <button onClick={() => onMemberAction(m.user?._id, 'timeout', 30)} style={{ background:'rgba(251,191,36,0.15)', border:'none', color:'var(--warning)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Timeout</button>
                      <button onClick={async () => {
                        const ok = await confirmAction({
                          title: `Remove ${m.anonymousAlias}?`,
                          message: 'They will be removed from this community.',
                          confirmText: 'Remove',
                          danger: true,
                        });
                        if (!ok) return;
                        onMemberAction(m.user?._id, 'kick');
                      }} style={{ background:'rgba(248,113,113,0.15)', border:'none', color:'var(--danger)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Remove</button>
                      {isAdmin && !m.isBanned && (
                        <button onClick={async () => {
                          const ok = await confirmAction({
                            title: `Ban ${m.anonymousAlias}?`,
                            message: 'They cannot rejoin using invite links.',
                            confirmText: 'Ban',
                            danger: true,
                          });
                          if (!ok) return;
                          onMemberAction(m.user?._id, 'ban');
                        }} style={{ background:'rgba(239,68,68,0.12)', border:'none', color:'#fca5a5', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Ban</button>
                      )}
                      {isAdmin && m.isBanned && (
                        <button onClick={() => onMemberAction(m.user?._id, 'unban')} style={{ background:'rgba(52,211,153,0.12)', border:'none', color:'var(--online)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Unban</button>
                      )}
                      {isAdmin && (m.role === 'member'
                        ? <button onClick={() => onMemberAction(m.user?._id, 'promote')} style={{ background:'rgba(251,191,36,0.15)', border:'none', color:'var(--warning)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Promote</button>
                        : <button onClick={() => onMemberAction(m.user?._id, 'demote')} style={{ background:'rgba(148,163,184,0.1)', border:'none', color:'var(--text-muted)', cursor:'pointer', padding:'4px 10px', borderRadius:8, fontSize:12 }}>Demote</button>)}
                      {isAdmin && m.role === 'member' && (
                        <button onClick={async () => {
                          try {
                            const { data } = await api.patch(`/communities/${communityId}/members/${m.user?._id}/event-permission`);
                            toast.success(data.canCreateEvents ? 'Event permission granted' : 'Event permission removed');
                            onMembersRefresh?.();
                          } catch { toast.error('Failed'); }
                        }} title={m.canCreateEvents ? 'Revoke event creation' : 'Allow event creation'}
                        style={{ background: m.canCreateEvents ? 'rgba(52,211,153,0.15)' : 'rgba(100,116,139,0.15)', border:'none', color: m.canCreateEvents ? 'var(--online)' : 'var(--text-faint)', cursor:'pointer', padding:'4px 8px', borderRadius:8, display:'flex', alignItems:'center', gap:4, fontSize:12 }}>
                          <CalendarPlus size={12} /> {m.canCreateEvents ? 'Events: On' : 'Events: Off'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* JOIN REQUESTS */}
          {tab === 'requests' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Join Requests — {joinReqs.length}</h2>
              {joinReqs.length === 0 ? <p style={{ color:'var(--bg-subtle)' }}>No pending requests</p> :
                joinReqs.map(r => (
                  <div key={r._id} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', background:'var(--bg-elevated)', borderRadius:12, marginBottom:8 }}>
                    <img src={r.user?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${r.user?.username}`} style={{ width:36, height:36, borderRadius:'50%', objectFit:'cover' }} alt="" />
                    <div style={{ flex:1 }}>
                      <p style={{ fontWeight:600, color:'var(--text-secondary)' }}>@{r.user?.username}</p>
                      {r.message && <p style={{ fontSize:12, color:'var(--text-faint)', marginTop:2 }}>"{r.message}"</p>}
                    </div>
                    <button onClick={async () => { await api.put(`/communities/${communityId}/requests/${r._id}`, { action:'accept' }); setJoinReqs(p => p.filter(x => x._id !== r._id)); toast.success('Accepted'); }}
                      style={{ background:'rgba(52,211,153,0.15)', border:'none', color:'var(--online)', cursor:'pointer', padding:'6px 14px', borderRadius:10, fontSize:13 }}>Accept</button>
                    <button onClick={async () => { await api.put(`/communities/${communityId}/requests/${r._id}`, { action:'reject' }); setJoinReqs(p => p.filter(x => x._id !== r._id)); }}
                      style={{ background:'rgba(248,113,113,0.15)', border:'none', color:'var(--danger)', cursor:'pointer', padding:'6px 14px', borderRadius:10, fontSize:13 }}>Decline</button>
                  </div>
                ))}
            </div>
          )}

          {/* INVITE */}
          {tab === 'invite' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Invite Link</h2>
              <div style={{ background:'var(--bg-elevated)', borderRadius:14, padding:20 }}>
                <p style={{ fontSize:13, color:'var(--text-muted)', marginBottom:12 }}>Share this link with people you want to invite:</p>
                <div style={{ display:'flex', gap:8, marginBottom:16 }}>
                  <input readOnly value={`${window.location.origin}/community/join/${inviteCode}`}
                    style={{ flex:1, ...iStyle }} onClick={e => e.target.select()} />
                  <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/community/join/${inviteCode}`); toast.success('Copied!'); }}
                    style={{ background:'var(--accent)', border:'none', color:'#fff', cursor:'pointer', padding:'0 16px', borderRadius:10, fontSize:13, fontWeight:600 }}>Copy</button>
                </div>
                {isAdmin && (
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    {[null, 24, 168, 720].map(h => (
                      <button key={h} onClick={() => regenInvite(h)}
                        style={{ background:'var(--accent-dim)', border:'1px solid rgba(124,58,237,0.3)', color:'var(--accent-light)', cursor:'pointer', padding:'6px 14px', borderRadius:10, fontSize:12 }}>
                        {h === null ? 'No expiry' : `${h}h expiry`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AUDIT LOG */}
          {tab === 'audit' && (
            <div>
              <h2 style={{ color:'#fff', fontSize:18, fontWeight:700, marginBottom:20 }}>Audit Log</h2>
              {auditLogs.length === 0 ? <p style={{ color:'var(--bg-subtle)' }}>No actions recorded yet</p> :
                auditLogs.map(log => (
                  <div key={log._id} style={{ display:'flex', gap:12, padding:'10px 0', borderBottom:'1px solid var(--bg-elevated)' }}>
                    <div style={{ width:8, height:8, borderRadius:'50%', background:'var(--accent)', flexShrink:0, marginTop:6 }} />
                    <div style={{ flex:1 }}>
                      <p style={{ fontSize:13, color:'var(--text-secondary)' }}>
                        <strong>{log.actor?.username}</strong> {log.action.replace(/_/g,' ')} {log.targetUser && <><span style={{ color:'var(--text-faint)', margin:'0 4px' }}>›</span> <strong>{log.targetUser?.username}</strong></>}
                      </p>
                      <p style={{ fontSize:11, color:'var(--bg-subtle)', marginTop:2 }}>{formatDistanceToNow(new Date(log.createdAt), { addSuffix:true })}</p>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* DANGER ZONE */}
          {tab === 'danger' && isAdmin && (
            <div>
              <h2 style={{ color:'var(--danger)', fontSize:18, fontWeight:700, marginBottom:20 }}>Danger Zone</h2>
              {/* Privacy Toggle */}
              <div style={{ background:'var(--bg-elevated)', borderRadius:14, padding:18, marginBottom:14 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:12 }}>
                  <div>
                    <p style={{ color:'var(--text-secondary)', fontWeight:600, fontSize:15 }}>
                      {community?.isPrivate ? <><Lock size={14} style={{display:'inline',marginRight:6}}/>Private Community</> : <><Globe size={14} style={{display:'inline',marginRight:6}}/>Public Community</>}
                    </p>
                    <p style={{ color:'var(--text-faint)', fontSize:13, marginTop:4 }}>
                      {community?.isPrivate
                        ? 'Only invited members can join. Not searchable.'
                        : 'Anyone can find and join this community.'}
                    </p>
                  </div>
                  <button onClick={async () => {
                    const action = community?.isPrivate ? 'make public' : 'make private';
                    const ok = await confirmAction({
                      title: `Are you sure you want to ${action} this community?`,
                      confirmText: action === 'make public' ? 'Make Public' : 'Make Private',
                    });
                    if (!ok) return;
                    try {
                      const { data } = await api.patch(`/communities/${communityId}/toggle-privacy`);
                      onUpdated(data.community);
                      toast.success(`Community is now ${data.isPrivate ? 'private' : 'public'}`);
                    } catch { toast.error('Failed to update privacy'); }
                  }} style={{ padding:'8px 16px', borderRadius:10, border:'none', cursor:'pointer', fontWeight:600, fontSize:13,
                    background: community?.isPrivate ? 'rgba(52,211,153,0.15)' : 'rgba(251,191,36,0.15)',
                    color: community?.isPrivate ? 'var(--online)' : 'var(--warning)', flexShrink:0, marginLeft:12 }}>
                    {community?.isPrivate ? 'Make Public' : 'Make Private'}
                  </button>
                </div>
                {!community?.isPrivate && (
                  <p style={{ fontSize:12, color:'var(--bg-subtle)', background:'rgba(251,191,36,0.06)', border:'1px solid rgba(251,191,36,0.2)', borderRadius:8, padding:'6px 10px' }}>
                    Making a community private means new members need an invite link to join.
                  </p>
                )}
              </div>

              {/* Delete Community */}
              <div style={{ background:'rgba(239,68,68,0.06)', border:'1px solid rgba(239,68,68,0.25)', borderRadius:14, padding:18 }}>
                <p style={{ color:'var(--text-secondary)', fontWeight:600, fontSize:15, marginBottom:6 }}>Delete Community</p>
                <p style={{ color:'var(--text-faint)', fontSize:13, marginBottom:14, lineHeight:1.6 }}>
                  Permanently deletes this community and all its channels, messages, and member data. This action cannot be undone.
                </p>
                <button onClick={async () => {
                  const confirmed = await confirmAction({
                    title: 'Delete this community permanently?',
                    message: 'This will remove all channels, messages, members, and events. This cannot be undone.',
                    confirmText: 'Delete Community',
                    danger: true,
                  });
                  if (!confirmed) return;
                  try {
                    await api.delete(`/communities/${communityId}`);
                    toast.success('Community deleted');
                    onClose();
                    navigate('/community');
                  } catch (err) { toast.error(err.response?.data?.message || 'Failed to delete'); }
                }} style={{ background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.4)', color:'var(--danger)', cursor:'pointer', padding:'10px 20px', borderRadius:12, fontWeight:700, fontSize:14, display:'flex', alignItems:'center', gap:8 }}>
                  Permanently Delete Community
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
