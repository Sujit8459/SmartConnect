import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Eye, Unlock, ShieldOff, Clock } from 'lucide-react';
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

const SESSION_KEY = 'dnd_unlocked_full';

export default function HiddenChatsPage() {
  const navigate     = useNavigate();
  const { isOnline } = useSocket();

  const [state, setState]       = useState('locked'); // locked | pin_entry | unlocked_peek | unlocked_full
  const [pin, setPin]           = useState('');
  const [pinError, setPinError] = useState('');
  const [hasPin, setHasPin]     = useState(false);
  const [hiddenChats, setHidden]= useState([]);
  const [dndRules, setDndRules] = useState([]);
  const [loading, setLoading]   = useState(false);

  // ── Check PIN status on mount ──────────────────────────────────────────────
  useEffect(() => {
    api.get('/lists/dnd/pin/status')
      .then(r => setHasPin(r.data.hasPin))
      .catch(() => {});
  }, []);

  // ── FIX #3: Restore unlocked_full state across navigation ─────────────────
  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY) === 'true') {
      doUnlock('full');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── FIX #1: Peek auto-relock when leaving page ────────────────────────────
  useEffect(() => {
    return () => {
      if (sessionStorage.getItem(SESSION_KEY) !== 'true') {
        // only relock if NOT in full-unlock mode
        setState('locked');
        setHidden([]);
        setPin('');
      }
    };
  }, []);

  // ── Load hidden chats + active rules ──────────────────────────────────────
  const loadHiddenContent = useCallback(async () => {
    setLoading(true);
    try {
      const [hiddenRes, rulesRes, chatsRes] = await Promise.all([
        api.get('/lists/dnd/hidden'),
        api.get('/lists/dnd/rules'),
        api.get('/chats'),
      ]);

      const { hideAll, userIds, communityIds } = hiddenRes.data;
      const allChats = chatsRes.data.chats || [];

      const hidden = hideAll
        ? allChats
        : allChats.filter(ch => {
            const otherId = ch.otherUser?._id?.toString();
            return userIds.includes(otherId) || communityIds.includes(otherId);
          });

      setHidden(hidden);
      setDndRules(rulesRes.data.rules.filter(r => r.currentlyActive));
    } catch {
      toast.error('Failed to load hidden chats');
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Unlock flow ────────────────────────────────────────────────────────────
  const tryUnlock = (mode) => {
    if (hasPin) {
      sessionStorage.setItem('dnd_unlock_mode', mode);
      setState('pin_entry');
    } else {
      doUnlock(mode);
    }
  };

  const doUnlock = async (mode) => {
    await loadHiddenContent();
    const next = mode === 'peek' ? 'unlocked_peek' : 'unlocked_full';
    setState(next);
    // FIX #3: persist full-unlock across navigation
    if (mode === 'full') {
      sessionStorage.setItem(SESSION_KEY, 'true');
    }
  };

  const submitPin = async () => {
    if (pin.length < 4) { setPinError('Enter at least 4 digits'); return; }
    try {
      const { data } = await api.post('/lists/dnd/pin/verify', { pin });
      if (!data.valid) { setPinError('Incorrect PIN'); setPin(''); return; }
      const mode = sessionStorage.getItem('dnd_unlock_mode') || 'peek';
      sessionStorage.removeItem('dnd_unlock_mode');
      await doUnlock(mode);
    } catch {
      setPinError('Verification failed');
    }
  };

  const relock = () => {
    setState('locked');
    setHidden([]);
    setPin('');
    sessionStorage.removeItem(SESSION_KEY); // FIX #3: clear persistence on manual relock
  };

  const isPeek = state === 'unlocked_peek';
  const isOpen = state === 'unlocked_peek' || state === 'unlocked_full';

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'var(--bg-base)' }}>

      {/* Header */}
      <div style={{ padding:'16px', background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)', display:'flex', alignItems:'center', gap:12 }}>
        <div style={{ width:36, height:36, borderRadius:12, background:'var(--accent-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <Lock size={18} color="var(--accent-light)" />
        </div>
        <div style={{ flex:1 }}>
          <h1 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)' }}>Hidden Chats</h1>
          <p style={{ fontSize:12, color:'var(--text-faint)' }}>Chats hidden by Do Not Disturb</p>
        </div>
        {isOpen && (
          <button
            onClick={relock}
            style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 12px', borderRadius:10, border:'none', background:'rgba(239,68,68,0.12)', color:'var(--danger)', cursor:'pointer', fontSize:13, fontWeight:600 }}
          >
            <Lock size={14} /> Re-lock
          </button>
        )}
      </div>

      {/* ── LOCKED STATE ──────────────────────────────────────────────────── */}
      {state === 'locked' && (
        <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:24, padding:32, textAlign:'center' }}>
          <div style={{ width:72, height:72, borderRadius:24, background:'var(--bg-elevated)', border:'2px solid var(--bg-border)', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Lock size={32} color="var(--text-muted)" />
          </div>
          <div>
            <p style={{ color:'var(--text-primary)', fontWeight:600, fontSize:16, marginBottom:6 }}>This area is locked</p>
            <p style={{ color:'var(--text-faint)', fontSize:13, maxWidth:280, lineHeight:1.6 }}>
              Chats hidden by your Do Not Disturb rules live here. Choose how you want to access them.
            </p>
          </div>
          <div style={{ display:'flex', gap:12, flexWrap:'wrap', justifyContent:'center' }}>
            <button
              onClick={() => tryUnlock('peek')}
              style={{ display:'flex', alignItems:'center', gap:8, padding:'12px 20px', borderRadius:14, border:'1px solid var(--bg-border)', background:'var(--bg-elevated)', color:'var(--text-primary)', cursor:'pointer', fontWeight:600, fontSize:14 }}
            >
              <Eye size={16} color="var(--accent-light)" /> Peek
              <span style={{ fontSize:11, color:'var(--text-faint)', fontWeight:400 }}>(re-hides on leave)</span>
            </button>
            <button
              onClick={() => tryUnlock('full')}
              style={{ display:'flex', alignItems:'center', gap:8, padding:'12px 20px', borderRadius:14, border:'none', background:'var(--accent)', color:'#fff', cursor:'pointer', fontWeight:600, fontSize:14 }}
            >
              <Unlock size={16} /> Unlock
              <span style={{ fontSize:11, color:'rgba(255,255,255,0.7)', fontWeight:400 }}>(stay open)</span>
            </button>
          </div>
          <button
            onClick={() => navigate('/settings')}
            style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', fontSize:12, textDecoration:'underline' }}
          >
            Manage DND rules in Settings
          </button>
        </div>
      )}

      {/* ── PIN ENTRY ─────────────────────────────────────────────────────── */}
      {state === 'pin_entry' && (
        <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:20, padding:32 }}>
          <div style={{ width:56, height:56, borderRadius:18, background:'var(--accent-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Lock size={24} color="var(--accent-light)" />
          </div>
          <div style={{ textAlign:'center' }}>
            <p style={{ color:'var(--text-primary)', fontWeight:700, fontSize:16, marginBottom:4 }}>Enter your PIN</p>
            <p style={{ color:'var(--text-faint)', fontSize:13 }}>You set a PIN to protect this area</p>
          </div>
          {/* PIN dots */}
          <div style={{ display:'flex', gap:10 }}>
            {[0,1,2,3].map(i => (
              <div key={i} style={{ width:14, height:14, borderRadius:'50%', background: pin.length > i ? 'var(--accent)' : 'var(--bg-border)', transition:'background 0.15s' }} />
            ))}
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={pin}
            onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setPinError(''); }}
            onKeyDown={e => e.key === 'Enter' && submitPin()}
            placeholder="Enter PIN"
            autoFocus
            style={{ width:160, textAlign:'center', letterSpacing:8, fontSize:20, padding:'10px 16px', background:'var(--input-bg)', border:`1px solid ${pinError ? 'var(--danger)' : 'var(--input-border)'}`, borderRadius:12, color:'var(--text-primary)', outline:'none' }}
          />
          {pinError && <p style={{ color:'var(--danger)', fontSize:13 }}>{pinError}</p>}
          <div style={{ display:'flex', gap:10 }}>
            <button
              onClick={() => { setState('locked'); setPin(''); setPinError(''); }}
              style={{ padding:'10px 20px', borderRadius:12, border:'none', background:'var(--bg-elevated)', color:'var(--text-secondary)', cursor:'pointer', fontWeight:500 }}
            >
              Cancel
            </button>
            <button
              onClick={submitPin}
              style={{ padding:'10px 24px', borderRadius:12, border:'none', background:'var(--accent)', color:'#fff', cursor:'pointer', fontWeight:700 }}
            >
              Unlock
            </button>
          </div>
        </div>
      )}

      {/* ── UNLOCKED STATE ────────────────────────────────────────────────── */}
      {isOpen && (
        <div style={{ flex:1, overflowY:'auto' }}>

          {/* FIX #1: Peek banner */}
          {isPeek && (
            <div style={{ padding:'8px 16px', background:'rgba(251,146,60,0.1)', borderBottom:'1px solid rgba(251,146,60,0.2)', display:'flex', alignItems:'center', gap:8 }}>
              <Eye size={14} color="var(--warning)" />
              <p style={{ fontSize:12, color:'var(--warning)', flex:1 }}>
                Peek mode — chats will re-hide when you leave this page
              </p>
            </div>
          )}

          {/* Active DND rules summary */}
          {dndRules.length > 0 && (
            <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--bg-elevated)' }}>
              <p style={{ fontSize:11, color:'var(--text-faint)', marginBottom:6, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.06em' }}>Active DND Rules</p>
              {dndRules.map(r => (
                <div key={r._id} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                  <Clock size={12} color="var(--text-faint)" />
                  <span style={{ fontSize:12, color:'var(--text-muted)' }}>
                    {r.targetType === 'all' ? 'Entire app' : r.targetType}
                    {r.scheduleStart
                      ? ` · ${r.scheduleStart} – ${r.scheduleEnd} daily`
                      : r.manualUntil
                        ? ` · until ${format(new Date(r.manualUntil), 'h:mm a')}`
                        : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Chat list */}
          {loading ? (
            <div style={{ display:'flex', justifyContent:'center', padding:32 }}>
              <div style={{ width:28, height:28, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
            </div>

          ) : hiddenChats.length === 0 ? (
            // ── FIX #4: Empty state with CTA ──────────────────────────────
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:240, gap:14, padding:32, textAlign:'center' }}>
              <ShieldOff size={40} color="var(--text-faint)" style={{ opacity:0.5 }} />
              <div>
                <p style={{ fontSize:15, fontWeight:600, color:'var(--text-primary)', marginBottom:6 }}>No chats are hidden right now</p>
                <p style={{ fontSize:13, color:'var(--text-faint)', lineHeight:1.6, maxWidth:260 }}>
                  DND rules hide distracting chats during focus time. Set one up to get started.
                </p>
              </div>
              <button
                onClick={() => navigate('/settings')}
                style={{ padding:'9px 20px', borderRadius:12, border:'none', background:'var(--accent-dim)', color:'var(--accent-light)', cursor:'pointer', fontSize:13, fontWeight:600 }}
              >
                Set up DND rules →
              </button>
            </div>

          ) : (
            hiddenChats.map(chat => {
              const other   = chat.otherUser;
              const online  = other && isOnline(other._id);
              const lastMsg = chat.lastMessage;

              // FIX #2: Encrypted message label
              const lastMsgPreview = lastMsg
                ? lastMsg.iv
                  ? '🔒 Encrypted message'
                  : lastMsg.content
                : 'No messages yet';

              return (
                <div
                  key={chat._id}
                  onClick={() => navigate(`/chats/${chat._id}`)}
                  style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 16px', cursor:'pointer', borderBottom:'1px solid var(--bg-surface)', transition:'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  {/* Avatar */}
                  <div style={{ position:'relative', flexShrink:0 }}>
                    <img
                      src={other?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${other?.username}`}
                      style={{ width:50, height:50, borderRadius:'50%', objectFit:'cover' }}
                      alt=""
                    />
                    {online && (
                      <span style={{ position:'absolute', bottom:1, right:1, width:12, height:12, background:'var(--online)', borderRadius:'50%', border:'2px solid var(--bg-base)' }} />
                    )}
                  </div>

                  {/* Info */}
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <span style={{ fontWeight:600, color:'var(--text-primary)', fontSize:15 }}>
                        {other?.username || 'Unknown'}
                      </span>
                      {lastMsg && (
                        <span style={{ fontSize:11, color:'var(--text-faint)' }}>
                          {msgTime(lastMsg.createdAt)}
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize:13, color:'var(--text-faint)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginTop:2 }}>
                      {lastMsgPreview}
                    </p>
                  </div>

                  {/* Unread badge */}
                  {chat.unreadCount > 0 && (
                    <span style={{ minWidth:20, height:20, borderRadius:10, background:'var(--accent)', color:'#fff', fontSize:11, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', padding:'0 5px' }}>
                      {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}