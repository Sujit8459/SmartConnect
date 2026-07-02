import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import toast from 'react-hot-toast';

const INTERESTS = ['music','sports','gaming','movies','travel','food','art','tech','fitness','reading','photography','dance','coding','fashion','finance','cooking'];

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({
    username: user?.username || '',
    bio: user?.bio || '',
    interests: user?.interests || [],
    profilePicture: null,
  });
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setForm({
      username: user?.username || '',
      bio: user?.bio || '',
      interests: user?.interests || [],
      profilePicture: null,
    });
  }, [user]);

  const setField = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const toggleInterest = (interest) => {
    setField('interests',
      form.interests.includes(interest)
      ? form.interests.filter((i) => i !== interest)
      : [...form.interests, interest]
    );
  };

  const handlePicture = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }

    setField('profilePicture', file);
    setPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const fd = new FormData();
      fd.append('username', form.username);
      fd.append('bio', form.bio);
      fd.append('interests', JSON.stringify(form.interests));
      if (form.profilePicture) {
        fd.append('profilePicture', form.profilePicture);
      }

      const { data } = await api.put('/users/profile', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      updateUser(data.user);
      toast.success('Profile updated successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <div style={{ padding: 16, borderBottom: '1px solid var(--bg-border)', background: 'var(--bg-surface)' }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: '#fff' }}>Profile</h1>
        <p style={{ margin: '4px 0 0', color: 'var(--text-faint)', fontSize: 13 }}>Update your profile details here.</p>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 24, background: 'var(--bg-base)' }}>
        <div style={{ maxWidth: 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ position: 'relative' }}>
              <img
                src={preview || user?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${user?.username}`}
                alt="Profile"
                style={{ width: 96, height: 96, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--accent)' }}
              />
              <label style={{ position: 'absolute', bottom: -2, right: -2, width: 30, height: 30, borderRadius: '50%', backgroundColor: 'var(--accent)', border: '2px solid var(--bg-base)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
                <span style={{ color: '#fff', fontWeight: 700 }}>+</span>
                <input type="file" accept="image/*" onChange={handlePicture} style={{ display: 'none' }} />
              </label>
            </div>
            <div>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 20 }}>{user?.username}</div>
              <div style={{ color: 'var(--text-faint)', fontSize: 13 }}>{user?.email}</div>
              <div style={{ color: 'var(--accent-light)', fontSize: 13 }}>{user?.bio || 'No bio provided'}</div>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontSize: 13, color: 'var(--text-faint)' }}>Username</label>
            <input className="input-field" value={form.username} onChange={(e) => setField('username', e.target.value)} maxLength={30} />

            <label style={{ fontSize: 13, color: 'var(--text-faint)' }}>Bio</label>
            <textarea className="input-field" rows={3} value={form.bio} onChange={(e) => setField('bio', e.target.value)} maxLength={220} placeholder="Tell something about yourself" style={{ resize: 'none' }} />

            <label style={{ fontSize: 13, color: 'var(--text-faint)' }}>Interests</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {INTERESTS.map((interest) => (
                <button type="button" key={interest} onClick={() => toggleInterest(interest)} style={{ padding: '5px 10px', borderRadius: 18, border: form.interests.includes(interest) ? '1px solid var(--accent)' : '1px solid var(--bg-border)', backgroundColor: form.interests.includes(interest) ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: form.interests.includes(interest) ? 'var(--accent-light)' : 'var(--text-primary)', cursor: 'pointer' }}>
                  {interest}
                </button>
              ))}
            </div>

            <button type="submit" className="btn-primary" disabled={loading} style={{ padding: '10px', fontSize: 15 }}>
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

