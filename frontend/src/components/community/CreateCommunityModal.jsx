import { useState } from 'react';
import { X } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';

const CATEGORIES = [
  'gaming','music','technology','sports','education',
  'art','food','travel','fitness','other',
];

export default function CreateCommunityModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '', description: '', category: 'other', tags: '',
    isPrivate: false, requiresApproval: false, rules: '',
    icon: null, themeBackground: '#1a1a2e',
  });
  const [loading,     setLoading]     = useState(false);
  const [iconPreview, setIconPreview] = useState(null);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleIcon = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error('Icon must be under 2MB'); return; }
    set('icon', file);
    setIconPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Community name is required'); return; }
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name',        form.name.trim());
      fd.append('description', form.description);
      fd.append('category',    form.category);
      fd.append('tags',        JSON.stringify(form.tags.split(',').map(t => t.trim()).filter(Boolean)));
      fd.append('isPrivate',        form.isPrivate);
      fd.append('requiresApproval', form.requiresApproval);
      fd.append('rules',       form.rules);
      fd.append('theme',       JSON.stringify({ background: form.themeBackground, accent: '#7c3aed' }));
      if (form.icon) fd.append('icon', form.icon);

      const { data } = await api.post('/communities', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Community created!');
      onCreated(data.community);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create community');
    } finally {
      setLoading(false);
    }
  };

  const iStyle = {
    width:'100%', background:'var(--input-bg)', border:'1px solid var(--input-border)',
    borderRadius:10, padding:'9px 12px', color:'var(--text-primary)',
    fontSize:14, outline:'none', boxSizing:'border-box',
  };

  const labelStyle = {
    display:'block', fontSize:13, fontWeight:500,
    color:'var(--text-secondary)', marginBottom:5,
  };

  return (
    <div style={{ position:'fixed', inset:0, zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', padding:16, background:'rgba(0,0,0,0.7)' }}>
      <div style={{ width:'100%', maxWidth:500, background:'var(--bg-surface)', border:'1px solid var(--bg-elevated)', borderRadius:20, padding:24, maxHeight:'90vh', overflowY:'auto' }}>

        {/* Header */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
          <h2 style={{ fontSize:18, fontWeight:700, color:'var(--text-primary)' }}>Create Community</h2>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', display:'flex' }}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:16 }}>

          {/* Icon upload */}
          <div style={{ display:'flex', alignItems:'center', gap:16 }}>
            <div style={{ width:64, height:64, borderRadius:18, overflow:'hidden', background:form.themeBackground, border:'2px solid var(--bg-border)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              {iconPreview
                ? <img src={iconPreview} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                : <span style={{ color:'#fff', fontSize:22, fontWeight:700 }}>{form.name[0]?.toUpperCase() || '?'}</span>
              }
            </div>
            <div>
              <label style={{ cursor:'pointer', fontSize:13, color:'var(--accent-light)', fontWeight:500 }}>
                Upload Icon
                <input type="file" accept="image/*" onChange={handleIcon} style={{ display:'none' }} />
              </label>
              <p style={{ fontSize:11, color:'var(--text-faint)', marginTop:3 }}>Optional · Max 2MB</p>
            </div>
          </div>

          {/* Name */}
          <div>
            <label style={labelStyle}>Community Name *</label>
            <input
              style={iStyle}
              placeholder="e.g., MumbaiGamers"
              value={form.name}
              onChange={e => set('name', e.target.value)}
              maxLength={50}
              required
            />
          </div>

          {/* Description */}
          <div>
            <label style={labelStyle}>Description</label>
            <textarea
              style={{ ...iStyle, resize:'none' }}
              rows={3}
              placeholder="What is this community about?"
              value={form.description}
              onChange={e => set('description', e.target.value)}
              maxLength={500}
            />
          </div>

          {/* Category */}
          <div>
            <label style={labelStyle}>Category</label>
            <select style={iStyle} value={form.category} onChange={e => set('category', e.target.value)}>
              {CATEGORIES.map(c => (
                <option key={c} value={c} style={{ textTransform:'capitalize' }}>{c}</option>
              ))}
            </select>
          </div>

          {/* Tags */}
          <div>
            <label style={labelStyle}>Tags (comma-separated)</label>
            <input
              style={iStyle}
              placeholder="fps, pvp, mobile"
              value={form.tags}
              onChange={e => set('tags', e.target.value)}
            />
          </div>

          {/* Background color */}
          <div>
            <label style={labelStyle}>Background Color</label>
            <input
              type="color"
              value={form.themeBackground}
              onChange={e => set('themeBackground', e.target.value)}
              style={{ width:'100%', height:40, borderRadius:10, border:'1px solid var(--bg-border)', background:'var(--bg-elevated)', cursor:'pointer', padding:2 }}
            />
          </div>

          {/* Toggles */}
          <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
            {[
              { key:'requiresApproval', label:'Require approval to join' },
              { key:'isPrivate',        label:'Private community (invite only)' },
            ].map(({ key, label }) => (
              <div key={key} style={{ display:'flex', alignItems:'center', gap:12, cursor:'pointer' }} onClick={() => set(key, !form[key])}>
                {/* Toggle */}
                <div style={{ width:44, height:24, borderRadius:12, background: form[key] ? 'var(--accent)' : 'var(--bg-border)', position:'relative', flexShrink:0, transition:'background 0.2s', cursor:'pointer' }}>
                  <span style={{ position:'absolute', top:2, left: form[key] ? 22 : 2, width:20, height:20, background:'#fff', borderRadius:'50%', transition:'left 0.2s', boxShadow:'0 1px 3px rgba(0,0,0,0.3)' }} />
                </div>
                <span style={{ fontSize:13, color:'var(--text-secondary)' }}>{label}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div style={{ display:'flex', gap:10, paddingTop:4 }}>
            <button type="button" onClick={onClose} className="btn-secondary" style={{ flex:1 }}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" style={{ flex:1 }} disabled={loading}>
              {loading ? 'Creating...' : 'Create Community'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
