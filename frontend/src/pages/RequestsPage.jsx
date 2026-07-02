import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Send, Clock, CheckCircle, XCircle, Flag } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { useSocket } from '../context/SocketContext';
import ReportModal from '../components/shared/ReportModal';

export default function RequestsPage() {
  const [requests,     setRequests]     = useState({ sent:[], received:[] });
  const [tab,          setTab]          = useState('received');
  const [loading,      setLoading]      = useState(true);
  const [reportTarget, setReportTarget] = useState(null);
  const { socket } = useSocket();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/requests');
      setRequests(data);
    } catch { toast.error('Failed to load requests'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* Real-time socket listeners */
  useEffect(() => {
    if (!socket) return;

    const onReceived = ({ request }) => {
      if (!request) return;
      setRequests(p => ({ ...p, received: [request, ...p.received] }));
      toast(`New request from ${request.sender?.username || 'someone'}`, { icon: null });
    };

    const onResponded = ({ request }) => {
      if (!request) return;
      setRequests(p => ({
        ...p,
        sent: p.sent.map(r => r._id === request._id ? { ...r, status: request.status } : r),
      }));
      if (request.status === 'accepted') {
        toast.success('Your request was accepted!');
      }
    };

    socket.on('chat_request_received',  onReceived);
    socket.on('chat_request_responded', onResponded);
    return () => {
      socket.off('chat_request_received',  onReceived);
      socket.off('chat_request_responded', onResponded);
    };
  }, [socket]);

  const respond = async (requestId, action) => {
    try {
      const { data } = await api.put(`/requests/${requestId}/respond`, { action });
      toast.success(action === 'accept' ? 'Request accepted! Chat unlocked.' : 'Request declined');
      if (action === 'accept' && data.chat) navigate(`/chats/${data.chat._id}`);
      setRequests(prev => ({
        ...prev,
        received: prev.received.map(r =>
          r._id === requestId ? { ...r, status: data.request.status } : r
        ),
      }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to respond');
    }
  };

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%' }}>
      <div style={{ width:32, height:32, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  const pending  = requests.received.filter(r => r.status === 'pending');
  const tabData  = tab === 'received' ? requests.received : requests.sent;

  const statusBadge = (status) => {
    if (status === 'accepted') return { bg:'rgba(52,211,153,0.12)', color:'var(--online)',   Icon: CheckCircle, label:'Accepted' };
    if (status === 'rejected') return { bg:'rgba(248,113,113,0.12)', color:'var(--danger)',  Icon: XCircle,     label:'Declined' };
    return                            { bg:'rgba(251,191,36,0.12)',  color:'var(--warning)', Icon: Clock,       label:'Pending'  };
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'var(--bg-base)' }}>

      {/* Header */}
      <div style={{ padding:'16px', borderBottom:'1px solid var(--bg-elevated)', background:'var(--bg-surface)' }}>
        <h1 style={{ fontSize:20, fontWeight:700, color:'var(--text-primary)' }}>Requests</h1>
        {pending.length > 0 && (
          <p style={{ fontSize:13, color:'var(--accent-light)', marginTop:4 }}>
            {pending.length} pending request{pending.length !== 1 ? 's' : ''} awaiting your response
          </p>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--bg-elevated)', background:'var(--bg-surface)' }}>
        {[
          { key:'received', label:`Received`, count: requests.received.length, Icon: UserPlus },
          { key:'sent',     label:`Sent`,     count: requests.sent.length,     Icon: Send     },
        ].map(({ key, label, count, Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              flex:1, padding:'12px', fontSize:14, fontWeight:500,
              background:'none', border:'none', cursor:'pointer',
              color: tab === key ? 'var(--accent-light)' : 'var(--text-faint)',
              borderBottom: tab === key ? '2px solid var(--accent)' : '2px solid transparent',
              transition:'all 0.15s', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
            }}
          >
            <Icon size={15} />
            {label}
            <span style={{ minWidth:20, height:20, borderRadius:10, background: tab===key ? 'var(--accent)' : 'var(--bg-elevated)', color: tab===key ? '#fff' : 'var(--text-faint)', fontSize:11, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', padding:'0 5px' }}>
              {count}
            </span>
          </button>
        ))}
      </div>

      <div style={{ flex:1, overflowY:'auto', borderTop:'1px solid var(--bg-border)', background:'var(--bg-base)' }}>
        {tabData.length === 0 ? (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:12, textAlign:'center', padding:'0 32px' }}>
            <div style={{ width:64, height:64, borderRadius:20, background:'var(--bg-elevated)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              {tab === 'received'
                ? <UserPlus size={28} color="var(--text-faint)" />
                : <Send     size={28} color="var(--text-faint)" />
              }
            </div>
            <p style={{ color:'var(--text-muted)', fontWeight:500 }}>No {tab} requests</p>
            <p style={{ color:'var(--text-faint)', fontSize:13 }}>
              {tab === 'received'
                ? 'When someone sends you a request, it will appear here'
                : 'Go to Discover to find and connect with people'}
            </p>
          </div>
        ) : tabData.map(req => {
          const person = tab === 'received' ? req.sender : req.receiver;
          const badge  = statusBadge(req.status);

          return (
            <div key={req._id} style={{ padding:'14px 16px', borderBottom:'1px solid var(--bg-border)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                <img
                  src={person?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${person?.username}`}
                  style={{ width:48, height:48, borderRadius:'50%', objectFit:'cover', flexShrink:0 }}
                  alt=""
                />
                <div style={{ flex:1, minWidth:0 }}>
                  <p style={{ fontWeight:600, color:'var(--text-primary)', fontSize:15 }}>{person?.username}</p>
                  {req.message && (
                    <p style={{ fontSize:13, color:'var(--text-muted)', marginTop:2, fontStyle:'italic' }}>"{req.message}"</p>
                  )}
                  <p style={{ fontSize:11, color:'var(--text-faint)', marginTop:3 }}>
                    {formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}
                  </p>
                </div>

                {/* Accept / Decline or status badge */}
                {tab === 'received' && req.status === 'pending' ? (
                  <div style={{ display:'flex', flexDirection:'column', gap:6, flexShrink:0 }}>
                    <button
                      onClick={() => respond(req._id, 'accept')}
                      style={{ padding:'7px 16px', borderRadius:10, border:'none', background:'var(--accent)', color:'#fff', fontWeight:600, fontSize:13, cursor:'pointer' }}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => respond(req._id, 'reject')}
                      style={{ padding:'7px 16px', borderRadius:10, border:'none', background:'var(--bg-elevated)', color:'var(--text-muted)', fontWeight:500, fontSize:13, cursor:'pointer' }}
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize:12, fontWeight:500, padding:'4px 10px', borderRadius:20, flexShrink:0, background:badge.bg, color:badge.color, display:'flex', alignItems:'center', gap:4 }}>
                    <badge.Icon size={12} />
                    {badge.label}
                  </span>
                )}
              </div>

              {/* Meta info + report — received pending only */}
              {tab === 'received' && req.status === 'pending' && (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginTop:10, paddingTop:8, borderTop:'1px solid var(--bg-surface)' }}>
                  <p style={{ fontSize:12, color:'var(--text-faint)' }}>
                    {[person?.age && `${person.age} yrs`, person?.state, person?.gender].filter(Boolean).join(' · ')}
                  </p>
                  <button
                    onClick={() => setReportTarget(person)}
                    style={{ fontSize:12, color:'var(--danger)', background:'rgba(239,68,68,0.1)', border:'none', borderRadius:8, padding:'4px 10px', cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}
                  >
                    <Flag size={12} /> Report
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {reportTarget && <ReportModal user={reportTarget} onClose={() => setReportTarget(null)} />}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
