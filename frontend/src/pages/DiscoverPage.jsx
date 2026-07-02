import { useState, useEffect } from 'react';
import api from '../services/api';
import toast from 'react-hot-toast';
import ReportModal from '../components/shared/ReportModal';

const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat',
  'Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh',
  'Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab',
  'Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh',
  'Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir',
  'Ladakh','Lakshadweep','Puducherry',
];

export default function DiscoverPage() {
  const [filters, setFilters] = useState({ minAge: '', maxAge: '', gender: '', state: '', interests: '', name: '' });
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [sending, setSending] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);

  const setFilter = (k, v) => setFilters(p => ({ ...p, [k]: v }));

  // Live search by name
  useEffect(() => {
    if (filters.name.length >= 2) {
      const t = setTimeout(() => search(), 400);
      return () => clearTimeout(t);
    }
  }, [filters.name]);

  const search = async (e) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v); });
      const { data } = await api.get(`/users/discover?${params}`);
      setUsers(data.users);
      setSearched(true);
    } catch { toast.error('Search failed'); }
    finally { setLoading(false); }
  };

  const sendRequest = async (userId) => {
    setSending(p => ({ ...p, [userId]: true }));
    try {
      await api.post('/requests/send', { receiverId: userId });
      toast.success('Chat request sent!');
      setUsers(prev => prev.filter(u => u._id !== userId));
      setSelectedUser(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send request');
    } finally { setSending(p => ({ ...p, [userId]: false })); }
  };

  const S = { // styles
    page: { display: 'flex', flexDirection: 'column', height: '100%' },
    header: { padding: '16px', borderBottom: '1px solid var(--bg-elevated)', background: 'var(--bg-surface)' },
    filterForm: { padding: '12px 16px', borderBottom: '1px solid var(--bg-elevated)', background: 'var(--bg-surface)' },
    results: { flex: 1, overflowY: 'auto' },
    card: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--bg-surface)', cursor: 'pointer', transition: 'background 0.15s' },
    gridInput: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 },
    filterInput: { width: '100%', background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '8px 12px', color: 'var(--text-primary)', fontSize: '13px', outline: 'none' },
  };

  return (
    <div style={S.page}>
      <div style={S.header}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#fff' }}>Discover People</h1>
        <p style={{ color: 'var(--text-faint)', fontSize: '13px', marginTop: 2 }}>Filter-based discovery — connect with people who match your vibe</p>
      </div>

      <form onSubmit={search} style={S.filterForm}>
        {/* Name search */}
        <div style={{ marginBottom: 8 }}>
          <div style={{ position: 'relative' }}>
            <input style={{ ...S.filterInput, paddingLeft: 36 }} placeholder=" Search by username..." value={filters.name} onChange={e => setFilter('name', e.target.value)} />
          </div>
        </div>

        <div style={S.gridInput}>
          <input style={S.filterInput} type="number" min={1} max={100} placeholder="Min age" value={filters.minAge} onChange={e => setFilter('minAge', e.target.value)} />
          <input style={S.filterInput} type="number" min={1} max={100} placeholder="Max age" value={filters.maxAge} onChange={e => setFilter('maxAge', e.target.value)} />
        </div>

        <div style={S.gridInput}>
          <select style={S.filterInput} value={filters.gender} onChange={e => setFilter('gender', e.target.value)}>
            <option value="">Any gender</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="non-binary">Non-binary</option>
          </select>
          <select style={S.filterInput} value={filters.state} onChange={e => setFilter('state', e.target.value)}>
            <option value="">Any state</option>
            {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div style={{ marginBottom: 8 }}>
          <input style={S.filterInput} placeholder="Interests (comma-separated)" value={filters.interests} onChange={e => setFilter('interests', e.target.value)} />
        </div>

        <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%', padding: '10px' }}>
          {loading ? 'Searching...' : ' Search People'}
        </button>
      </form>

      <div style={S.results}>
        {!searched && users.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12, color: 'var(--bg-subtle)', textAlign: 'center', padding: '0 32px' }}>
            <div style={{ fontSize: 48 }}></div>
            <p style={{ fontWeight: 600, color: 'var(--text-muted)' }}>Find your people</p>
            <p style={{ fontSize: '13px' }}>Use the filters above to discover people who share your interests</p>
          </div>
        ) : users.length === 0 && searched ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 8, color: 'var(--bg-subtle)' }}>
            <div style={{ fontSize: 48 }}></div>
            <p>No users found. Try different filters.</p>
          </div>
        ) : (
          users.map(u => (
            <div key={u._id} style={{ ...S.card, background: selectedUser?._id === u._id ? 'var(--bg-elevated)' : 'transparent' }} onClick={() => setSelectedUser(selectedUser?._id === u._id ? null : u)}>
              {/* Avatar with online dot */}
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <img src={u.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${u.username}`}
                  style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover' }} alt="" />
                {u.isOnline && <span style={{ position: 'absolute', bottom: 2, right: 2, width: 12, height: 12, background: 'var(--online)', borderRadius: '50%', border: '2px solid var(--bg-base)' }} />}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>{u.username}</span>
                  {u.isOnline && <span style={{ fontSize: '11px', color: 'var(--online)', background: 'rgba(52,211,153,0.1)', borderRadius: 8, padding: '1px 6px' }}>Online</span>}
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-faint)', marginTop: 2 }}>{u.age} · {u.gender} · {u.state}</p>
                {((u.statuses && u.statuses.length) ? u.statuses[0] : u.status) && (
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 2 }}>
                    {((u.statuses && u.statuses.length) ? u.statuses[0].text : u.status?.text) || ''}
                  </p>
                )}
                {u.interests?.length > 0 && (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                    {u.interests.slice(0, 3).map(i => (
                      <span key={i} style={{ fontSize: '11px', background: 'var(--accent-dim)', color: 'var(--accent-light)', borderRadius: 8, padding: '2px 8px' }}>{i}</span>
                    ))}
                  </div>
                )}
                {u.bio && <p style={{ fontSize: '12px', color: 'var(--bg-subtle)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.bio}</p>}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                <button onClick={e => { e.stopPropagation(); sendRequest(u._id); }} disabled={sending[u._id]} className="btn-primary" style={{ padding: '6px 14px', fontSize: '13px' }}>
                  {sending[u._id] ? '...' : '+ Connect'}
                </button>
                <button onClick={e => { e.stopPropagation(); setReportTarget(u); }} style={{
                  padding: '6px 14px', fontSize: '12px', borderRadius: 10, border: 'none',
                  background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', cursor: 'pointer',
                }}>Report</button>
              </div>
            </div>
          ))
        )}
      </div>

      {reportTarget && <ReportModal user={reportTarget} onClose={() => setReportTarget(null)} />}
    </div>
  );
}
