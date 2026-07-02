import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';
import CreateCommunityModal from '../components/community/CreateCommunityModal';

export default function CommunityPage() {
  const [myCommunities, setMyCommunities] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get('/communities/my');
        setMyCommunities(data.communities);
      } catch {}
      finally { setLoading(false); }
    };
    load();
  }, []);

  const search = async (overrideCat) => {
    try {
      const params = new URLSearchParams();
      if (query) params.append('q', query);
      const cat = overrideCat !== undefined ? overrideCat : category;
      if (cat) params.append('category', cat);
      const { data } = await api.get(`/communities/search?${params}`);
      setSearchResults(data.communities);
    } catch { toast.error('Search failed'); }
  };

  // Auto-search on mount and when category filter changes
  useEffect(() => { search(category); }, [category]);

  const join = async (communityId, requiresApproval) => {
    try {
      const { data } = await api.post(`/communities/${communityId}/join`);
      toast.success(data.message);
      if (!requiresApproval) navigate(`/community/${communityId}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to join');
    }
  };

  const CATEGORIES = ['gaming', 'music', 'technology', 'sports', 'education', 'art', 'food', 'travel', 'fitness', 'other'];

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
      <div style={{ padding:"16px", borderBottom:"1px solid var(--bg-elevated)", background:"var(--bg-surface)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div>
            <h1 style={{ fontSize:"20px", fontWeight:700, color:"var(--text-primary)" }}>Community</h1>
            <p style={{ color:"var(--text-muted)", fontSize:"13px", marginTop:2 }}>Anonymous group spaces</p>
          </div>
          <button onClick={() => setShowCreate(true)} className="btn-primary" style={{ fontSize:"13px", padding:"6px 12px" }}>
            + Create
          </button>
        </div>
      </div>

      {/* Search */}
      <div style={{ padding:"12px 16px", borderBottom:"1px solid var(--bg-elevated)", gap:8, display:"flex", flexDirection:"column" }}>
        <div style={{ display:"flex", gap:8 }}>
          <input
            type="text"
            className="input-field" style={{ flex:1 }}
            placeholder="Search communities..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
          />
          <button onClick={search} className="btn-secondary" style={{ padding:"8px 12px" }}>Search</button>
        </div>
        <div style={{ display:"flex", gap:8, overflowX:"auto", paddingBottom:4 }}>
          <button onClick={() => { setCategory(''); search(''); }} style={{ flexShrink:0, padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:500, cursor:'pointer', background: !category ? 'var(--accent)' : 'var(--bg-elevated)', color: !category ? '#fff' : 'var(--text-muted)', border:'none' }}>All</button>
          {CATEGORIES.map(c => (
            <button key={c} onClick={() => { setCategory(c); search(c); }} style={{ flexShrink:0, padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:500, cursor:'pointer', textTransform:'capitalize', background: category === c ? 'var(--accent)' : 'var(--bg-elevated)', color: category === c ? '#fff' : 'var(--text-muted)', border:'none' }}>{c}</button>
          ))}
        </div>
      </div>

      <div style={{ flex:1, overflowY:"auto" }}>
        {/* My Communities */}
        {myCommunities.length > 0 && (
          <div style={{ padding:"16px 16px 8px" }}>
            <h2 style={{ fontSize:"11px", fontWeight:600, color:"var(--bg-subtle)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12 }}>Your Communities</h2>
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {myCommunities.map(({ community, role, anonymousAlias }) => community && (
                <Link
                  key={community._id}
                  to={`/community/${community._id}`}
                  style={{ display:"flex", alignItems:"center", gap:12, padding:12, borderRadius:14, background:"var(--bg-elevated)", textDecoration:"none" }}
                >
                  <div style={{ width:40, height:40, borderRadius:12, overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, backgroundColor: community.theme?.background || "#2e1065" }}>
                    {community.icon?.url ? (
                      <img src={community.icon.url} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                    ) : (
                      <span style={{ color:"var(--text-primary)", fontWeight:700, fontSize:"14px" }}>{community.name[0].toUpperCase()}</span>
                    )}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <p style={{ fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{community.name}</p>
                    <p style={{ fontSize:"12px", color:"var(--text-muted)" }}>{community.memberCount} members · You're {anonymousAlias}</p>
                  </div>
                  {role !== 'member' && (
                    <span style={{ fontSize:"11px", background:"var(--accent-dim)", color:"var(--accent-xlight)", padding:"2px 8px", borderRadius:20, textTransform:"capitalize", flexShrink:0 }}>{role}</span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Search Results */}
        {searchResults.length > 0 && (
          <div style={{ padding:"16px 16px 8px" }}>
            <h2 style={{ fontSize:"11px", fontWeight:600, color:"var(--bg-subtle)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12 }}>Search Results</h2>
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {searchResults.map(c => {
                const isMember = myCommunities.some(m => m.community?._id === c._id);
                return (
                  <div key={c._id} style={{ display:"flex", alignItems:"center", gap:12, padding:12, borderRadius:14, background:"var(--bg-elevated)" }}>
                    <div style={{ width:40, height:40, borderRadius:12, overflow:"hidden", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", backgroundColor: c.theme?.background || "#1a1a2e" }}>
                      {c.icon?.url ? (
                        <img src={c.icon.url} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                      ) : (
                        <span style={{ color:"var(--text-primary)", fontWeight:700, fontSize:"14px" }}>{c.name[0].toUpperCase()}</span>
                      )}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <p style={{ fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.name}</p>
                      <p style={{ fontSize:"12px", color:"var(--text-muted)", textTransform:"capitalize" }}>{c.category} · {c.memberCount} members</p>
                      {c.description && <p style={{ fontSize:"12px", color:"var(--text-faint)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", marginTop:2 }}>{c.description}</p>}
                    </div>
                    {isMember ? (
                      <Link to={`/community/${c._id}`} style={{ fontSize:"12px", background:"rgba(52,211,153,0.15)", color:"var(--online)", padding:"6px 12px", borderRadius:10, flexShrink:0, textDecoration:"none" }}>Open</Link>
                    ) : (
                      <button onClick={() => join(c._id, c.requiresApproval)} className="btn-primary" style={{ fontSize:"12px", padding:"6px 12px", flexShrink:0 }}>
                        {c.requiresApproval ? 'Request' : 'Join'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {myCommunities.length === 0 && searchResults.length === 0 && !loading && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100%", gap:16, textAlign:"center", padding:"0 32px" }}>
            <div style={{ width:80, height:80, borderRadius:"50%", background:"var(--bg-elevated)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <svg style={{ color:"var(--bg-subtle)" }} width={40} height={40} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
            </div>
            <div>
              <p style={{ color:"var(--text-muted)", fontWeight:500 }}>No communities yet</p>
              <p style={{ color:"var(--bg-subtle)", fontSize:"13px", marginTop:4 }}>Search for communities or create your own</p>
            </div>
            <button onClick={() => setShowCreate(true)} className="btn-primary">Create Community</button>
          </div>
        )}
      </div>

      {showCreate && (
        <CreateCommunityModal
          onClose={() => setShowCreate(false)}
          onCreated={(community) => {
            setMyCommunities(prev => [{ community, role: 'admin' }, ...prev]);
            setShowCreate(false);
            navigate(`/community/${community._id}`);
          }}
        />
      )}
    </div>
  );
}
