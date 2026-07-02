import { useState, useEffect } from 'react';
import { BarChart2, MessageSquare, TrendingUp, Clock, Users } from 'lucide-react';
import api from '../services/api';
import { format } from 'date-fns';

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:16, padding:18, display:'flex', alignItems:'flex-start', gap:14 }}>
      <div style={{ width:40, height:40, borderRadius:12, background:`${color}20`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
        {icon}
      </div>
      <div>
        <p style={{ fontSize:24, fontWeight:800, color:'var(--text-primary)', lineHeight:1.1 }}>{value}</p>
        <p style={{ fontSize:13, color:'var(--text-secondary)', fontWeight:600, marginTop:2 }}>{label}</p>
        {sub && <p style={{ fontSize:11, color:'var(--text-faint)', marginTop:3 }}>{sub}</p>}
      </div>
    </div>
  );
}

function MiniBarChart({ data, color }) {
  if (!data?.length) return null;
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div style={{ display:'flex', alignItems:'flex-end', gap:4, height:60 }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3 }}>
          <div style={{
            width:'100%', borderRadius:'4px 4px 0 0',
            background: d.count > 0 ? color : 'var(--bg-border)',
            height: `${Math.max((d.count / max) * 52, d.count > 0 ? 6 : 2)}px`,
            transition:'height 0.4s ease',
            opacity: 0.7 + (d.count / max) * 0.3,
          }} title={`${d.date}: ${d.count} messages`} />
        </div>
      ))}
    </div>
  );
}

function HourChart({ hourMap, color }) {
  if (!hourMap?.length) return null;
  const max = Math.max(...hourMap, 1);
  const labels = ['12a','','','3a','','','6a','','','9a','','','12p','','','3p','','','6p','','','9p','',''];
  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-end', gap:2, height:48 }}>
        {hourMap.map((v, i) => (
          <div key={i} style={{ flex:1, borderRadius:'3px 3px 0 0', background: v > 0 ? color : 'var(--bg-border)', height:`${Math.max((v/max)*44, v > 0 ? 4 : 2)}px`, opacity: 0.5 + (v/max)*0.5 }} title={`${i}:00 — ${v} messages`} />
        ))}
      </div>
      <div style={{ display:'flex', marginTop:4 }}>
        {labels.map((l, i) => (
          <div key={i} style={{ flex:1, fontSize:9, color:'var(--text-xfaint)', textAlign:'center' }}>{l}</div>
        ))}
      </div>
    </div>
  );
}

export default function StatsPage() {
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/lists/stats')
      .then(r => setStats(r.data.stats))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%' }}>
      <div style={{ width:32, height:32, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  const peakLabel = stats?.peakHour != null
    ? `${stats.peakHour === 0 ? 12 : stats.peakHour > 12 ? stats.peakHour - 12 : stats.peakHour}${stats.peakHour >= 12 ? 'pm' : 'am'}`
    : '—';

  const totalMessages = (stats?.totalSent || 0) + (stats?.totalReceived || 0);

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'var(--bg-base)' }}>
      {/* Header */}
      <div style={{ padding:'16px', background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)', display:'flex', alignItems:'center', gap:12 }}>
        <div style={{ width:36, height:36, borderRadius:12, background:'var(--accent-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <BarChart2 size={18} color="var(--accent-light)" />
        </div>
        <div>
          <h1 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)' }}>Your Stats</h1>
          <p style={{ fontSize:12, color:'var(--text-faint)' }}>Private — only visible to you</p>
        </div>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:16 }}>
        {/* Overview cards */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:20 }}>
          <StatCard icon={<MessageSquare size={18} color="var(--accent-light)" />} label="Total Messages" value={totalMessages.toLocaleString()} sub="sent + received" color="var(--accent)" />
          <StatCard icon={<TrendingUp size={18} color="var(--online)" />} label="Sent" value={(stats?.totalSent || 0).toLocaleString()} sub="by you" color="var(--online)" />
          <StatCard icon={<MessageSquare size={18} color="var(--warning)" />} label="Received" value={(stats?.totalReceived || 0).toLocaleString()} sub="from others" color="var(--warning)" />
          <StatCard icon={<Clock size={18} color="var(--accent-xlight)" />} label="Peak Hour" value={peakLabel} sub="most active time" color="var(--accent-xlight)" />
        </div>

        {/* Daily activity */}
        <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:16, padding:18, marginBottom:14 }}>
          <p style={{ fontSize:13, fontWeight:700, color:'var(--text-secondary)', marginBottom:14, display:'flex', alignItems:'center', gap:6 }}>
            <TrendingUp size={14} color="var(--accent-light)" /> Last 14 Days
          </p>
          <MiniBarChart data={stats?.dailyActivity} color="var(--accent)" />
          <div style={{ display:'flex', justifyContent:'space-between', marginTop:6 }}>
            <span style={{ fontSize:10, color:'var(--text-faint)' }}>{stats?.dailyActivity?.[0]?.date ? format(new Date(stats.dailyActivity[0].date), 'MMM d') : ''}</span>
            <span style={{ fontSize:10, color:'var(--text-faint)' }}>Today</span>
          </div>
        </div>

        {/* Hour of day */}
        <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:16, padding:18, marginBottom:14 }}>
          <p style={{ fontSize:13, fontWeight:700, color:'var(--text-secondary)', marginBottom:14, display:'flex', alignItems:'center', gap:6 }}>
            <Clock size={14} color="var(--warning)" /> Activity by Hour
          </p>
          <HourChart hourMap={stats?.hourMap} color="var(--warning)" />
        </div>

        {/* Top conversations */}
        {stats?.topChats?.length > 0 && (
          <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:16, padding:18, marginBottom:14 }}>
            <p style={{ fontSize:13, fontWeight:700, color:'var(--text-secondary)', marginBottom:14, display:'flex', alignItems:'center', gap:6 }}>
              <Users size={14} color="var(--online)" /> Most Talked To
            </p>
            {stats.topChats.map((tc, i) => {
              const pct = stats.topChats[0]?.messageCount > 0 ? (tc.messageCount / stats.topChats[0].messageCount) * 100 : 0;
              return (
                <div key={tc.user?._id || i} style={{ display:'flex', alignItems:'center', gap:12, marginBottom:12 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:'var(--text-faint)', width:18, flexShrink:0 }}>#{i+1}</span>
                  <img src={tc.user?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${tc.user?.username}`}
                    style={{ width:34, height:34, borderRadius:'50%', objectFit:'cover', flexShrink:0 }} alt="" />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                      <span style={{ fontSize:13, fontWeight:600, color:'var(--text-primary)' }}>{tc.user?.username}</span>
                      <span style={{ fontSize:12, color:'var(--text-faint)' }}>{tc.messageCount.toLocaleString()}</span>
                    </div>
                    <div style={{ height:5, borderRadius:3, background:'var(--bg-border)', overflow:'hidden' }}>
                      <div style={{ height:'100%', borderRadius:3, background:'var(--online)', width:`${pct}%`, transition:'width 0.6s ease' }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p style={{ textAlign:'center', fontSize:11, color:'var(--text-xfaint)', paddingBottom:16 }}>
          Stats are calculated from your message history. Private to you only.
        </p>
      </div>
    </div>
  );
}