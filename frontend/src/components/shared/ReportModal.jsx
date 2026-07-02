import { useState, useEffect } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';

const CATEGORIES = [
  { value: 'spam', label: ' Spam', desc: 'Sending unsolicited messages or promotions' },
  { value: 'harassment', label: ' Harassment', desc: 'Threatening, bullying or abusive behavior' },
  { value: 'fake_profile', label: ' Fake Profile', desc: 'Impersonating someone or using false identity' },
  { value: 'inappropriate_content', label: ' Inappropriate Content', desc: 'Sending inappropriate images or messages' },
  { value: 'hate_speech', label: ' Hate Speech', desc: 'Promoting hatred based on identity' },
  { value: 'scam', label: ' Scam', desc: 'Attempting to defraud or deceive' },
  { value: 'underage', label: ' Underage', desc: 'Appears to be under 18' },
  { value: 'other', label: ' Other', desc: 'Other violation not listed above' },
];

export default function ReportModal({ user, onClose }) {
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get(`/users/${user._id}/report-stats`).then(r => setStats(r.data)).catch(() => {});
  }, [user._id]);

  const submit = async () => {
    if (!category) { toast.error('Please select a report category'); return; }
    setLoading(true);
    try {
      await api.post(`/users/${user._id}/report`, { category, description });
      toast.success('Report submitted successfully');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit report');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.7)' }}>
      <div style={{ width: '100%', maxWidth: 480, background: 'var(--bg-surface)', border: '1px solid var(--bg-elevated)', borderRadius: 20, overflow: 'hidden', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#fff' }}>Report User</h2>
            <p style={{ fontSize: '13px', color: 'var(--text-faint)', marginTop: 2 }}>Reporting @{user.username}</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', fontSize: 20, padding: 4 }}></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {/* Report stats for this user */}
          {stats && stats.totalReports > 0 && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, padding: 12, marginBottom: 16 }}>
              <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--danger)' }}> Community Report Data</p>
              <p style={{ fontSize: '12px', color: '#fca5a5', marginTop: 4 }}>
                This user has been reported <strong>{stats.totalReports}</strong> time{stats.totalReports !== 1 ? 's' : ''} — <strong>{stats.reportPercentage}%</strong> of user base
              </p>
              {stats.byCategory?.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {stats.byCategory.map(c => (
                    <span key={c._id} style={{ fontSize: '11px', background: 'rgba(239,68,68,0.2)', color: '#fca5a5', borderRadius: 8, padding: '2px 8px' }}>
                      {c._id.replace(/_/g, ' ')}: {c.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Category selection */}
          <p style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-muted)', marginBottom: 10 }}>Select reason for reporting:</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {CATEGORIES.map(c => (
              <label key={c.value} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 12, cursor: 'pointer',
                background: category === c.value ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                border: category === c.value ? '1px solid var(--accent)' : '1px solid var(--bg-border)',
                transition: 'all 0.15s',
              }}>
                <input type="radio" name="category" value={c.value} checked={category === c.value} onChange={() => setCategory(c.value)} style={{ marginTop: 3, accentColor: 'var(--accent)' }} />
                <div>
                  <p style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-secondary)' }}>{c.label}</p>
                  <p style={{ fontSize: '12px', color: 'var(--text-faint)', marginTop: 1 }}>{c.desc}</p>
                </div>
              </label>
            ))}
          </div>

          {/* Description */}
          <div style={{ marginTop: 16 }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, color: 'var(--text-muted)', marginBottom: 6 }}>Additional details (optional)</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={500}
              placeholder="Describe what happened..."
              style={{ width: '100%', background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 12, padding: '10px 12px', color: 'var(--text-primary)', fontSize: '13px', resize: 'none', outline: 'none', boxSizing: 'border-box' }}
              rows={3} />
          </div>
        </div>

        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--bg-elevated)', display: 'flex', gap: 10 }}>
          <button onClick={onClose} className="btn-secondary" style={{ flex: 1, padding: '10px' }}>Cancel</button>
          <button onClick={submit} disabled={loading || !category} style={{
            flex: 1, padding: '10px', borderRadius: 12, border: 'none', cursor: loading || !category ? 'not-allowed' : 'pointer',
            background: loading || !category ? '#374151' : '#dc2626', color: '#fff', fontWeight: 600, fontSize: '14px',
          }}>
            {loading ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </div>
    </div>
  );
}
