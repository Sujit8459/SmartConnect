import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme, THEMES, NEON_COLORS, CUSTOM_WALLPAPER_FIT_OPTIONS } from '../context/ThemeContext';
import api from '../services/api';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { confirmAction } from '../utils/uiDialogs';

const S = {
  page: { display: 'flex', flexDirection: 'column', height: '100%' },
  header: { padding: '16px', borderBottom: '1px solid var(--bg-elevated)', background: 'var(--bg-surface)' },
  tabBar: { display: 'flex', borderBottom: '1px solid var(--bg-elevated)', overflowX: 'auto' },
  body: { flex: 1, overflowY: 'auto' },
  section: { padding: '20px 16px' },
  sectionTitle: { fontSize: '11px', fontWeight: 600, color: 'var(--bg-subtle)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid var(--bg-surface)' },
  rowLabel: { fontSize: '14px', color: 'var(--text-secondary)', fontWeight: 500 },
  rowSub: { fontSize: '12px', color: 'var(--text-faint)', marginTop: 2 },
  card: { background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 16, padding: '16px', marginBottom: 12 },
};

function Toggle({ value, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} style={{
      width: 44, height: 24, borderRadius: 12, background: value ? 'var(--accent)' : 'var(--bg-border)',
      border: 'none', cursor: 'pointer', position: 'relative', flexShrink: 0, transition: 'background 0.2s',
    }}>
      <span style={{
        position: 'absolute', top: 2, left: value ? 22 : 2, width: 20, height: 20,
        background: '#fff', borderRadius: '50%', transition: 'left 0.2s',
      }} />
    </button>
  );
}

function TabBtn({ label, active, onClick, badge }) {
  return (
    <button onClick={onClick} style={{
      flexShrink: 0, padding: '12px 16px', fontSize: '13px', fontWeight: 500, background: 'none',
      border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
      color: active ? 'var(--accent-light)' : 'var(--text-faint)',
      borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
      transition: 'all 0.15s', position: 'relative',
    }}>
      {label}
      {badge > 0 && <span style={{ position: 'absolute', top: 8, right: 8, width: 16, height: 16, borderRadius: '50%', background: '#dc2626', color: '#fff', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{badge}</span>}
    </button>
  );
}

export default function SettingsPage() {
  const { user, updateUser, signout } = useAuth();
  const {
    theme, setTheme, neonSupported, activeNeon, neonOn, setNeonEnabled, wallpapers, chatWallpaper,
    setChatWallpaper, communityWallpaper, setCommunityWallpaper, chatCustomWallpaper, setCustomChatWallpaper,
    chatCustomWallpaperFit, setChatCustomWallpaperFit, clearCustomChatWallpaper, communityCustomWallpaper,
    setCustomCommunityWallpaper, communityCustomWallpaperFit, setCommunityCustomWallpaperFit, clearCustomCommunityWallpaper,
    neonColors
  } = useTheme();

  const navigate = useNavigate();
  const [tab, setTab] = useState('privacy');
  const [saving, setSaving] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [hasReadBlocks, setHasReadBlocks] = useState(false);

  const [privacy, setPrivacy] = useState({
    whoCanSendRequests: user?.privacy?.whoCanSendRequests || 'everyone',
    showOnlineStatus: user?.privacy?.showOnlineStatus ?? true,
    readReceipts: user?.privacy?.readReceipts ?? true,
    showStatus: user?.privacy?.showStatus ?? true,
    searchable: user?.privacy?.searchable ?? true,
  });

  const [notifPrefs, setNotifPrefs] = useState({
    messages: true,
    requests: true,
    communityMessages: true,
  });

  const chatWallpaperInputRef = useRef(null);
  const communityWallpaperInputRef = useRef(null);

  useEffect(() => {
    if (tab === 'blocks') {
      setHasReadBlocks(true);
      api.get('/blocks').then(r => setBlockedUsers(r.data.blockedUsers || [])).catch(() => {});
    }
  }, [tab]);

  const savePrivacy = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/users/privacy', privacy);
      updateUser({ privacy: data.user.privacy });
      toast.success('Privacy settings saved');
    } catch { toast.error('Failed to save'); }
    finally { setSaving(false); }
  };

  const unblock = async (userId) => {
    try {
      await api.delete(`/blocks/${userId}`);
      setBlockedUsers(prev => prev.filter(u => u._id !== userId));
      toast.success('User unblocked');
    } catch { toast.error('Failed to unblock'); }
  };

  const signoutAll = async () => {
    const ok = await confirmAction({
      title: 'Sign out all devices?',
      message: 'This will log your account out from every active session.',
      confirmText: 'Sign out all',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.post('/auth/signout-all');
      await signout();
      navigate('/signin');
    } catch {}
  };

  const uploadCustomWallpaper = (surface, file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error('Image is too large (max 6MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (surface === 'chat') setCustomChatWallpaper(dataUrl);
      else setCustomCommunityWallpaper(dataUrl);
      toast.success('Custom wallpaper applied');
    };
    reader.onerror = () => toast.error('Failed to read image');
    reader.readAsDataURL(file);
  };

  const previewFitStyle = (fitMode) => {
    const defaultStyle = { backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' };
    switch (fitMode) {
      case 'stretch': return { backgroundSize: '100% 100%', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' };
      case 'center-crop': return { backgroundSize: 'cover', backgroundPosition: 'center center', backgroundRepeat: 'no-repeat' };
      case 'top-focus': return { backgroundSize: 'cover', backgroundPosition: 'top center', backgroundRepeat: 'no-repeat' };
      case 'bottom-focus': return { backgroundSize: 'cover', backgroundPosition: 'bottom center', backgroundRepeat: 'no-repeat' };
      case 'left-focus': return { backgroundSize: 'cover', backgroundPosition: 'center left', backgroundRepeat: 'no-repeat' };
      case 'right-focus': return { backgroundSize: 'cover', backgroundPosition: 'center right', backgroundRepeat: 'no-repeat' };
      case 'contain': return { backgroundSize: 'contain', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' };
      case 'cover':
      default: return defaultStyle;
    }
  };

  return (
    <div style={S.page}>
      <div style={S.header}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#fff' }}>Settings</h1>
        <p style={{ color: 'var(--text-faint)', fontSize: '13px', marginTop: 2 }}>Manage your account preferences</p>
      </div>

      <div style={S.tabBar}>
        {[
          { key: 'appearance', label: 'Appearance' },
          { key: 'privacy', label: ' Privacy' },
          { key: 'notifications', label: ' Notifications' },
          { key: 'security', label: ' Security' },
          { key: 'blocks', label: ' Blocked', badge: hasReadBlocks ? 0 : blockedUsers.length },
          { key: 'sessions', label: ' Sessions' },
          { key: 'account', label: ' Account' },
        ].map(t => <TabBtn key={t.key} label={t.label} active={tab === t.key} onClick={() => setTab(t.key)} badge={t.badge} />)}
      </div>

      <div style={S.body}>
        {tab === 'appearance' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Choose Theme</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {THEMES.map(t => {
                const active = theme === t.id;
                return (
                  <button key={t.id} onClick={() => setTheme(t.id)} style={{
                    background: active ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                    border: `2px solid ${active ? 'var(--accent)' : 'var(--bg-border)'}`,
                    borderRadius: 16, padding: 14, cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s',
                  }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 10, borderRadius: 10, overflow: 'hidden', height: 52, background: t.preview.bg }}>
                      <div style={{ width: 14, background: t.preview.surface, flexShrink: 0 }} />
                      <div style={{ flex: 1, padding: '6px 4px', display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'flex-end' }}>
                        <div style={{ alignSelf: 'flex-end', background: t.preview.accent, borderRadius: '8px 8px 2px 8px', height: 8, width: '55%', opacity: 0.9 }} />
                        <div style={{ alignSelf: 'flex-start', background: t.preview.surface, borderRadius: '8px 8px 8px 2px', height: 8, width: '40%', opacity: 0.9, border: `1px solid ${t.preview.bg}` }} />
                        <div style={{ alignSelf: 'flex-end', background: t.preview.accent, borderRadius: '8px 8px 2px 8px', height: 8, width: '35%', opacity: 0.9 }} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <p style={{ color: active ? 'var(--accent-light)' : 'var(--text-primary)', fontWeight: 600, fontSize: 13 }}>{t.name}</p>
                        <p style={{ color: 'var(--text-faint)', fontSize: 11, marginTop: 2 }}>{t.description}</p>
                      </div>
                      {active && (
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20,6 9,17 4,12"/></svg>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <p style={{ color: 'var(--text-faint)', fontSize: 12, marginTop: 12, textAlign: 'center' }}>Theme is saved automatically</p>

            <div style={{ marginTop: 28 }}>
              <p style={S.sectionTitle}>Chat Wallpapers</p>
              <p style={{ color: 'var(--text-faint)', fontSize: 12, marginBottom: 14 }}>Choose separate wallpapers for chats and communities.</p>

              <div style={{ ...S.card, marginBottom: 14 }}>
                <p style={{ ...S.rowLabel, marginBottom: 10 }}>Direct Chat Wallpaper</p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {wallpapers.map(w => {
                    const active = chatWallpaper === w.id;
                    return (
                      <button key={`chat-${w.id}`} onClick={() => setChatWallpaper(w.id)} style={{ width: 78, borderRadius: 12, border: `2px solid ${active ? 'var(--accent)' : 'var(--bg-border)'}`, background: 'var(--bg-base)', padding: 6, cursor: 'pointer' }}>
                        <div style={{ height: 46, borderRadius: 8, ...w.style }} />
                        <p style={{ fontSize: 11, color: active ? 'var(--accent-light)' : 'var(--text-faint)', fontWeight: 600, marginTop: 6 }}>{w.name}</p>
                      </button>
                    );
                  })}
                  <button onClick={() => (chatCustomWallpaper ? setChatWallpaper('custom') : chatWallpaperInputRef.current?.click())} style={{ width: 78, borderRadius: 12, border: `2px solid ${chatWallpaper === 'custom' ? 'var(--accent)' : 'var(--bg-border)'}`, background: 'var(--bg-base)', padding: 6, cursor: 'pointer' }}>
                    <div style={{ height: 46, borderRadius: 8, background: chatCustomWallpaper ? 'var(--bg-base)' : 'var(--bg-elevated)', backgroundImage: chatCustomWallpaper ? `url("${chatCustomWallpaper}")` : 'none', ...previewFitStyle(chatCustomWallpaperFit), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 16 }}>
                      {chatCustomWallpaper ? '' : '+'}
                    </div>
                    <p style={{ fontSize: 11, color: chatWallpaper === 'custom' ? 'var(--accent-light)' : 'var(--text-faint)', fontWeight: 600, marginTop: 6 }}>{chatCustomWallpaper ? 'Custom' : 'Upload'}</p>
                  </button>
                </div>
                <input ref={chatWallpaperInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { uploadCustomWallpaper('chat', e.target.files?.[0]); e.target.value = ''; }} />
                {chatCustomWallpaper && (
                  <div style={{ marginTop: 10 }}>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginBottom: 6 }}>Custom image fit</label>
                    <select value={chatCustomWallpaperFit} onChange={(e) => setChatCustomWallpaperFit(e.target.value)} style={{ width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '8px 10px', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>
                      {CUSTOM_WALLPAPER_FIT_OPTIONS.map(opt => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
                    </select>
                    <button type="button" onClick={clearCustomChatWallpaper} style={{ marginTop: 8, background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12, cursor: 'pointer', padding: 0 }}>Remove custom wallpaper</button>
                  </div>
                )}
              </div>

              <div style={S.card}>
                <p style={{ ...S.rowLabel, marginBottom: 10 }}>Community Chat Wallpaper</p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {wallpapers.map(w => {
                    const active = communityWallpaper === w.id;
                    return (
                      <button key={`community-${w.id}`} onClick={() => setCommunityWallpaper(w.id)} style={{ width: 78, borderRadius: 12, border: `2px solid ${active ? 'var(--accent)' : 'var(--bg-border)'}`, background: 'var(--bg-base)', padding: 6, cursor: 'pointer' }}>
                        <div style={{ height: 46, borderRadius: 8, ...w.style }} />
                        <p style={{ fontSize: 11, color: active ? 'var(--accent-light)' : 'var(--text-faint)', fontWeight: 600, marginTop: 6 }}>{w.name}</p>
                      </button>
                    );
                  })}
                  <button onClick={() => (communityCustomWallpaper ? setCommunityWallpaper('custom') : communityWallpaperInputRef.current?.click())} style={{ width: 78, borderRadius: 12, border: `2px solid ${communityWallpaper === 'custom' ? 'var(--accent)' : 'var(--bg-border)'}`, background: 'var(--bg-base)', padding: 6, cursor: 'pointer' }}>
                    <div style={{ height: 46, borderRadius: 8, background: communityCustomWallpaper ? 'var(--bg-base)' : 'var(--bg-elevated)', backgroundImage: communityCustomWallpaper ? `url("${communityCustomWallpaper}")` : 'none', ...previewFitStyle(communityCustomWallpaperFit), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 16 }}>
                      {communityCustomWallpaper ? '' : '+'}
                    </div>
                    <p style={{ fontSize: 11, color: communityWallpaper === 'custom' ? 'var(--accent-light)' : 'var(--text-faint)', fontWeight: 600, marginTop: 6 }}>{communityCustomWallpaper ? 'Custom' : 'Upload'}</p>
                  </button>
                </div>
                <input ref={communityWallpaperInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { uploadCustomWallpaper('community', e.target.files?.[0]); e.target.value = ''; }} />
                {communityCustomWallpaper && (
                  <div style={{ marginTop: 10 }}>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginBottom: 6 }}>Custom image fit</label>
                    <select value={communityCustomWallpaperFit} onChange={(e) => setCommunityCustomWallpaperFit(e.target.value)} style={{ width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '8px 10px', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>
                      {CUSTOM_WALLPAPER_FIT_OPTIONS.map(opt => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
                    </select>
                    <button type="button" onClick={clearCustomCommunityWallpaper} style={{ marginTop: 8, background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12, cursor: 'pointer', padding: 0 }}>Remove custom wallpaper</button>
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 28 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <p style={S.sectionTitle}>Neon Glow</p>
                {!neonSupported && <span style={{ fontSize: 11, color: 'var(--text-faint)', background: 'var(--bg-elevated)', padding: '2px 8px', borderRadius: 20 }}>Dark or AMOLED theme required</span>}
              </div>

              {neonSupported ? (
                <>
                  <div style={{ ...S.card, marginBottom: 14 }}>
                    <div style={{ ...S.row, borderBottom: 'none', padding: '2px 0' }}>
                      <div>
                        <p style={S.rowLabel}>Neon glow effect</p>
                        <p style={S.rowSub}>Toggle neon border and glow accents for chat UI</p>
                      </div>
                      <Toggle value={neonOn} onChange={setNeonEnabled} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {neonColors.map(n => {
                      const active = neonOn ? activeNeon === n.id : n.id === 'none';
                      return (
                        <button key={n.id} onClick={() => setNeonColor(n.id)} style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 14, border: `2px solid ${active ? (n.color || 'var(--accent)') : 'var(--bg-border)'}`, background: active ? 'var(--bg-elevated)' : 'var(--bg-base)', cursor: 'pointer', transition: 'all 0.2s', minWidth: 64, boxShadow: active && n.color ? `0 0 14px ${n.glow?.replace('VAL', '0.5')}` : 'none',
                        }}>
                          {n.color ? <div style={{ width: 28, height: 28, borderRadius: '50%', background: n.color, boxShadow: `0 0 10px ${n.glow?.replace('VAL', '0.8')}, 0 0 4px ${n.glow?.replace('VAL', '1')}` }} /> : <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="var(--text-faint)" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></div>}
                          <span style={{ fontSize: 11, fontWeight: 600, color: active ? (n.color || 'var(--text-primary)') : 'var(--text-faint)' }}>{n.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div style={{ padding: 16, background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--bg-border)', textAlign: 'center' }}>
                  <p style={{ color: 'var(--text-faint)', fontSize: 13 }}>Switch to Dark or AMOLED Black theme to enable neon glow</p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Who can interact with you</p>
            <div style={S.card}>
              <div style={S.row}>
                <div>
                  <p style={S.rowLabel}>Who can send requests</p>
                  <p style={S.rowSub}>Control who can initiate contact</p>
                </div>
                <select value={privacy.whoCanSendRequests} onChange={e => setPrivacy(p => ({ ...p, whoCanSendRequests: e.target.value }))} style={{ background: 'var(--bg-surface)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '6px 12px', color: 'var(--text-secondary)', fontSize: '13px', cursor: 'pointer' }}>
                  <option value="everyone">Everyone</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>
              <div style={S.row}>
                <div>
                  <p style={S.rowLabel}>Appear in search</p>
                  <p style={S.rowSub}>Let others find you via Discover</p>
                </div>
                <Toggle value={privacy.searchable} onChange={v => setPrivacy(p => ({ ...p, searchable: v }))} />
              </div>
            </div>

            <p style={{ ...S.sectionTitle, marginTop: 16 }}>What others can see</p>
            <div style={S.card}>
              {[
                { key: 'showOnlineStatus', label: 'Online status', sub: 'Show when you are active' },
                { key: 'readReceipts', label: 'Read receipts', sub: 'Show when you have read messages' },
                { key: 'showStatus', label: 'Status message', sub: 'Show your status to others' },
              ].map(({ key, label, sub }) => (
                <div key={key} style={S.row}>
                  <div><p style={S.rowLabel}>{label}</p><p style={S.rowSub}>{sub}</p></div>
                  <Toggle value={privacy[key]} onChange={v => setPrivacy(p => ({ ...p, [key]: v }))} />
                </div>
              ))}
            </div>
            <button onClick={savePrivacy} disabled={saving} className="btn-primary" style={{ width: '100%', padding: '12px', marginTop: 8 }}>{saving ? 'Saving...' : 'Save Privacy Settings'}</button>
          </div>
        )}

        {tab === 'notifications' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Notification preferences</p>
            <div style={S.card}>
              {[
                { key: 'messages', label: 'New messages', sub: 'Notify when you receive a message' },
                { key: 'requests', label: 'Chat requests', sub: 'Notify when someone sends a request' },
                { key: 'communityMessages', label: 'Community messages', sub: 'Notify for new community activity' },
              ].map(({ key, label, sub }) => (
                <div key={key} style={S.row}>
                  <div><p style={S.rowLabel}>{label}</p><p style={S.rowSub}>{sub}</p></div>
                  <Toggle value={notifPrefs[key]} onChange={v => setNotifPrefs(p => ({ ...p, [key]: v }))} />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'security' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Password</p>
            <div style={S.card}><ChangePasswordForm /></div>
          </div>
        )}

        {tab === 'blocks' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Blocked users ({blockedUsers.length})</p>
            {blockedUsers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--bg-subtle)' }}><p>No blocked users</p></div>
            ) : (
              blockedUsers.map(u => (
                <div key={u._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--bg-surface)' }}>
                  <img src={u?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${u?.username}`} style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} alt="" />
                  <span style={{ flex: 1, fontWeight: 500, color: 'var(--text-secondary)' }}>@{u?.username}</span>
                  <button onClick={() => unblock(u._id)} style={{ padding: '6px 14px', borderRadius: 10, border: '1px solid var(--accent)', background: 'none', color: 'var(--accent-light)', fontSize: '13px', cursor: 'pointer' }}>Unblock</button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'sessions' && (
          <div style={S.section}>
            <p style={S.sectionTitle}>Session Control</p>
            <div style={S.card}>
              <p style={{ color: 'var(--text-faint)', fontSize: '13px', marginBottom: 12 }}>Sign out from all logged-in devices.</p>
              <button onClick={signoutAll} style={{ width: '100%', padding: '12px', borderRadius: 12, border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.08)', color: 'var(--danger)', fontWeight: 600, cursor: 'pointer' }}>Sign Out All Devices</button>
            </div>
          </div>
        )}

        {tab === 'account' && (
          <div style={S.section}>
            <div style={{ ...S.card, padding: 18, background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 16%, var(--bg-elevated)), color-mix(in srgb, var(--bg-surface) 88%, var(--accent)))', border: '1px solid color-mix(in srgb, var(--accent) 34%, var(--bg-border))', boxShadow: '0 8px 24px rgba(0,0,0,0.22)', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <img src={user?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${user?.username}`} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '2px solid color-mix(in srgb, var(--accent) 60%, transparent)' }} alt="" />
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '17px' }}>@{user?.username}</p>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: 2 }}>{user?.email}</p>
                </div>
              </div>
            </div>
            <div style={{ ...S.card, marginBottom: 14 }}>
              <p style={{ ...S.sectionTitle, marginBottom: 10 }}>Profile Details</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                  { label: 'Member Since', value: user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '-' },
                  { label: 'Location', value: user?.state || '-' },
                  { label: 'Age', value: user?.age ? `${user.age} years` : '-' },
                  { label: 'Gender', value: user?.gender || '-' },
                ].map(({ label, value }) => (
                  <div key={label} style={{ background: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)', border: '1px solid var(--bg-border)', borderRadius: 12, padding: '10px 12px' }}>
                    <p style={{ fontSize: '11px', color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</p>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600, marginTop: 5 }}>{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChangePasswordForm() {
  const [form, setForm] = useState({ current: '', newPass: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPass !== form.confirm) { toast.error('Passwords do not match'); return; }
    if (form.newPass.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    setLoading(true);
    try {
      await api.put('/auth/change-password', { currentPassword: form.current, newPassword: form.newPass });
      toast.success('Password changed successfully');
      setForm({ current: '', newPass: '', confirm: '' });
      setShow(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    } finally { setLoading(false); }
  };

  if (!show) return <button onClick={() => setShow(true)} style={{ background: 'none', border: 'none', color: 'var(--accent-light)', fontSize: '14px', cursor: 'pointer', padding: 0 }}>Change password</button>;

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {[
        { key: 'current', label: 'Current password', placeholder: 'Enter current password' },
        { key: 'newPass', label: 'New password', placeholder: 'Min 8 chars, upper + lower + number' },
        { key: 'confirm', label: 'Confirm new password', placeholder: 'Re-enter new password' },
      ].map(({ key, label, placeholder }) => (
        <div key={key}>
          <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-faint)', marginBottom: 4 }}>{label}</label>
          <input type="password" value={form[key]} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))} placeholder={placeholder} required style={{ width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '9px 12px', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }} />
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => setShow(false)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: 'none', background: 'var(--bg-surface)', color: 'var(--text-faint)', cursor: 'pointer' }}>Cancel</button>
        <button type="submit" disabled={loading} className="btn-primary" style={{ flex: 1, padding: '10px' }}>{loading ? 'Saving...' : 'Update Password'}</button>
      </div>
    </form>
  );
}